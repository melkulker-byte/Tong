use crate::{App, auth::Player, error::{Error, Result, bad, too_many}, learn, limits, matching, now, seats};
use axum::{Json, body::Bytes, extract::{Path, Query, State}, http::{HeaderMap, StatusCode}};
use base64::{Engine, engine::general_purpose::URL_SAFE_NO_PAD};
use hmac::{Hmac, KeyInit, Mac};
use serde_json::json;
use sqlx::{PgExecutor, types::Json as Db};
use std::{io::SeekFrom, path::PathBuf, time::Duration};
use tokio::io::{AsyncReadExt, AsyncSeekExt, AsyncWriteExt};
use tong_core::{api::{Help, Invite, Seat}, content::{self, Exercise, Goal, Mission}, moment::{Moment, Outcome, Source}, text};
use uuid::Uuid;

/// 16 kHz, 16-bit mono.
pub const BYTES_PER_MS: i64 = 32;
/// More than anyone needs, and few enough that nobody can use up the day for everyone else.
const CALLS_EACH: i64 = 20;
/// Help written by the models, per person and hour. After that it's the hint we already have.
const LIVE_HELPS: usize = 30;
const NO_MISSION: Error = Error::Refused(StatusCode::UNPROCESSABLE_ENTITY, "Pick one of the missions.");
const ENDED: Error = Error::Refused(StatusCode::GONE, "This call has ended.");
const TAKEN: Error = Error::Refused(StatusCode::CONFLICT, "This seat is taken.");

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
    /// Tong put these two together. Nobody else can take a seat, and there's no camera.
    pub matched: bool,
    /// "Talk to them again?", after a matched call.
    pub host_again: Option<bool>,
    pub guest_again: Option<bool>,
    /// The only person who can take the other seat. They become the guest once they sit down.
    pub saved_for: Option<Uuid>,
}

impl Call {
    pub fn recording(&self) -> bool {
        self.host_records && self.guest_records && self.started_at.is_some() && self.ended_at.is_none()
    }
    fn seats(&self, me: Uuid) -> bool {
        self.host == Some(me) || self.guest == Some(me)
    }
    /// Also someone whose seat is saved, before they sit down.
    fn expects(&self, me: Uuid) -> bool {
        self.seats(me) || self.saved_for == Some(me)
    }
    pub fn other(&self, me: Uuid) -> Option<Uuid> {
        if self.host == Some(me) { self.guest.or(self.saved_for) } else { self.host }
    }
    /// In the order of their ids, like every lock on two players.
    pub fn people(&self) -> Vec<Uuid> {
        let mut ids: Vec<Uuid> = [self.host, self.guest].into_iter().flatten().collect();
        ids.sort_unstable();
        ids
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
    if c.seats(me) { Ok(c) } else { Err(Error::NotFound) }
}
/// The same, or one where a seat is saved for them: they can turn it down without sitting there.
async fn expecting(app: &App, code: &str, me: Uuid) -> Result<Call> {
    let c = by_code(app, code).await?;
    if c.expects(me) { Ok(c) } else { Err(Error::NotFound) }
}
/// Turns away people a booth isn't for. Anyone may look at an ordinary invite.
fn greet(c: &Call, me: Option<Uuid>) -> Result<()> {
    if me.is_some_and(|id| c.expects(id)) {
        return Ok(());
    }
    if c.saved_for.is_some() { Err(TAKEN) } else if c.matched { Err(Error::NotFound) } else { Ok(()) }
}

pub async fn blocked(db: impl PgExecutor<'_>, a: Uuid, b: Option<Uuid>) -> Result<bool> {
    Ok(sqlx::query_scalar("SELECT EXISTS (SELECT 1 FROM blocks WHERE (blocker = $1 AND blocked = $2) OR (blocker = $2 AND blocked = $1))").bind(a).bind(b).fetch_one(db).await?)
}

pub fn audio_dir(app: &App, call: Uuid) -> PathBuf {
    app.cfg.audio_dir.join(call.to_string())
}
pub fn audio_path(app: &App, call: Uuid, player: Uuid) -> PathBuf {
    audio_dir(app, call).join(format!("{player}.pcm"))
}

#[derive(serde::Deserialize)]
pub struct Create {
    /// Left out by Invite, which picks one. A page from before that sends its own.
    pub mission_id: Option<String>,
}

/// A booth this player already has a link to: first one where a friend is sitting, then one whose link nobody has used.
async fn unused(app: &App, me: Uuid) -> Result<Option<Call>> {
    let calls: Vec<Call> = sqlx::query_as("SELECT * FROM calls WHERE host = $1 AND NOT matched AND saved_for IS NULL AND started_at IS NULL AND ended_at IS NULL AND created_at > $2 ORDER BY created_at DESC")
        .bind(me).bind(now() - limits::DAY).fetch_all(&app.db).await?;
    let waiting = calls.iter().find(|c| c.guest.is_some_and(|g| app.hub.here(c.id, g)));
    let Some(c) = waiting.or_else(|| calls.iter().find(|c| c.guest.is_none())) else { return Ok(None) };
    // Its day starts over, so the link doesn't close soon after it's sent. A yes to recording from an earlier visit doesn't carry over.
    sqlx::query("UPDATE calls SET created_at = $2, host_records = host_records AND $3 WHERE id = $1").bind(c.id).bind(now()).bind(app.hub.here(c.id, me)).execute(&app.db).await?;
    Ok(Some(c.clone()))
}

/// The conversation these players did least recently, on either side of the table.
pub async fn least_recent(app: &App, players: &[Uuid]) -> Result<&'static Mission> {
    let done: Vec<(String, i64)> = sqlx::query_as("SELECT mission_id, max(started_at) FROM calls WHERE (host = ANY($1) OR guest = ANY($1)) AND started_at IS NOT NULL GROUP BY mission_id").bind(players).fetch_all(&app.db).await?;
    Ok(content::next_mission(&done.into_iter().collect()))
}

