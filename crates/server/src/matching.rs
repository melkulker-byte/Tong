//! Press start: a line of people who want to talk, and a few seconds in which two of them decide.
//! Off unless `MATCHING` says otherwise. HOSTING.md lists what has to exist before strangers can meet.

use crate::{App, auth::{self, Player}, calls, error::{Error, Result, too_many}, limits, now};
use anyhow::{bail, ensure};
use axum::{Json, extract::{ConnectInfo, Path, State, ws::{Message, WebSocket, WebSocketUpgrade}}, http::{HeaderMap, StatusCode, header}, response::{IntoResponse, Response}};
use base64::{Engine, engine::general_purpose::URL_SAFE_NO_PAD};
use futures_util::{SinkExt, StreamExt};
use hmac::{Hmac, KeyInit, Mac};
use std::{collections::{HashMap, HashSet}, time::Duration};
use tokio::sync::{Mutex, Notify, mpsc::{self, UnboundedSender}};
use tong_core::{api::{Line, Matching}, recap::Again};
use uuid::Uuid;

/// Nobody needs to meet more people than this in an hour, and it stops anyone from skipping through everyone's names.
const MEETINGS_EACH: i64 = 10;
/// How long someone keeps the front of the line after the other person didn't show up.
const OWED: i64 = 2 * 60_000;
const COOKIE: &str = "tong_tester";

pub enum Switch {
    Off,
    /// Only people who opened the private link, which ends in this code.
    Testers(String),
    On,
}

impl Switch {
    pub fn read(mode: &str, code: String) -> anyhow::Result<Self> {
        Ok(match mode {
            "off" => Self::Off,
            "testers" => {
                ensure!(code.len() >= 16 && code.bytes().all(|b| b.is_ascii_alphanumeric()), "Set MATCHING_CODE to at least 16 letters and digits that nobody can guess.");
                Self::Testers(code)
            }
            "on" => {
                tracing::warn!("MATCHING IS ON: anyone who says they're 18 can now be put in a call with a stranger. This needs real accounts, age checks, speech moderation, a way to ban someone and a person who reads every report. See HOSTING.md.");
                Self::On
            }
            _ => bail!("MATCHING should be off, testers or on."),
        })
    }
}

/// What a tester's browser keeps instead of the code. Changing the code makes every old one useless.
fn pass(code: &str) -> Hmac<sha2::Sha256> {
    let mut mac = Hmac::new_from_slice(code.as_bytes()).expect("any key length");
    mac.update(COOKIE.as_bytes());
    mac
}

/// Asked again on every request, so nobody keeps an old yes.
pub fn allowed(app: &App, headers: &HeaderMap) -> bool {
    match &app.cfg.matching {
        Switch::Off => false,
        Switch::Testers(code) => auth::cookie(headers, COOKIE).and_then(|c| URL_SAFE_NO_PAD.decode(c).ok()).is_some_and(|c| pass(code).verify_slice(&c).is_ok()),
        Switch::On => true,
    }
}

pub async fn open(State(app): State<App>, headers: HeaderMap) -> Json<Matching> {
    Json(Matching { open: allowed(&app, &headers) })
}

#[derive(serde::Deserialize)]
pub struct Code {
    code: String,
}

/// Opening the private link. Comparing two passes takes as long for a near miss as for a bad guess.
pub async fn tester(State(app): State<App>, ConnectInfo(peer): ConnectInfo<std::net::SocketAddr>, headers: HeaderMap, Json(b): Json<Code>) -> Result<impl IntoResponse> {
    if !app.limits.allow(format!("tester {}", limits::visitor(&app, &headers, peer)), 20) {
        return Err(too_many("Too many tries. Try again in an hour."));
    }
    let given = pass(&b.code).finalize().into_bytes();
    match &app.cfg.matching {
        Switch::Testers(code) if pass(code).verify_slice(&given).is_ok() => {}
        _ => return Err(Error::Refused(StatusCode::FORBIDDEN, "This link doesn’t work. Ask whoever sent it for a new one.")),
    }
    let secure = if app.cfg.https { "; Secure" } else { "" };
    let set = format!("{COOKIE}={}; Path=/api; Max-Age=2592000; HttpOnly; SameSite=Lax{secure}", URL_SAFE_NO_PAD.encode(given));
    Ok(([(header::SET_COOKIE, set)], StatusCode::NO_CONTENT))
}

