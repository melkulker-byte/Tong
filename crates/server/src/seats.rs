//! Another talk with the same partner. The seat is a call like any other, except that only they can take it, for a week.

use crate::{App, auth::Player, calls::{self, Call, Create}, error::{Error, Result, too_many}, limits, matching, now};
use axum::{Json, extract::{Path, State}, http::{HeaderMap, StatusCode}};
use sqlx::{PgConnection, PgExecutor};
use tong_core::api::Invite;
use uuid::Uuid;

/// How long a seat waits for someone.
pub const KEPT: i64 = 7 * limits::DAY;
/// Says the same about someone who blocked you and someone who deleted their data.
const NOBODY: Error = Error::Refused(StatusCode::FORBIDDEN, "You can’t save them a seat anymore.");

/// Holds both until the transaction ends. Always in the order of their ids, so two of these never wait for each other.
/// Returns how many of them still exist.
pub async fn hold(tx: &mut PgConnection, a: Uuid, b: Uuid) -> Result<usize> {
    let ids: Vec<Uuid> = sqlx::query_scalar("SELECT id FROM players WHERE id IN ($1, $2) ORDER BY id FOR UPDATE").bind(a).bind(b).fetch_all(tx).await?;
    Ok(ids.len())
}

/// A talk this player had, now over.
async fn talk(db: impl PgExecutor<'_>, me: Uuid, call: Uuid) -> Result<Call> {
    sqlx::query_as("SELECT * FROM calls WHERE id = $1 AND $2 IN (host, guest) AND started_at IS NOT NULL AND ended_at IS NOT NULL")
        .bind(call).bind(me).fetch_optional(db).await?.ok_or(Error::NotFound)
}

/// The seat waiting between these two, whoever saved it. `strangers` is whether people Tong matched may still talk.
async fn open(db: impl PgExecutor<'_>, a: Uuid, b: Uuid, strangers: bool) -> Result<Option<Call>> {
    Ok(sqlx::query_as("SELECT * FROM calls WHERE ((host = $1 AND saved_for = $2) OR (host = $2 AND saved_for = $1)) AND started_at IS NULL AND ended_at IS NULL AND created_at > $3 AND ($4 OR NOT matched) ORDER BY created_at LIMIT 1")
        .bind(a).bind(b).bind(now() - KEPT).bind(strangers).fetch_optional(db).await?)
}

pub async fn save(State(app): State<App>, me: Player, headers: HeaderMap, Path(call): Path<Uuid>, Json(b): Json<Create>) -> Result<Json<Invite>> {
    let strangers = matching::allowed(&app, &headers);
    let c = talk(&app.db, me.id, call).await?;
    if c.matched && !strangers {
        return Err(Error::Refused(StatusCode::FORBIDDEN, "Tong can’t set up this talk right now."));
    }
    // Checked before whether they're still here, so the answer never hints at it.
    if c.matched && !(c.host_again == Some(true) && c.guest_again == Some(true)) {
        return Err(Error::Refused(StatusCode::FORBIDDEN, "You both need to say yes to another talk first."));
    }
    let them = c.other(me.id).ok_or(NOBODY)?;
    let m = calls::chosen(&app, b.mission_id.as_deref(), &[me.id, them]).await?;

    let mut tx = app.db.begin().await?;
    if hold(&mut tx, me.id, them).await? < 2 || calls::blocked(&mut *tx, me.id, Some(them)).await? {
        return Err(NOBODY);
    }
    if let Some(seat) = open(&mut *tx, me.id, them, strangers).await? {
        tx.commit().await?;
        return Ok(Json(calls::describe(&app, seat, Some(me.id)).await?));
    }
    let lately: bool = sqlx::query_scalar("SELECT EXISTS (SELECT 1 FROM calls s WHERE ((s.host = $1 AND s.saved_for = $2) OR (s.host = $2 AND s.saved_for = $1)) AND s.created_at > $3
        AND NOT EXISTS (SELECT 1 FROM calls t WHERE ((t.host = $1 AND t.guest = $2) OR (t.host = $2 AND t.guest = $1)) AND t.started_at >= s.created_at))")
        .bind(me.id).bind(them).bind(now() - limits::DAY).fetch_one(&mut *tx).await?;
    if lately {
        return Err(too_many("You two already had a seat today. Try again tomorrow."));
    }
    calls::room_each(&mut *tx, me.id).await?;
    calls::room_today(&app, &mut *tx).await?;
    // Two people who met as strangers still are: voice only, and only while Tong may match people.
    let seat: Call = sqlx::query_as("INSERT INTO calls (id, code, mission_id, host, saved_for, matched, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *")
        .bind(Uuid::new_v4()).bind(calls::new_code()).bind(&m.id).bind(me.id).bind(them).bind(c.matched).bind(now()).fetch_one(&mut *tx).await?;
    tx.commit().await?;
    Ok(Json(calls::describe(&app, seat, Some(me.id)).await?))
}

/// What a recap shows when it opens: the seat you two already have, if any. Not found means don't offer one.
pub async fn saved(State(app): State<App>, me: Player, headers: HeaderMap, Path(call): Path<Uuid>) -> Result<Json<Option<Invite>>> {
    let strangers = matching::allowed(&app, &headers);
    let c = talk(&app.db, me.id, call).await?;
    let Some(them) = c.other(me.id) else { return Ok(Json(None)) };
    // Only your own block counts here. If they blocked you, this looks like it always did.
    let mine: bool = sqlx::query_scalar("SELECT EXISTS (SELECT 1 FROM blocks WHERE blocker = $1 AND blocked = $2)").bind(me.id).bind(them).fetch_one(&app.db).await?;
    if mine || (c.matched && !strangers) {
        return Err(Error::NotFound);
    }
    Ok(Json(match open(&app.db, me.id, them, strangers).await? {
        Some(seat) => Some(calls::describe(&app, seat, Some(me.id)).await?),
        None => None,
    }))
}

/// For Home, one seat at a time: first where someone is sitting right now, then the one that runs out soonest.
pub async fn waiting(State(app): State<App>, me: Player, headers: HeaderMap) -> Result<Json<Option<Invite>>> {
    let seats: Vec<Call> = sqlx::query_as("SELECT * FROM calls WHERE saved_for = $1 AND started_at IS NULL AND ended_at IS NULL AND created_at > $2 AND ($3 OR NOT matched) ORDER BY created_at")
        .bind(me.id).bind(now() - KEPT).bind(matching::allowed(&app, &headers)).fetch_all(&app.db).await?;
    let here = seats.iter().find(|c| c.host.is_some_and(|h| app.hub.here(c.id, h)));
    Ok(Json(match here.or(seats.first()) {
        Some(c) => Some(calls::describe(&app, c.clone(), Some(me.id)).await?),
        None => None,
    }))
}

/// For two people who should no longer meet, because one just blocked the other.
pub async fn part(app: &App, a: Uuid, b: Uuid) -> Result<()> {
    let seats: Vec<Uuid> = sqlx::query_scalar("SELECT id FROM calls WHERE ((host = $1 AND saved_for = $2) OR (host = $2 AND saved_for = $1)) AND ended_at IS NULL").bind(a).bind(b).fetch_all(&app.db).await?;
    for id in seats {
        calls::finish(app, id, None).await?;
    }
    Ok(())
}