/// The one they picked, or the one they did least recently.
pub async fn chosen(app: &App, id: Option<&str>, players: &[Uuid]) -> Result<&'static Mission> {
    match id {
        Some(id) => content::mission(id).ok_or(NO_MISSION),
        None => least_recent(app, players).await,
    }
}

/// Refuses once this person has invited enough people today. A saved seat is an invite too, whoever it's for.
pub async fn room_each(db: impl PgExecutor<'_>, me: Uuid) -> Result<()> {
    let mine: i64 = sqlx::query_scalar("SELECT count(*) FROM calls WHERE host = $1 AND (NOT matched OR saved_for IS NOT NULL) AND created_at > $2").bind(me).bind(now() - limits::DAY).fetch_one(db).await?;
    if mine >= CALLS_EACH {
        return Err(too_many("That’s a lot of invites for one day. Try again tomorrow."));
    }
    Ok(())
}

/// Refuses once today's calls are used up, by friends and matches together.
/// A seat saved last week that's used today counts today too, since talking is what costs money.
pub async fn room_today(app: &App, db: impl PgExecutor<'_>) -> Result<()> {
    let all: i64 = sqlx::query_scalar("SELECT count(*) FROM calls WHERE created_at > $1 OR started_at > $1").bind(now() - limits::DAY).fetch_one(db).await?;
    if all >= app.cfg.calls_per_day {
        tracing::warn!("today's calls are used up");
        return Err(too_many("Every booth is taken today. Practice on your own, and try again tomorrow."));
    }
    Ok(())
}

/// 60 bits, without letters that look alike.
pub fn new_code() -> String {
    const LETTERS: &[u8; 32] = b"abcdefghjkmnpqrstuvwxyz234567899";
    rand::random::<[u8; 12]>().iter().map(|b| LETTERS[(b % 31) as usize] as char).collect()
}

pub async fn create(State(app): State<App>, me: Player, Json(b): Json<Create>) -> Result<Json<Invite>> {
    if b.mission_id.is_none() && let Some(c) = unused(&app, me.id).await? {
        return Ok(Json(describe(&app, c, Some(me.id)).await?));
    }
    let m = chosen(&app, b.mission_id.as_deref(), &[me.id]).await?;
    room_each(&app.db, me.id).await?;
    room_today(&app, &app.db).await?;
    let code = new_code();
    sqlx::query("INSERT INTO calls (id, code, mission_id, host, created_at) VALUES ($1, $2, $3, $4, $5)")
        .bind(Uuid::new_v4()).bind(&code).bind(&m.id).bind(me.id).bind(now()).execute(&app.db).await?;
    Ok(Json(Invite { code, mission_id: m.id.clone(), host: me.name, mine: true, open: true, guest: None, here: false, matched: false, saved_for: None }))
}

