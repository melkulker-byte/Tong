use crate::{App, auth::Player, error::{Error, Result, bad, too_many}, learn, limits, now};
use axum::{Json, body::Bytes, extract::{Path, Query, State}, http::StatusCode};
use base64::{Engine, engine::general_purpose::URL_SAFE_NO_PAD};
use hmac::{Hmac, KeyInit, Mac};
use serde_json::json;
use sqlx::types::Json as Db;
use std::{io::SeekFrom, path::PathBuf, time::Duration};
use tokio::io::{AsyncReadExt, AsyncSeekExt, AsyncWriteExt};
use tong_core::{api::{Help, Invite, Seat}, content::{self, Exercise, Goal}, moment::{Moment, Outcome, Source}, text};
use uuid::Uuid;

/// 16 kHz, 16-bit mono.
pub const BYTES_PER_MS: i64 = 32;
/// More than anyone needs, and few enough that nobody can use up the day for everyone else.
const CALLS_EACH: i64 = 20;
/// Help written by the models, per person and hour. After that it's the hint we already have.
const LIVE_HELPS: usize = 30;

#[derive(Clone, sqlx::FromRow)]
pub struct Call {
    pub id: Uuid,
    pub code: String,
    pub mission_id: String,
    pub host: Option<Uuid>,
    pub guest: Option<Uuid>,
    pub host_records: bool,
    pub guest_records: bool,
    pub host_spoke: i64,
    pub guest_spoke: i64,
    pub goals: Db<Vec<String>>,
    pub started_at: Option<i64>,
    pub ended_at: Option<i64>,
}

impl Call {
    pub fn recording(&self) -> bool {
        self.host_records && self.guest_records && self.started_at.is_some() && self.ended_at.is_none()
    }
    pub fn other(&self, me: Uuid) -> Option<Uuid> {
        if self.host == Some(me) { self.guest } else { self.host }
    }
    /// The surprise, but only while every goal is ticked.
    pub fn twist(&self) -> Option<&'static Goal> {
        let m = content::mission(&self.mission_id)?;
        m.goals.iter().all(|g| self.goals.contains(&g.id)).then(|| m.twist(self.id))
    }
}

pub async fn by_id(app: &App, id: Uuid) -> Result<Call> {
    sqlx::query_as("SELECT * FROM calls WHERE id = $1").bind(id).fetch_optional(&app.db).await?.ok_or(Error::NotFound)
}
async fn by_code(app: &App, code: &str) -> Result<Call> {
    sqlx::query_as("SELECT * FROM calls WHERE code = $1").bind(code).fetch_optional(&app.db).await?.ok_or(Error::NotFound)
}
/// A call this player has a seat in. Anyone else hears that it doesn't exist.
pub async fn mine(app: &App, code: &str, me: Uuid) -> Result<Call> {
    let c = by_code(app, code).await?;
    if c.host == Some(me) || c.guest == Some(me) { Ok(c) } else { Err(Error::NotFound) }
}

pub fn audio_dir(app: &App, call: Uuid) -> PathBuf {
    app.cfg.audio_dir.join(call.to_string())
}
pub fn audio_path(app: &App, call: Uuid, player: Uuid) -> PathBuf {
    audio_dir(app, call).join(format!("{player}.pcm"))
}

#[derive(serde::Deserialize)]
pub struct Create {
    mission_id: String,
}

pub async fn create(State(app): State<App>, me: Player, Json(b): Json<Create>) -> Result<Json<Invite>> {
    let m = content::mission(&b.mission_id).ok_or(bad("Pick one of the missions."))?;
    let (mine, all): (i64, i64) = sqlx::query_as("SELECT count(*) FILTER (WHERE host = $1), count(*) FROM calls WHERE created_at > $2").bind(me.id).bind(now() - limits::DAY).fetch_one(&app.db).await?;
    if mine >= CALLS_EACH {
        return Err(too_many("That’s a lot of invites for one day. Try again tomorrow."));
    }
    if all >= app.cfg.calls_per_day {
        tracing::warn!("today's calls are used up");
        return Err(too_many("Every booth is taken today. Practice on your own, and try again tomorrow."));
    }
    // 60 bits, without letters that look alike.
    const LETTERS: &[u8; 32] = b"abcdefghjkmnpqrstuvwxyz234567899";
    let code: String = rand::random::<[u8; 12]>().iter().map(|b| LETTERS[(b % 31) as usize] as char).collect();
    sqlx::query("INSERT INTO calls (id, code, mission_id, host, created_at) VALUES ($1, $2, $3, $4, $5)")
        .bind(Uuid::new_v4()).bind(&code).bind(&m.id).bind(me.id).bind(now()).execute(&app.db).await?;
    Ok(Json(Invite { code, mission_id: m.id.clone(), host: me.name, mine: true, open: true }))
}

