use crate::{App, auth::Player, error::{Error, Result}, matching, now};
use axum::{Json, extract::{Path, State}};
use sqlx::{PgConnection, types::Json as Db};
use std::collections::HashMap;
use tong_core::{api::{Me, SyncRequest, SyncResponse}, content, moment::{Moment, Outcome}, recap::Recap, streak, text};
use uuid::Uuid;

/// Counts an event once, however often it's sent.
async fn first_time(tx: &mut PgConnection, player: Uuid, id: Uuid) -> sqlx::Result<bool> {
    Ok(sqlx::query("INSERT INTO seen_events (player_id, id) VALUES ($1, $2) ON CONFLICT DO NOTHING").bind(player).bind(id).execute(tx).await?.rows_affected() == 1)
}

pub async fn mark_active(tx: &mut PgConnection, player: Uuid, day: i64, spoken_ms: i64) -> sqlx::Result<()> {
    sqlx::query("INSERT INTO activity (player_id, day, spoken_ms) VALUES ($1, $2, $3) ON CONFLICT (player_id, day) DO UPDATE SET spoken_ms = activity.spoken_ms + excluded.spoken_ms")
        .bind(player).bind(day).bind(spoken_ms).execute(tx).await?;
    Ok(())
}

pub async fn insert(tx: &mut PgConnection, player: Uuid, m: &Moment) -> sqlx::Result<bool> {
    Ok(sqlx::query("INSERT INTO moments (id, player_id, situation_id, call_id, created_at, body) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING")
        .bind(m.id).bind(player).bind(&m.situation_id).bind(m.call_id).bind(m.created_at).bind(Db(m)).execute(tx).await?.rows_affected() == 1)
}

pub async fn save(tx: &mut PgConnection, m: &Moment) -> sqlx::Result<()> {
    sqlx::query("UPDATE moments SET body = $2 WHERE id = $1").bind(m.id).bind(Db(m)).execute(tx).await?;
    Ok(())
}

pub async fn all(tx: &mut PgConnection, player: Uuid) -> sqlx::Result<Vec<Moment>> {
    let rows: Vec<Db<Moment>> = sqlx::query_scalar("SELECT body FROM moments WHERE player_id = $1 ORDER BY created_at DESC").bind(player).fetch_all(tx).await?;
    Ok(rows.into_iter().map(|b| b.0).collect())
}

/// Takes in whatever a device did, online or not, and returns the truth.
pub async fn sync(State(app): State<App>, me: Player, Json(mut b): Json<SyncRequest>) -> Result<Json<SyncResponse>> {
    let (now, tz) = (now(), b.tz.clamp(-840, 840));
    let mut tx = app.db.begin().await?;
    // One device at a time per player.
    sqlx::query("UPDATE players SET tz = $2 WHERE id = $1").bind(me.id).bind(tz).execute(&mut *tx).await?;
    let mut moments: HashMap<Uuid, Moment> = all(&mut tx, me.id).await?.into_iter().map(|m| (m.id, m)).collect();
    let mut same: HashMap<Uuid, Uuid> = HashMap::new();
    let mut days = vec![];

    for x in b.missed.iter().take(500) {
        let Some(s) = content::situation(&x.situation_id) else { continue };
        // The same phrase saved from a call or another exercise is the same moment.
        let better = text::words(&s.exercise.better);
        let known = moments.values().find(|m| m.situation_id.as_deref() == Some(&x.situation_id))
            .or_else(|| moments.values().filter(|m| text::words(&m.exercise.better) == better).max_by_key(|m| m.created_at))
            .map(|m| m.id);
        if let Some(id) = known {
            same.insert(x.id, id);
        }
        if !first_time(&mut tx, me.id, x.id).await? {
            continue;
        }
        let at = x.at.min(now);
        days.push(streak::local_day(at, tz));
        if let Some(m) = known.and_then(|id| moments.get_mut(&id)) {
            m.answer(Outcome::Missed, at);
            save(&mut tx, m).await?;
        } else {
            let m = Moment::missed(x.id, s, at);
            if insert(&mut tx, me.id, &m).await? {
                moments.insert(m.id, m);
            }
        }
    }

    b.reviews.sort_by_key(|r| r.at);
    for r in b.reviews.iter().take(2000) {
        if !first_time(&mut tx, me.id, r.id).await? {
            continue;
        }
        let at = r.at.min(now);
        days.push(streak::local_day(at, tz));
        let id = same.get(&r.moment_id).unwrap_or(&r.moment_id);
        if let Some(m) = moments.get_mut(id) {
            m.answer(r.outcome, at);
            save(&mut tx, m).await?;
        }
    }
    days.sort_unstable();
    days.dedup();
    for day in days {
        mark_active(&mut tx, me.id, day, 0).await?;
    }

    let days: Vec<(i64, i64)> = sqlx::query_as("SELECT day, spoken_ms FROM activity WHERE player_id = $1 ORDER BY day DESC LIMIT 1000").bind(me.id).fetch_all(&mut *tx).await?;
    tx.commit().await?;
    let today = streak::local_day(now, tz);
    // Day 0 was a Thursday.
    let monday = today - (today + 3).rem_euclid(7);
    let this_week = |d: &&(i64, i64)| (monday..monday + 7).contains(&d.0);
    let me = Me {
        id: me.id,
        name: me.name,
        streak: streak::streak(&days.iter().map(|d| d.0).collect::<Vec<_>>(), today),
        week: (monday..monday + 7).map(|d| days.iter().any(|x| x.0 == d)).collect(),
        spoken_ms: days.iter().filter(this_week).map(|d| d.1).sum(),
    };
    let mut moments: Vec<Moment> = moments.into_values().collect();
    moments.sort_by_key(|m| -m.created_at);
    Ok(Json(SyncResponse { me, moments }))
}

pub async fn recaps(State(app): State<App>, me: Player) -> Result<Json<Vec<Recap>>> {
    let rows: Vec<Db<Recap>> = sqlx::query_scalar("SELECT body FROM recaps WHERE player_id = $1 ORDER BY created_at DESC LIMIT 20").bind(me.id).fetch_all(&app.db).await?;
    let mut again = matching::again(&app, me.id, &rows.iter().map(|r| r.call_id).collect::<Vec<_>>()).await?;
    Ok(Json(rows.into_iter().map(|Db(r)| Recap { again: again.remove(&r.call_id), ..r }).collect()))
}

pub async fn recap(State(app): State<App>, me: Player, Path(call): Path<Uuid>) -> Result<Json<Recap>> {
    let row: Option<Db<Recap>> = sqlx::query_scalar("SELECT body FROM recaps WHERE player_id = $1 AND call_id = $2").bind(me.id).bind(call).fetch_optional(&app.db).await?;
    let again = matching::again(&app, me.id, &[call]).await?.remove(&call);
    Ok(Json(Recap { again, ..row.ok_or(Error::NotFound)?.0 }))
}