pub async fn describe(app: &App, c: Call, me: Option<Uuid>) -> Result<Invite> {
    // Neither of two people Tong just matched invited the other, so each sees the other as the host.
    let paired = c.matched && c.saved_for.is_none();
    let mine = c.host == me && !paired;
    let inviter = if c.host == me && paired { c.guest } else { c.host };
    let name = async |id: Option<Uuid>| sqlx::query_scalar::<_, String>("SELECT name FROM players WHERE id = $1").bind(id).fetch_optional(&app.db).await;
    let host = name(inviter).await?.ok_or(Error::NotFound)?;
    let seated = me.is_some_and(|id| c.expects(id));
    Ok(Invite {
        host, mine,
        matched: c.matched,
        open: c.ended_at.is_none() && (seated || c.guest.is_none()),
        guest: if mine { name(c.guest).await? } else { None },
        saved_for: name(c.saved_for).await?,
        here: (if mine { c.guest } else { inviter }).is_some_and(|other| app.hub.here(c.id, other)),
        code: c.code, mission_id: c.mission_id,
    })
}

pub async fn invite(State(app): State<App>, me: Option<OptionalPlayer>, Path(code): Path<String>) -> Result<Json<Invite>> {
    let (c, me) = (by_code(&app, &code).await?, me.map(|p| p.0.id));
    greet(&c, me)?;
    Ok(Json(describe(&app, c, me).await?))
}

#[derive(serde::Deserialize)]
pub struct Change {
    mission_id: String,
}

