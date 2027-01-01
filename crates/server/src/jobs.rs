//! Recaps run after the call, from a queue in Postgres, so a restart never loses one.

use crate::{App, ai, calls::{self, Call}, error::Result, learn, limits, now, seats};
use anyhow::Context;
use sqlx::{PgConnection, types::Json as Db};
use std::time::Duration;
use tong_core::{content, moment::{Moment, Source}, recap::{self, Fix, FixKind, Recap, RecapStatus, Turn, Word}, streak, text};
use uuid::Uuid;

const TRIES: i32 = 3;
/// How long someone can sit alone in a booth with their camera on.
const ALONE: i64 = 60 * 60_000;
/// How long two people who were matched have to reach their booth.
const ARRIVE: i64 = 45_000;

/// Leaves a "working on it" recap for each person, so the app has something to show at once.
pub async fn queue(tx: &mut PgConnection, call: Uuid) -> Result<()> {
    let c: Call = sqlx::query_as("SELECT * FROM calls WHERE id = $1").bind(call).fetch_one(&mut *tx).await?;
    for me in c.people() {
        let body = blank(tx, &c, me).await?;
        sqlx::query("INSERT INTO recaps (call_id, player_id, created_at, body) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING").bind(call).bind(me).bind(now()).bind(Db(body)).execute(&mut *tx).await?;
    }
    sqlx::query("INSERT INTO jobs (call_id, run_at) VALUES ($1, $2) ON CONFLICT DO NOTHING").bind(call).bind(now()).execute(tx).await?;
    Ok(())
}

async fn blank(tx: &mut PgConnection, c: &Call, me: Uuid) -> Result<Recap> {
    let partner: Option<String> = sqlx::query_scalar("SELECT name FROM players WHERE id = $1").bind(c.other(me)).fetch_optional(&mut *tx).await?;
    let started_at = c.started_at.unwrap_or_default();
    Ok(Recap {
        call_id: c.id,
        partner: partner.unwrap_or_else(|| "Someone".into()),
        mission: content::mission(&c.mission_id).map(|m| m.title.clone()).unwrap_or_default(),
        started_at,
        length_ms: c.ended_at.unwrap_or(started_at) - started_at,
        spoken_ms: if c.host == Some(me) { c.host_spoke } else { c.guest_spoke },
        status: RecapStatus::Working,
        fixes: recap::choose(stuck(tx, c.id, me).await?, vec![]),
        turns: vec![],
        closed: vec![],
        again: None,
    })
}

async fn stuck(tx: &mut PgConnection, call: Uuid, me: Uuid) -> Result<Vec<Fix>> {
    let rows: Vec<(i64, Db<Moment>)> = sqlx::query_as("SELECT h.at_ms, m.body FROM helps h JOIN moments m ON m.id = h.moment_id WHERE h.call_id = $1 AND h.player_id = $2 ORDER BY h.at_ms").bind(call).bind(me).fetch_all(tx).await?;
    Ok(rows.into_iter().map(|(at, Db(m))| Fix { moment_id: m.id, kind: FixKind::Stuck, at, said: None, exercise: m.exercise }).collect())
}

pub async fn work(app: App) {
    loop {
        match next(&app).await {
            Ok(true) => continue,
            Ok(false) => {}
            Err(crate::error::Error::Server(e)) => tracing::error!("recap queue: {e:#}"),
            Err(_) => {}
        }
        tokio::select! { _ = app.wake.notified() => {}, _ = tokio::time::sleep(Duration::from_secs(5)) => {} }
    }
}