pub async fn invite(State(app): State<App>, me: Option<OptionalPlayer>, Path(code): Path<String>) -> Result<Json<Invite>> {
    let me = me.map(|p| p.0.id);
    let c = by_code(&app, &code).await?;
    let host: Option<String> = sqlx::query_scalar("SELECT name FROM players WHERE id = $1").bind(c.host).fetch_optional(&app.db).await?;
    let seated = me.is_some() && (c.host == me || c.guest == me);
    Ok(Json(Invite { host: host.ok_or(Error::NotFound)?, mine: c.host.is_some() && c.host == me, open: c.ended_at.is_none() && (seated || c.guest.is_none()), code: c.code, mission_id: c.mission_id }))
}

pub struct OptionalPlayer(Player);
impl axum::extract::OptionalFromRequestParts<App> for OptionalPlayer {
    type Rejection = Error;
    async fn from_request_parts(parts: &mut axum::http::request::Parts, app: &App) -> Result<Option<Self>> {
        match <Player as axum::extract::FromRequestParts<App>>::from_request_parts(parts, app).await {
            Ok(p) => Ok(Some(OptionalPlayer(p))),
            Err(Error::SignIn) => Ok(None),
            Err(e) => Err(e),
        }
    }
}

fn livekit_token(app: &App, who: serde_json::Value, video: serde_json::Value) -> String {
    let enc = |v: serde_json::Value| URL_SAFE_NO_PAD.encode(v.to_string());
    let t = now() / 1000;
    let body = format!("{}.{}", enc(json!({ "alg": "HS256", "typ": "JWT" })), enc(json!({
        "iss": app.cfg.livekit_key, "sub": who["id"], "name": who["name"], "nbf": t - 10, "exp": t + 600,
        "video": video,
    })));
    let mut mac = Hmac::<sha2::Sha256>::new_from_slice(app.cfg.livekit_secret.as_bytes()).expect("any key length");
    mac.update(body.as_bytes());
    format!("{body}.{}", URL_SAFE_NO_PAD.encode(mac.finalize().into_bytes()))
}

fn seat_token(app: &App, me: &Player, room: Uuid) -> String {
    livekit_token(app, json!({ "id": me.id, "name": me.name }), json!({ "room": room, "roomJoin": true, "canPublish": true, "canSubscribe": true, "canPublishData": false, "canPublishSources": ["camera", "microphone"] }))
}

/// Closes the video room itself, so nobody can stay on, unseen and on our bill, after a call ends.
async fn close_room(app: App, room: Uuid) {
    // Both pages hang up by themselves when a call ends. This is for one that didn't.
    tokio::time::sleep(std::time::Duration::from_secs(3)).await;
    let url = format!("{}/twirp/livekit.RoomService/DeleteRoom", app.cfg.livekit_url.replacen("ws", "http", 1).trim_end_matches('/'));
    let token = livekit_token(&app, json!({ "id": "tong" }), json!({ "roomCreate": true }));
    match app.ai.http.post(url).bearer_auth(token).json(&json!({ "room": room })).send().await {
        // Not found is fine: the last person had already left.
        Ok(r) if r.status().is_success() || r.status() == StatusCode::NOT_FOUND => {}
        Ok(r) => tracing::warn!(call = %room, "closing the room: {}", r.status()),
        Err(e) => tracing::warn!(call = %room, "closing the room: {e}"),
    }
}