/// Only the host can change the conversation, and only until a friend takes the other seat.
pub async fn change(State(app): State<App>, me: Player, Path(code): Path<String>, Json(b): Json<Change>) -> Result<Json<Invite>> {
    let c = mine(&app, &code, me.id).await?;
    if c.host != Some(me.id) {
        return Err(Error::Refused(StatusCode::FORBIDDEN, "Only the person who invited you can change the conversation."));
    }
    let m = content::mission(&b.mission_id).ok_or(NO_MISSION)?;
    if c.ended_at.is_some() {
        return Err(ENDED);
    }
    // Checked and changed in one step, so it can't change under someone who is just sitting down.
    let changed: Option<Call> = sqlx::query_as("UPDATE calls SET mission_id = $2, goals = '[]' WHERE id = $1 AND (NOT matched OR saved_for IS NOT NULL) AND guest IS NULL AND started_at IS NULL AND ended_at IS NULL RETURNING *")
        .bind(c.id).bind(&m.id).fetch_optional(&app.db).await?;
    let c = changed.ok_or(Error::Refused(StatusCode::CONFLICT, "Your friend has taken their seat, so the conversation is set."))?;
    app.hub.changed(c.id);
    Ok(Json(describe(&app, c, Some(me.id)).await?))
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

/// LiveKit itself turns away any track that isn't listed here, whatever the page tries.
fn seat_token(app: &App, me: &Player, c: &Call) -> String {
    let sources: &[&str] = if c.matched { &["microphone"] } else { &["camera", "microphone"] };
    livekit_token(app, json!({ "id": me.id, "name": me.name }), json!({ "room": c.id, "roomJoin": true, "canPublish": true, "canSubscribe": true, "canPublishData": false, "canPublishSources": sources }))
}

/// Closes the video room itself, so nobody can stay on, unseen and on our bill, after a call ends.
pub async fn close_room(app: App, room: Uuid) {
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

/// Turning matching off, or changing the testers' code, also ends the calls it made.
pub async fn still_allowed(app: &App, c: &Call, headers: &HeaderMap) -> Result<()> {
    if c.matched && c.ended_at.is_none() && !matching::allowed(app, headers) {
        finish(app, c.id, None).await?;
        return Err(ENDED);
    }
    Ok(())
}

pub async fn join(State(app): State<App>, me: Player, headers: HeaderMap, Path(code): Path<String>) -> Result<Json<Seat>> {
    let mut c = by_code(&app, &code).await?;
    greet(&c, Some(me.id))?;
    if c.ended_at.is_some() {
        return Err(ENDED);
    }
    still_allowed(&app, &c, &headers).await?;
    if !c.seats(me.id) {
        // Someone who was blocked sees the same message as anyone else.
        if blocked(&app.db, me.id, c.host).await? {
            return Err(TAKEN);
        }
        // Read back, because the host may have just changed the conversation. A seat that emptied for good during a talk isn't free.
        c = sqlx::query_as("UPDATE calls SET guest = $2 WHERE id = $1 AND guest IS NULL AND host IS NOT NULL AND started_at IS NULL AND ended_at IS NULL RETURNING *").bind(c.id).bind(me.id).fetch_optional(&app.db).await?.ok_or(TAKEN)?;
        app.hub.changed(c.id);
    }
    if c.saved_for.is_some() && !app.hub.here(c.id, me.id) {
        // Days can pass between two visits, so a yes to recording from the last one doesn't carry over.
        sqlx::query("UPDATE calls SET host_records = host_records AND host IS DISTINCT FROM $2, guest_records = guest_records AND guest IS DISTINCT FROM $2 WHERE id = $1 AND started_at IS NULL").bind(c.id).bind(me.id).execute(&app.db).await?;
    }
    Ok(Json(Seat { call_id: c.id, token: seat_token(&app, &me, &c), mission_id: c.mission_id, url: app.cfg.livekit_url.clone() }))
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

/// Ends the call for both people and queues the recap. `by` is whoever chose to.
pub async fn finish(app: &App, id: Uuid, by: Option<Uuid>) -> Result<()> {
    let mut tx = app.db.begin().await?;
    let ended: Option<Call> = sqlx::query_as("UPDATE calls SET ended_at = $2 WHERE id = $1 AND ended_at IS NULL RETURNING *").bind(id).bind(now()).fetch_optional(&mut *tx).await?;
    if ended.as_ref().is_some_and(|c| c.started_at.is_some()) {
        crate::jobs::queue(&mut tx, id).await?;
    }
    tx.commit().await?;
    if let Some(c) = ended {
        tokio::spawn(close_room(app.clone(), id));
        if c.matched && c.saved_for.is_none() && c.started_at.is_none() {
            // Someone who came and sat here alone goes first when they look again.
            for p in [c.host, c.guest].into_iter().flatten().filter(|p| by != Some(*p) && app.hub.here(id, *p)) {
                matching::owe(app, p).await;
            }
        }
    }
    app.wake.notify_one();
    app.hub.changed(id);
    Ok(())
}

#[derive(serde::Deserialize)]
pub struct End {
    /// Sent by a booth when someone walks out of it, rather than by "Not now": a saved seat stays until the talk has started.
    #[serde(default)]
    keep: bool,
}

pub async fn end(State(app): State<App>, me: Player, Path(code): Path<String>, Query(q): Query<End>) -> Result<StatusCode> {
    let c = expecting(&app, &code, me.id).await?;
    if !(q.keep && c.saved_for.is_some() && c.started_at.is_none()) {
        finish(&app, c.id, Some(me.id)).await?;
    }
    Ok(StatusCode::NO_CONTENT)
}

#[derive(serde::Deserialize)]
pub struct Report {
    /// Empty when someone only wants to block.
    reason: String,
}

/// Reporting always blocks too, so the two are never seated together again.
pub async fn report(State(app): State<App>, me: Player, Path(code): Path<String>, Json(b): Json<Report>) -> Result<StatusCode> {
    let c = expecting(&app, &code, me.id).await?;
    let other = c.other(me.id).ok_or(bad("Nobody else is in this call."))?;
    let mut tx = app.db.begin().await?;
    seats::hold(&mut tx, me.id, other).await?;
    sqlx::query("INSERT INTO blocks (blocker, blocked) VALUES ($1, $2) ON CONFLICT DO NOTHING").bind(me.id).bind(other).execute(&mut *tx).await?;
    tx.commit().await?;
    matching::part(&app, me.id, other).await;
    seats::part(&app, me.id, other).await?;
    if !b.reason.trim().is_empty() {
        let reason: String = b.reason.chars().take(1000).collect();
        sqlx::query("INSERT INTO reports (call_id, reporter, reported, reason, created_at) VALUES ($1, $2, $3, $4, $5)").bind(c.id).bind(me.id).bind(other).bind(reason).bind(now()).execute(&app.db).await?;
        tracing::warn!(call = %c.id, "a player was reported");
    }
    finish(&app, c.id, Some(me.id)).await?;
    Ok(StatusCode::NO_CONTENT)
}