async fn next(app: &App) -> Result<bool> {
    // Push the job ahead while working on it. If we crash, it comes back by itself.
    let job: Option<(Uuid, i32)> = sqlx::query_as("UPDATE jobs SET attempts = attempts + 1, run_at = $1 + 900000 WHERE call_id = (SELECT call_id FROM jobs WHERE done_at IS NULL AND run_at <= $1 ORDER BY run_at LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING call_id, attempts")
        .bind(now()).fetch_optional(&app.db).await?;
    let Some((call, tries)) = job else { return Ok(false) };
    let c = calls::by_id(app, call).await?;
    let began = std::time::Instant::now();
    let heard = hear(app, &c).await;
    tracing::info!(%call, seconds = began.elapsed().as_secs(), length = (c.ended_at.unwrap_or_default() - c.started_at.unwrap_or_default()) / 1000, "recap listened");
    if let Err(e) = &heard {
        tracing::warn!(%call, tries, "recap: {e:#}");
        if tries < TRIES {
            sqlx::query("UPDATE jobs SET run_at = $2, error = $3 WHERE call_id = $1").bind(call).bind(now() + 20_000 * i64::from(tries)).bind(format!("{e:#}")).execute(&app.db).await?;
            return Ok(true);
        }
    }
    let status = match &heard { Ok(Some(_)) if app.ai.tutor.is_some() => RecapStatus::Ready, Ok(_) => RecapStatus::HelpOnly, Err(_) => RecapStatus::Failed };
    let heard = heard.ok().flatten().unwrap_or_default();
    let mut tx = app.db.begin().await?;
    for me in c.people() {
        let mine = heard.iter().find(|h| h.player == me);
        write(&mut tx, &c, me, status, mine).await?;
    }
    sqlx::query("UPDATE jobs SET done_at = $2 WHERE call_id = $1").bind(call).bind(now()).execute(&mut *tx).await?;
    tx.commit().await?;
    // The words are what we needed. The voices go.
    tokio::fs::remove_dir_all(calls::audio_dir(app, call)).await.ok();
    Ok(true)
}

struct Heard {
    player: Uuid,
    words: Vec<String>,
    turns: Vec<Turn>,
    slips: Vec<recap::Checked>,
}

/// Transcribes both sides and asks the tutor about each. `None` means there was nothing to listen to.
async fn hear(app: &App, c: &Call) -> anyhow::Result<Option<Vec<Heard>>> {
    let (Some(host), Some(guest)) = (c.host, c.guest) else { return Ok(None) };
    if app.ai.speech.is_none() || !(c.host_records && c.guest_records) {
        return Ok(None);
    }
    let read = async |p| tokio::fs::read(calls::audio_path(app, c.id, p)).await.unwrap_or_default();
    // One at a time: a long recording is big, and small servers and GPUs run out of memory.
    let mut heard = vec![];
    let mut silent = true;
    for p in [host, guest] {
        let pcm = read(p).await;
        silent &= pcm.is_empty();
        heard.push(app.ai.transcribe(&pcm).await.context("transcribing")?);
    }
    if silent {
        return Ok(None);
    }
    let [a, b] = &heard[..] else { unreachable!("two people") };
    Ok(Some(vec![listen(&app.ai, c, host, a, b).await?, listen(&app.ai, c, guest, b, a).await?]))
}

async fn listen(ai: &ai::Ai, c: &Call, player: Uuid, mine: &[Word], theirs: &[Word]) -> anyhow::Result<Heard> {
    let turns = recap::conversation(mine, theirs);
    let brief = content::mission(&c.mission_id).map(|m| m.brief.as_str()).unwrap_or_default();
    let slips = if ai.tutor.is_some() && !mine.is_empty() { ai.slips(brief, &turns).await.context("asking the tutor")? } else { vec![] };
    let words = mine.iter().flat_map(|w| text::words(&w.text)).collect();
    Ok(Heard { player, words, turns, slips })
}

