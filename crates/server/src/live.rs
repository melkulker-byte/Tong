//! The shared state of a call: who's here, who agreed to record, and which goals are done.

use crate::{App, auth::Player, calls::{self, Call}, error::Result, now};
use axum::{extract::{Path, State, ws::{Message, WebSocket, WebSocketUpgrade}}, http::HeaderMap, response::Response};
use futures_util::{SinkExt, StreamExt};
use sqlx::types::Json as Db;
use std::{collections::HashMap, sync::Mutex, time::Duration};
use tokio::sync::broadcast;
use tong_core::{api::{Live, Person}, content};
use uuid::Uuid;

struct Room {
    here: HashMap<Uuid, u32>,
    changed: broadcast::Sender<()>,
    empty_since: Option<i64>,
    here_since: i64,
}

#[derive(Default)]
pub struct Hub(Mutex<HashMap<Uuid, Room>>);

impl Hub {
    fn enter(&self, call: Uuid, player: Uuid) -> broadcast::Receiver<()> {
        let mut rooms = self.0.lock().unwrap();
        let room = rooms.entry(call).or_insert_with(|| Room { here: HashMap::new(), changed: broadcast::channel(32).0, empty_since: None, here_since: now() });
        if room.here.is_empty() {
            room.here_since = now();
        }
        *room.here.entry(player).or_default() += 1;
        room.empty_since = None;
        room.changed.subscribe()
    }
    fn exit(&self, call: Uuid, player: Uuid) {
        if let Some(room) = self.0.lock().unwrap().get_mut(&call) {
            if let Some(n) = room.here.get_mut(&player) {
                *n -= 1;
                if *n == 0 {
                    room.here.remove(&player);
                }
            }
            if room.here.is_empty() {
                room.empty_since = Some(now());
            }
        }
    }
    pub fn here(&self, call: Uuid, player: Uuid) -> bool {
        self.0.lock().unwrap().get(&call).is_some_and(|r| r.here.contains_key(&player))
    }
    pub fn changed(&self, call: Uuid) {
        if let Some(room) = self.0.lock().unwrap().get(&call) {
            room.changed.send(()).ok();
        }
    }
    /// When the last person dropped off, or `None` while someone is here.
    pub fn empty_since(&self, call: Uuid, boot: i64) -> Option<i64> {
        self.0.lock().unwrap().get(&call).map_or(Some(boot), |r| r.empty_since)
    }
    /// When someone sat down, or `None` while nobody is here.
    pub fn here_since(&self, call: Uuid) -> Option<i64> {
        self.0.lock().unwrap().get(&call).filter(|r| !r.here.is_empty()).map(|r| r.here_since)
    }
    pub fn forget(&self, call: Uuid) {
        let mut rooms = self.0.lock().unwrap();
        if rooms.get(&call).is_some_and(|r| r.here.is_empty()) {
            rooms.remove(&call);
        }
    }
}

async fn snapshot(app: &App, call: Uuid) -> Result<Live> {
    let c = calls::by_id(app, call).await?;
    let ids: Vec<Uuid> = [c.host, c.guest].into_iter().flatten().collect();
    let names: HashMap<Uuid, String> = sqlx::query_as::<_, (Uuid, String)>("SELECT id, name FROM players WHERE id = ANY($1)").bind(&ids).fetch_all(&app.db).await?.into_iter().collect();
    let people = [(c.host, c.host_records), (c.guest, c.guest_records)].into_iter()
        .filter_map(|(id, record)| Some(Person { id: id?, name: names.get(&id?)?.clone(), here: app.hub.here(call, id?), record })).collect();
    let (twist, recording) = (c.twist().map(|t| t.id.clone()), c.recording());
    // The twist is saved with the goals, but it isn't one of the three.
    let (done, goals): (Vec<_>, Vec<_>) = c.goals.0.into_iter().partition(|id| content::mission(&c.mission_id).is_some_and(|m| m.twist(c.id).id == *id));
    Ok(Live { mission_id: c.mission_id, people, recording, goals, twist, twist_done: !done.is_empty(), ends_at: c.started_at.map(|s| s + app.cfg.longest_call), started_at: c.started_at, ended: c.ended_at.is_some(), now: now() })
}

