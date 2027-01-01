//! Guest sign-in: a name and an 18+ confirmation, remembered by a private cookie.
//! Real accounts and age checks come before strangers can be matched.

use crate::{App, calls, error::{Error, Result, bad, too_many}, limits, matching, now};
use axum::{Json, extract::{ConnectInfo, FromRequestParts, Request, State}, http::{HeaderMap, Method, StatusCode, header, request::Parts}, middleware::Next, response::{IntoResponse, Response}};
use base64::{Engine, engine::general_purpose::URL_SAFE_NO_PAD};
use sha2::{Digest, Sha256};
use tong_core::{moment::Moment, recap::Recap};
use sqlx::types::Json as Db;
use uuid::Uuid;

const COOKIE: &str = "tong";

#[derive(Clone, sqlx::FromRow)]
pub struct Player {
    pub id: Uuid,
    pub name: String,
}

fn hash(token: &str) -> Vec<u8> {
    Sha256::digest(token.as_bytes()).to_vec()
}

pub fn cookie<'a>(headers: &'a HeaderMap, name: &str) -> Option<&'a str> {
    headers.get_all(header::COOKIE).iter().filter_map(|v| v.to_str().ok()).flat_map(|v| v.split(';'))
        .find_map(|c| c.trim().strip_prefix(name)?.strip_prefix('='))
}

impl FromRequestParts<App> for Player {
    type Rejection = Error;
    async fn from_request_parts(parts: &mut Parts, app: &App) -> Result<Self> {
        let token = cookie(&parts.headers, COOKIE).ok_or(Error::SignIn)?;
        sqlx::query_as("SELECT id, name FROM players WHERE token_hash = $1").bind(hash(token)).fetch_optional(&app.db).await?.ok_or(Error::SignIn)
    }
}

/// Browsers attach our cookie to requests from any site, so changes and live connections must come from our own pages.
pub async fn same_origin(req: Request, next: Next) -> Response {
    let h = req.headers();
    let get = |n| h.get(n).and_then(|v: &header::HeaderValue| v.to_str().ok());
    let changes = !matches!(*req.method(), Method::GET | Method::HEAD) || h.contains_key(header::UPGRADE);
    let origin = get(header::ORIGIN).and_then(|o| o.split_once("://")).map(|(_, host)| host);
    if changes && origin.is_some_and(|o| Some(o) != get(header::HOST)) {
        return Error::Refused(StatusCode::FORBIDDEN, "That request came from another site.").into_response();
    }
    next.run(req).await
}

#[derive(serde::Deserialize)]
pub struct SignUp {
    name: String,
    adult: bool,
    tz: i32,
}

pub async fn sign_up(State(app): State<App>, ConnectInfo(peer): ConnectInfo<std::net::SocketAddr>, headers: HeaderMap, Json(b): Json<SignUp>) -> Result<impl IntoResponse> {
    let name = b.name.split_whitespace().collect::<Vec<_>>().join(" ");
    if name.is_empty() || name.chars().count() > 24 || name.chars().any(char::is_control) {
        return Err(bad("Use a name of 1 to 24 characters."));
    }
    if !b.adult {
        return Err(bad("Tong is for people 18 and older."));
    }
    if !app.limits.allow(format!("sign-up {}", limits::visitor(&app, &headers, peer)), app.cfg.sign_ups_per_hour) {
        return Err(too_many("Too many people have joined from your network. Try again in an hour."));
    }
    let token = URL_SAFE_NO_PAD.encode(rand::random::<[u8; 32]>());
    let id = Uuid::new_v4();
    sqlx::query("INSERT INTO players (id, name, token_hash, tz, adult_at, created_at) VALUES ($1, $2, $3, $4, $5, $5)")
        .bind(id).bind(&name).bind(hash(&token)).bind(b.tz.clamp(-840, 840)).bind(now()).execute(&app.db).await?;
    let secure = if app.cfg.https { "; Secure" } else { "" };
    let set = format!("{COOKIE}={token}; Path=/; Max-Age=34560000; HttpOnly; SameSite=Lax{secure}");
    Ok(([(header::SET_COOKIE, set)], Json(serde_json::json!({ "id": id, "name": name }))))
}

/// Removes the player, and their words from the other person's recaps.
pub async fn delete_me(State(app): State<App>, me: Player) -> Result<impl IntoResponse> {
    let mut tx = app.db.begin().await?;
    let talks: Vec<Uuid> = sqlx::query_scalar("SELECT id FROM calls WHERE host = $1 OR guest = $1").bind(me.id).fetch_all(&mut *tx).await?;
    let recaps: Vec<(Uuid, Uuid, Db<Recap>)> = sqlx::query_as("SELECT call_id, player_id, body FROM recaps WHERE call_id = ANY($1) AND player_id <> $2 FOR UPDATE")
        .bind(&talks).bind(me.id).fetch_all(&mut *tx).await?;
    for (call, player, Db(mut r)) in recaps {
        r.partner = "Someone".into();
        r.turns.retain(|t| t.mine);
        r.fixes.iter_mut().for_each(|f| f.exercise.cue.clear());
        sqlx::query("UPDATE recaps SET body = $3 WHERE call_id = $1 AND player_id = $2").bind(call).bind(player).bind(Db(r)).execute(&mut *tx).await?;
    }
    let moments: Vec<(Uuid, Db<Moment>)> = sqlx::query_as("SELECT id, body FROM moments WHERE call_id = ANY($1) AND player_id <> $2 FOR UPDATE")
        .bind(&talks).bind(me.id).fetch_all(&mut *tx).await?;
    for (id, Db(mut m)) in moments {
        m.partner = None;
        m.exercise.cue.clear();
        m.exercise.cue_en.clear();
        sqlx::query("UPDATE moments SET body = $2 WHERE id = $1").bind(id).bind(Db(m)).execute(&mut *tx).await?;
    }
    // Nobody can save a new seat once this is held. A seat without the person it was for would be open to anyone.
    sqlx::query("SELECT 1 FROM players WHERE id = $1 FOR UPDATE").bind(me.id).execute(&mut *tx).await?;
    let seats: Vec<Uuid> = sqlx::query_scalar("UPDATE calls SET ended_at = $2 WHERE saved_for IS NOT NULL AND $1 IN (host, saved_for) AND started_at IS NULL AND ended_at IS NULL RETURNING id").bind(me.id).bind(now()).fetch_all(&mut *tx).await?;
    sqlx::query("DELETE FROM players WHERE id = $1").bind(me.id).execute(&mut *tx).await?;
    tx.commit().await?;
    matching::leave(&app, me.id).await;
    for seat in seats {
        tokio::spawn(calls::close_room(app.clone(), seat));
        app.hub.changed(seat);
    }
    for call in talks {
        tokio::fs::remove_file(calls::audio_path(&app, call, me.id)).await.ok();
    }
    Ok(([(header::SET_COOKIE, format!("{COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax"))], StatusCode::NO_CONTENT))
}