pub async fn join(State(app): State<App>, me: Player, Path(code): Path<String>) -> Result<Json<Seat>> {
    let c = by_code(&app, &code).await?;
    if c.ended_at.is_some() {
        return Err(Error::Refused(StatusCode::GONE, "This call has ended."));
    }
    if c.host != Some(me.id) && c.guest != Some(me.id) {
        let taken = Error::Refused(StatusCode::CONFLICT, "This seat is taken.");
        let blocked: bool = sqlx::query_scalar("SELECT EXISTS (SELECT 1 FROM blocks WHERE (blocker = $1 AND blocked = $2) OR (blocker = $2 AND blocked = $1))").bind(me.id).bind(c.host).fetch_one(&app.db).await?;
        // Someone who was blocked sees the same message as anyone else.
        if blocked || sqlx::query("UPDATE calls SET guest = $2 WHERE id = $1 AND guest IS NULL AND host IS NOT NULL").bind(c.id).bind(me.id).execute(&app.db).await?.rows_affected() == 0 {
            return Err(taken);
        }
        app.hub.changed(c.id);
    }
    Ok(Json(Seat { call_id: c.id, mission_id: c.mission_id, url: app.cfg.livekit_url.clone(), token: seat_token(&app, &me, c.id) }))
}

#[derive(serde::Deserialize)]
pub struct At {
    /// Where this piece starts, in milliseconds since the call began.
    at: i64,
}

pub async fn audio(State(app): State<App>, me: Player, Path(code): Path<String>, Query(q): Query<At>, body: Bytes) -> Result<StatusCode> {
    let c = mine(&app, &code, me.id).await?;
    if !c.recording() {
        return Err(Error::Refused(StatusCode::CONFLICT, "This call isn’t being recorded."));
    }
    let elapsed = now() - c.started_at.unwrap_or_default();
    if body.len() % 2 != 0 || !(0..app.cfg.longest_call.min(elapsed) + 5_000).contains(&q.at) {
        return Err(bad("That audio doesn’t fit this call."));
    }
    let path = audio_path(&app, c.id, me.id);
    tokio::fs::create_dir_all(audio_dir(&app, c.id)).await?;
    // Pieces land where they belong in time, so mutes and dropouts become silence.
    let mut f = tokio::fs::OpenOptions::new().create(true).write(true).truncate(false).open(&path).await?;
    f.seek(SeekFrom::Start((q.at * BYTES_PER_MS) as u64)).await?;
    f.write_all(&body).await?;
    f.flush().await?;
    if !by_id(&app, c.id).await?.recording() {
        // Someone said no while this was being saved.
        tokio::fs::remove_dir_all(audio_dir(&app, c.id)).await.ok();
    }
    Ok(StatusCode::NO_CONTENT)
}

/// The last quarter minute, read from what both people have sent so far.
async fn live_help(app: &App, c: &Call, me: Uuid) -> Option<Exercise> {
    if !c.recording() || app.ai.speech.is_none() || app.ai.tutor.is_none() || !app.limits.allow(format!("help {me}"), LIVE_HELPS) {
        return None;
    }
    let from = (now() - c.started_at? - 15_000).max(0);
    let read = async |player: Option<Uuid>| -> Vec<u8> {
        let Some(p) = player else { return vec![] };
        let mut end = vec![];
        if let Ok(mut f) = tokio::fs::File::open(audio_path(app, c.id, p)).await {
            f.seek(SeekFrom::Start((from * BYTES_PER_MS) as u64)).await.ok();
            f.read_to_end(&mut end).await.ok();
        }
        end
    };
    let (a, b) = (read(Some(me)).await, read(c.other(me)).await);
    let (mine, theirs) = tokio::try_join!(app.ai.transcribe(&a), app.ai.transcribe(&b)).inspect_err(|e| tracing::warn!("help: {e:#}")).ok()?;
    let turns = tong_core::recap::conversation(&mine, &theirs);
    if turns.iter().all(|t| t.mine) {
        return None;
    }
    tracing::info!(call = %c.id, "help: heard {} turns", turns.len());
    app.ai.help(content::mission(&c.mission_id)?, &turns).await.inspect_err(|e| tracing::warn!("help: {e:#}")).ok()
}