#[derive(serde::Deserialize)]
#[serde(tag = "t", rename_all = "snake_case")]
enum Say {
    /// Yes or no to recording. It takes a yes from both.
    Record { yes: bool },
    Goal { id: String, done: bool },
    /// How long this person has spoken so far, measured on their device.
    Spoke { ms: i64 },
}

async fn hear(app: &App, call: Uuid, me: Uuid, text: &str) -> Result<()> {
    let Ok(say) = serde_json::from_str::<Say>(text) else { return Ok(()) };
    let c = calls::by_id(app, call).await?;
    if c.ended_at.is_some() {
        return Ok(());
    }
    let host = c.host == Some(me);
    match say {
        Say::Record { yes } => {
            let q = if host { "UPDATE calls SET host_records = $2 WHERE id = $1" } else { "UPDATE calls SET guest_records = $2 WHERE id = $1" };
            sqlx::query(q).bind(call).bind(yes).execute(&app.db).await?;
            if yes && calls::by_id(app, call).await?.recording() {
                let app = app.clone();
                tokio::spawn(async move { app.ai.warm().await });
            }
            if !yes {
                // Taking back a yes deletes what was recorded.
                tokio::fs::remove_dir_all(calls::audio_dir(app, call)).await.ok();
            }
        }
        Say::Goal { id, done } => {
            let mission = content::mission(&c.mission_id);
            if !mission.is_some_and(|m| m.goals.iter().chain(c.twist()).any(|g| g.id == id)) {
                return Ok(());
            }
            let q = if done { "UPDATE calls SET goals = goals || $2 WHERE id = $1 AND NOT goals @> $2" } else { "UPDATE calls SET goals = goals - ($2 ->> 0) WHERE id = $1" };
            sqlx::query(q).bind(call).bind(Db([id])).execute(&app.db).await?;
        }
        Say::Spoke { ms } => {
            let most = c.started_at.map_or(0, |s| now() - s);
            let q = if host { "UPDATE calls SET host_spoke = $2 WHERE id = $1" } else { "UPDATE calls SET guest_spoke = $2 WHERE id = $1" };
            sqlx::query(q).bind(call).bind(ms.clamp(0, most)).execute(&app.db).await?;
            return Ok(());
        }
    }
    app.hub.changed(call);
    Ok(())
}

pub async fn connect(State(app): State<App>, me: Player, Path(code): Path<String>, headers: HeaderMap, ws: WebSocketUpgrade) -> Result<Response> {
    let call = calls::mine(&app, &code, me.id).await?;
    calls::still_allowed(&app, &call, &headers).await?;
    Ok(ws.max_message_size(4096).on_upgrade(move |socket| serve(app, call, me.id, socket)))
}

async fn serve(app: App, call: Call, me: Uuid, socket: WebSocket) {
    let id = call.id;
    let mut changed = app.hub.enter(id, me);
    // The clock starts the first time both people are in the room.
    if let (Some(h), Some(g)) = (call.host, call.guest) && app.hub.here(id, h) && app.hub.here(id, g) {
        sqlx::query("UPDATE calls SET started_at = $2 WHERE id = $1 AND started_at IS NULL AND ended_at IS NULL").bind(id).bind(now()).execute(&app.db).await.ok();
    }
    app.hub.changed(id);
    let (mut tx, mut rx) = socket.split();
    let mut beat = tokio::time::interval(Duration::from_secs(15));
    let mut quiet = 0;
    loop {
        tokio::select! {
            r = changed.recv() => {
                if matches!(r, Err(broadcast::error::RecvError::Closed)) { break }
                let Ok(state) = snapshot(&app, id).await else { break };
                let ended = state.ended;
                let text = serde_json::to_string(&state).expect("plain data");
                if tx.send(Message::Text(text.into())).await.is_err() || ended { break }
            }
            _ = beat.tick() => {
                quiet += 1;
                if quiet > 3 || tx.send(Message::Ping(Default::default())).await.is_err() { break }
            }
            m = rx.next() => {
                quiet = 0;
                match m {
                    Some(Ok(Message::Text(t))) => { hear(&app, id, me, &t).await.ok(); }
                    Some(Ok(Message::Close(_)) | Err(_)) | None => break,
                    _ => {}
                }
            }
        }
    }
    app.hub.exit(id, me);
    app.hub.changed(id);
}