struct Person {
    id: Uuid,
    name: String,
    /// The tab they're looking in. A newer one takes over.
    tab: Uuid,
    since: i64,
    next: bool,
    tell: UnboundedSender<Line>,
}

impl Person {
    fn out(&self, why: &str) {
        self.tell.send(Line::Out { why: why.into() }).ok();
    }
}

/// Two people who have a few seconds to sit down together.
struct Offer {
    id: Uuid,
    people: [Person; 2],
    sat: [bool; 2],
    mission_id: String,
    until: i64,
}

#[derive(Default)]
struct People {
    /// Whoever is first goes first.
    line: Vec<Person>,
    offers: Vec<Offer>,
    /// People whose partner never reached the booth, and since when.
    owed: HashMap<Uuid, i64>,
}

/// It lives in memory: a restart closes every connection, and with it the line.
#[derive(Default)]
pub struct Queue {
    people: Mutex<People>,
    wake: Notify,
}

impl People {
    fn find(&mut self, id: Uuid) -> Option<&mut Person> {
        self.line.iter_mut().chain(self.offers.iter_mut().flat_map(|o| &mut o.people)).find(|p| p.id == id)
    }
    /// Tells someone where they are now.
    fn show(&self, id: Uuid) {
        if let Some(p) = self.line.iter().find(|p| p.id == id) {
            p.tell.send(Line::Waiting { since: p.since, next: p.next, now: now() }).ok();
        }
        for o in &self.offers {
            let Some(i) = o.people.iter().position(|p| p.id == id) else { continue };
            o.people[i].tell.send(Line::Meet { id: o.id, name: o.people[1 - i].name.clone(), mission_id: o.mission_id.clone(), sat: o.sat[i], until: o.until, now: now() }).ok();
        }
    }
    /// The other person hears the same thing whatever the reason was.
    fn front(&mut self, mut p: Person) {
        let id = p.id;
        p.next = true;
        self.line.insert(0, p);
        self.show(id);
    }
    fn take(&mut self, id: Uuid) -> Option<Person> {
        if let Some(i) = self.line.iter().position(|p| p.id == id) {
            return Some(self.line.remove(i));
        }
        let i = self.offers.iter().position(|o| o.people.iter().any(|p| p.id == id))?;
        let [a, b] = self.offers.remove(i).people;
        let (gone, other) = if a.id == id { (a, b) } else { (b, a) };
        self.front(other);
        Some(gone)
    }
}

/// For someone who deleted their data.
pub async fn leave(app: &App, id: Uuid) {
    app.queue.people.lock().await.take(id);
    app.queue.wake.notify_one();
}

/// For two people who should no longer meet, because one just blocked the other.
pub async fn part(app: &App, a: Uuid, b: Uuid) {
    let mut s = app.queue.people.lock().await;
    if let Some(i) = s.offers.iter().position(|o| o.people.iter().all(|p| p.id == a || p.id == b)) {
        s.offers.remove(i).people.into_iter().rev().for_each(|p| s.front(p));
    }
    app.queue.wake.notify_one();
}

/// For someone left alone in a booth. Their page goes back to the line by itself.
pub async fn owe(app: &App, id: Uuid) {
    app.queue.people.lock().await.owed.insert(id, now());
}

/// Does all the matching, one pair at a time, so two pairs can never share a person.
pub async fn work(app: App) {
    loop {
        let wait = {
            let mut s = app.queue.people.lock().await;
            if let Err(Error::Server(e)) = step(&app, &mut s).await {
                tracing::error!("matching: {e:#}");
            }
            s.offers.iter().map(|o| o.until - now()).min().unwrap_or(5_000).clamp(0, 5_000)
        };
        tokio::select! { _ = app.queue.wake.notified() => {}, _ = tokio::time::sleep(Duration::from_millis(wait as u64)) => {} }
    }
}

async fn step(app: &App, s: &mut People) -> Result<()> {
    s.owed.retain(|_, t| now() - *t < OWED);
    while let Some(i) = s.offers.iter().position(|o| o.sat == [true, true]) {
        let o = s.offers.remove(i);
        match booth(app, &o).await {
            Ok(Some(code)) => o.people.iter().for_each(|p| { p.tell.send(Line::Booth { code: code.clone() }).ok(); }),
            Err(Error::Refused(_, why)) => o.people.iter().for_each(|p| p.out(why)),
            failed => {
                o.people.into_iter().rev().for_each(|p| s.front(p));
                failed?;
            }
        }
    }
    while let Some(i) = s.offers.iter().position(|o| o.until <= now()) {
        let o = s.offers.remove(i);
        for (p, sat) in o.people.into_iter().zip(o.sat) {
            if sat { s.front(p) } else { p.out("You didn’t sit down in time.") }
        }
    }
    while pair(app, s).await? {}
    Ok(())
}