pub async fn help(State(app): State<App>, me: Player, Path(code): Path<String>) -> Result<Json<Help>> {
    let c = mine(&app, &code, me.id).await?;
    if c.started_at.is_none() || c.ended_at.is_some() {
        return Err(Error::Refused(StatusCode::CONFLICT, "Help works once you’re both here."));
    }
    let at = now() - c.started_at.unwrap_or_default();
    // Someone is waiting for an answer, so a slow model loses to the hint we already have.
    let live = tokio::time::timeout(Duration::from_millis(5_000), live_help(&app, &c, me.id)).await.ok().flatten();
    let m = content::mission(&c.mission_id).ok_or(Error::NotFound)?;
    let exercise = live.clone().unwrap_or_else(|| m.goals.iter().chain(c.twist()).find(|g| !c.goals.contains(&g.id)).map_or(&m.spare, |g| &g.help).clone());

    let mut tx = app.db.begin().await?;
    sqlx::query("SELECT 1 FROM players WHERE id = $1 FOR UPDATE").bind(me.id).execute(&mut *tx).await?;
    let better = text::words(&exercise.better);
    let known = learn::all(&mut tx, me.id).await?.into_iter().find(|m| text::words(&m.exercise.better) == better);
    let id = match known {
        // The same phrase again: one moment that comes back sooner, rather than two.
        Some(mut m) => {
            let asked: bool = sqlx::query_scalar("SELECT EXISTS (SELECT 1 FROM helps WHERE call_id = $1 AND moment_id = $2)").bind(c.id).bind(m.id).fetch_one(&mut *tx).await?;
            if !asked {
                m.closed_at = None;
                m.answer(Outcome::Missed, now());
                learn::save(&mut tx, &m).await?;
            }
            m.id
        }
        None => {
            let partner: Option<String> = sqlx::query_scalar("SELECT name FROM players WHERE id = $1").bind(c.other(me.id)).fetch_optional(&mut *tx).await?;
            let m = Moment { call_id: Some(c.id), partner, ..Moment::new(Uuid::new_v4(), Source::Rescue, exercise.clone(), now()) };
            learn::insert(&mut tx, me.id, &m).await?;
            m.id
        }
    };
    sqlx::query("INSERT INTO helps (call_id, player_id, moment_id, at_ms) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING").bind(c.id).bind(me.id).bind(id).bind(at).execute(&mut *tx).await?;
    tx.commit().await?;
    Ok(Json(Help { exercise, live: live.is_some() }))
}

/// Ends the call for both people and queues the recap.
pub async fn finish(app: &App, id: Uuid) -> Result<()> {
    let mut tx = app.db.begin().await?;
    let ended: Option<Option<i64>> = sqlx::query_scalar("UPDATE calls SET ended_at = $2 WHERE id = $1 AND ended_at IS NULL RETURNING started_at").bind(id).bind(now()).fetch_optional(&mut *tx).await?;
    if let Some(Some(_)) = ended {
        crate::jobs::queue(&mut tx, id).await?;
    }
    tx.commit().await?;
    if ended.is_some() {
        tokio::spawn(close_room(app.clone(), id));
    }
    app.wake.notify_one();
    app.hub.changed(id);
    Ok(())
}

pub async fn end(State(app): State<App>, me: Player, Path(code): Path<String>) -> Result<StatusCode> {
    finish(&app, mine(&app, &code, me.id).await?.id).await?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(serde::Deserialize)]
pub struct Report {
    /// Empty when someone only wants to block.
    reason: String,
}

/// Reporting always blocks too, so the two are never seated together again.
pub async fn report(State(app): State<App>, me: Player, Path(code): Path<String>, Json(b): Json<Report>) -> Result<StatusCode> {
    let c = mine(&app, &code, me.id).await?;
    let other = c.other(me.id).ok_or(bad("Nobody else is in this call."))?;
    sqlx::query("INSERT INTO blocks (blocker, blocked) VALUES ($1, $2) ON CONFLICT DO NOTHING").bind(me.id).bind(other).execute(&app.db).await?;
    if !b.reason.trim().is_empty() {
        let reason: String = b.reason.chars().take(1000).collect();
        sqlx::query("INSERT INTO reports (call_id, reporter, reported, reason, created_at) VALUES ($1, $2, $3, $4, $5)").bind(c.id).bind(me.id).bind(other).bind(reason).bind(now()).execute(&app.db).await?;
        tracing::warn!(call = %c.id, "a player was reported");
    }
    finish(&app, c.id).await?;
    Ok(StatusCode::NO_CONTENT)
}