async fn write(tx: &mut PgConnection, c: &Call, me: Uuid, status: RecapStatus, heard: Option<&Heard>) -> Result<()> {
    let tz: Option<i32> = sqlx::query_scalar("SELECT tz FROM players WHERE id = $1 FOR UPDATE").bind(me).fetch_optional(&mut *tx).await?;
    let Some(tz) = tz else { return Ok(()) };
    let mut r = blank(tx, c, me).await?;
    r.status = status;
    let started = c.started_at.unwrap_or_default();

    if let Some(h) = heard {
        r.spoken_ms = recap::spoken_ms(&h.turns);
        let helped: Vec<Uuid> = sqlx::query_scalar("SELECT moment_id FROM helps WHERE call_id = $1 AND player_id = $2").bind(c.id).bind(me).fetch_all(&mut *tx).await?;
        let mut known = learn::all(tx, me).await?;
        for m in &mut known {
            // Said it, without help, in a call that came after getting stuck: that's the win.
            if m.closed_at.is_none() && m.created_at < started && !helped.contains(&m.id) && m.used_in(&h.words) {
                m.closed_at = c.ended_at;
                learn::save(tx, m).await?;
                r.closed.push(m.exercise.better.clone());
            }
        }
        // Choose first, so only what the learner sees becomes a moment.
        let slips = h.slips.iter().map(|s| Fix { moment_id: Uuid::new_v4(), kind: FixKind::Slip, at: s.at, said: Some(s.said.clone()), exercise: s.exercise.clone() }).collect();
        r.fixes = recap::choose(stuck(tx, c.id, me).await?, slips);
        for f in r.fixes.iter_mut().filter(|f| f.kind == FixKind::Slip) {
            let better = text::words(&f.exercise.better);
            if let Some(m) = known.iter_mut().find(|m| text::words(&m.exercise.better) == better) {
                m.answer(tong_core::moment::Outcome::Missed, now());
                learn::save(tx, m).await?;
                f.moment_id = m.id;
            } else {
                let m = Moment { call_id: Some(c.id), partner: Some(r.partner.clone()), said: f.said.clone(), ..Moment::new(f.moment_id, Source::Recap, f.exercise.clone(), now()) };
                learn::insert(tx, me, &m).await?;
            }
        }
        r.turns.clone_from(&h.turns);
    }
    if r.length_ms >= 60_000 || r.spoken_ms >= 10_000 {
        learn::mark_active(tx, me, streak::local_day(started, tz), r.spoken_ms).await?;
    }
    sqlx::query("UPDATE recaps SET body = $3 WHERE call_id = $1 AND player_id = $2").bind(c.id).bind(me).bind(Db(r)).execute(tx).await?;
    Ok(())
}

/// Ends calls that run too long or that everyone has dropped out of, and invites nobody used.
pub async fn sweep(app: App) {
    let boot = now();
    let mut every = tokio::time::interval(Duration::from_secs(10));
    loop {
        every.tick().await;
        app.limits.forget_old();
        sqlx::query("DELETE FROM meetings WHERE made_at < $1").bind(now() - limits::DAY).execute(&app.db).await.ok();
        let open: Vec<(Uuid, Option<i64>, i64, bool, bool)> = sqlx::query_as("SELECT id, started_at, created_at, matched, saved_for IS NOT NULL FROM calls WHERE ended_at IS NULL").fetch_all(&app.db).await.unwrap_or_default();
        for (id, started, created, matched, saved) in open {
            let long = match started {
                Some(s) => now() - s > app.cfg.longest_call,
                None if saved && now() - created > seats::KEPT => true,
                None if matched && !saved => now() - created > ARRIVE,
                None => app.hub.here_since(id).is_some_and(|t| now() - t > ALONE),
            };
            if long {
                calls::finish(&app, id, None).await.ok();
                continue;
            }
            let Some(empty) = app.hub.empty_since(id, boot) else { continue };
            let patience = if started.is_some() { 2 * 60_000 } else if saved { seats::KEPT } else { limits::DAY };
            if now() - empty.max(created) > patience {
                calls::finish(&app, id, None).await.ok();
                app.hub.forget(id);
            }
        }
    }
}