/// `None` if one of them has blocked the other in the meantime.
async fn booth(app: &App, o: &Offer) -> Result<Option<String>> {
    calls::room_today(app, &app.db).await?;
    let (code, [a, b]) = (calls::new_code(), &o.people);
    let made = sqlx::query("INSERT INTO calls (id, code, mission_id, host, guest, matched, created_at) SELECT $1, $2, $3, $4, $5, true, $6 WHERE NOT EXISTS (SELECT 1 FROM blocks WHERE (blocker = $4 AND blocked = $5) OR (blocker = $5 AND blocked = $4))")
        .bind(Uuid::new_v4()).bind(&code).bind(&o.mission_id).bind(a.id).bind(b.id).bind(now()).execute(&app.db).await?;
    Ok((made.rows_affected() == 1).then_some(code))
}

/// Offers the first two people who can meet to each other. `false` when nobody is left to pair.
async fn pair(app: &App, s: &mut People) -> Result<bool> {
    if s.line.is_empty() {
        return Ok(false);
    }
    let ids: Vec<Uuid> = s.line.iter().map(|p| p.id).collect();
    let met: HashMap<Uuid, i64> = sqlx::query_as("SELECT p.id, (SELECT count(*) FROM meetings m WHERE p.id IN (m.one, m.two) AND m.made_at > $2) FROM players p WHERE p.id = ANY($1)")
        .bind(&ids).bind(now() - limits::HOUR).fetch_all(&app.db).await?.into_iter().collect();
    s.line.retain(|p| match met.get(&p.id) {
        // They deleted their data just as they joined.
        None => false,
        Some(n) if *n >= MEETINGS_EACH => { p.out("You’ve met a lot of people this hour. Take a break, and try again in a while."); false }
        _ => true,
    });
    let apart: HashSet<(Uuid, Uuid)> = sqlx::query_as("SELECT blocker, blocked FROM blocks WHERE blocker = ANY($1) AND blocked = ANY($1) UNION SELECT one, two FROM meetings WHERE one = ANY($1) AND two = ANY($1) AND made_at > $2")
        .bind(&ids).bind(now() - limits::DAY).fetch_all(&app.db).await?.into_iter().collect();
    let can_meet = |a: Uuid, b: Uuid| !apart.contains(&(a, b)) && !apart.contains(&(b, a));
    let n = s.line.len();
    let Some((i, j)) = (0..n).flat_map(|i| (i + 1..n).map(move |j| (i, j))).find(|&(i, j)| can_meet(s.line[i].id, s.line[j].id)) else { return Ok(false) };
    let (a, b) = (s.line[i].id, s.line[j].id);
    let mission_id = calls::least_recent(app, &[a, b]).await?.id.clone();
    sqlx::query("INSERT INTO meetings (one, two, made_at) VALUES ($1, $2, $3)").bind(a).bind(b).bind(now()).execute(&app.db).await?;
    let second = s.line.remove(j);
    let people = [s.line.remove(i), second];
    s.offers.push(Offer { id: Uuid::new_v4(), people, sat: [false; 2], mission_id, until: now() + app.cfg.sit_ms });
    s.show(a);
    s.show(b);
    Ok(true)
}

#[derive(serde::Deserialize)]
#[serde(tag = "t", rename_all = "snake_case")]
enum Say {
    /// Both name the offer, so a late tap can't answer the next one.
    Sit { id: Uuid },
    Skip { id: Uuid },
}

async fn hear(app: &App, me: Uuid, text: &str) {
    let Ok(say) = serde_json::from_str::<Say>(text) else { return };
    let mut s = app.queue.people.lock().await;
    let (Say::Sit { id } | Say::Skip { id }) = say;
    let Some(o) = s.offers.iter_mut().find(|o| o.id == id) else { return };
    let Some(i) = o.people.iter().position(|p| p.id == me) else { return };
    if let Say::Sit { .. } = say {
        o.sat[i] = true;
    } else if let Some(mut p) = s.take(me) {
        // Someone who skips lets the others go first.
        p.next = false;
        s.line.push(p);
    }
    s.show(me);
    app.queue.wake.notify_one();
}

pub async fn connect(State(app): State<App>, headers: HeaderMap, me: Player, ws: WebSocketUpgrade) -> Result<Response> {
    if !allowed(&app, &headers) {
        return Err(Error::NotFound);
    }
    Ok(ws.max_message_size(4096).on_upgrade(move |socket| serve(app, me, socket)))
}

async fn enter(app: &App, me: &Player, tab: Uuid, tell: UnboundedSender<Line>) {
    if let Err(Error::Refused(_, why)) = calls::room_today(app, &app.db).await {
        tell.send(Line::Out { why: why.into() }).ok();
        return;
    }
    let mut s = app.queue.people.lock().await;
    if let Some(p) = s.find(me.id) {
        // One place per person, so a second tab can never be its own partner.
        p.out("You’re looking in another tab.");
        (p.tab, p.tell) = (tab, tell);
        s.show(me.id);
        return;
    }
    let p = Person { id: me.id, name: me.name.clone(), tab, since: now(), next: false, tell };
    if s.owed.remove(&me.id).is_some() {
        s.front(p);
    } else {
        s.line.push(p);
        s.show(me.id);
    }
    app.queue.wake.notify_one();
}

async fn serve(app: App, me: Player, socket: WebSocket) {
    let (tab, (tell, mut told)) = (Uuid::new_v4(), mpsc::unbounded_channel());
    enter(&app, &me, tab, tell).await;
    let (mut tx, mut rx) = socket.split();
    // Quicker than in a call, so nobody is offered a person whose phone has gone dark.
    let mut beat = tokio::time::interval(Duration::from_secs(5));
    let mut quiet = 0;
    loop {
        tokio::select! {
            line = told.recv() => {
                let Some(line) = line else { break };
                let text = serde_json::to_string(&line).expect("plain data");
                if tx.send(Message::Text(text.into())).await.is_err() || matches!(line, Line::Booth { .. } | Line::Out { .. }) { break }
            }
            _ = beat.tick() => {
                quiet += 1;
                if quiet > 3 || tx.send(Message::Ping(Default::default())).await.is_err() { break }
            }
            m = rx.next() => {
                quiet = 0;
                match m {
                    Some(Ok(Message::Text(t))) => hear(&app, me.id, &t).await,
                    Some(Ok(Message::Close(_)) | Err(_)) | None => break,
                    _ => {}
                }
            }
        }
    }
    let mut s = app.queue.people.lock().await;
    if s.find(me.id).is_some_and(|p| p.tab == tab) {
        s.take(me.id);
        app.queue.wake.notify_one();
    }
}

/// Each matched call's "Talk to them again?", as this person may see it: their own answer, and a yes from both.
pub async fn again(app: &App, me: Uuid, calls: &[Uuid]) -> Result<HashMap<Uuid, Again>> {
    let rows: Vec<(Uuid, Option<bool>, bool, bool)> = sqlx::query_as("SELECT c.id, CASE WHEN c.host = $1 THEN c.host_again ELSE c.guest_again END,
        coalesce(c.host_again AND c.guest_again, false) AND c.host IS NOT NULL AND c.guest IS NOT NULL AND NOT EXISTS (SELECT 1 FROM blocks WHERE (blocker = c.host AND blocked = c.guest) OR (blocker = c.guest AND blocked = c.host)),
        c.host IS NOT NULL AND c.guest IS NOT NULL AND NOT EXISTS (SELECT 1 FROM blocks WHERE blocker = $1 AND blocked IN (c.host, c.guest))
        FROM calls c WHERE c.id = ANY($2) AND c.matched AND $1 IN (c.host, c.guest)").bind(me).bind(calls).fetch_all(&app.db).await?;
    Ok(rows.into_iter().map(|(id, mine, both, ask)| (id, Again { ask, mine, both })).collect())
}

#[derive(serde::Deserialize)]
pub struct Answer {
    yes: bool,
}

pub async fn answer(State(app): State<App>, me: Player, Path(call): Path<Uuid>, Json(b): Json<Answer>) -> Result<Json<Again>> {
    sqlx::query("UPDATE calls SET host_again = CASE WHEN host = $2 THEN $3 ELSE host_again END, guest_again = CASE WHEN guest = $2 THEN $3 ELSE guest_again END WHERE id = $1 AND matched AND started_at IS NOT NULL AND ended_at IS NOT NULL AND $2 IN (host, guest)")
        .bind(call).bind(me.id).bind(b.yes).execute(&app.db).await?;
    again(&app, me.id, &[call]).await?.remove(&call).map(Json).ok_or(Error::NotFound)
}
