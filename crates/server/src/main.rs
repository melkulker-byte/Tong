mod ai;
mod auth;
mod calls;
mod error;
mod jobs;
mod learn;
mod live;

use axum::{Router, extract::DefaultBodyLimit, http::{HeaderValue, header}, middleware, response::Response, routing::{delete, get, post}};
use sqlx::{PgPool, postgres::PgPoolOptions};
use std::{path::PathBuf, sync::Arc, time::{SystemTime, UNIX_EPOCH}};
use tower_http::services::{ServeDir, ServeFile};

pub fn now() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).expect("clock after 1970").as_millis() as i64
}

pub struct Config {
    pub livekit_url: String,
    pub livekit_key: String,
    pub livekit_secret: String,
    pub audio_dir: PathBuf,
    /// Set when served over HTTPS, so the sign-in cookie never travels in the clear.
    pub https: bool,
}

pub struct Inner {
    pub db: PgPool,
    pub cfg: Config,
    pub ai: ai::Ai,
    pub hub: live::Hub,
    pub wake: tokio::sync::Notify,
}
pub type App = Arc<Inner>;

async fn headers(mut r: Response) -> Response {
    let h = r.headers_mut();
    // Invite codes are in the address, so never pass it on to other sites.
    h.insert(header::REFERRER_POLICY, HeaderValue::from_static("no-referrer"));
    h.insert(header::X_CONTENT_TYPE_OPTIONS, HeaderValue::from_static("nosniff"));
    h.insert(header::X_FRAME_OPTIONS, HeaderValue::from_static("DENY"));
    // Always check for a newer version. Unchanged files still come from the browser's own copy.
    h.entry(header::CACHE_CONTROL).or_insert(HeaderValue::from_static("no-cache"));
    r
}

fn var(name: &str, default: &str) -> String {
    std::env::var(name).ok().filter(|v| !v.is_empty()).unwrap_or_else(|| default.into())
}

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    dotenvy::dotenv().ok();
    tracing_subscriber::fmt().with_max_level(tracing::Level::INFO).init();

    let db = PgPoolOptions::new().max_connections(10).connect(&var("DATABASE_URL", "postgres://tong:tong-local@127.0.0.1:5433/tong")).await?;
    sqlx::migrate!().run(&db).await?;
    let cfg = Config {
        livekit_url: var("LIVEKIT_URL", "ws://127.0.0.1:7880"),
        livekit_key: var("LIVEKIT_API_KEY", "devkey"),
        livekit_secret: var("LIVEKIT_API_SECRET", "secret"),
        audio_dir: var("AUDIO_DIR", "data/audio").into(),
        https: var("PUBLIC_URL", "").starts_with("https://"),
    };
    let ai = ai::Ai::new(&var("SPEECH_URL", ""), &var("SPEECH_KEY", ""), &var("TUTOR_URL", ""), &var("TUTOR_KEY", ""), &var("TUTOR_MODEL", "Qwen/Qwen3.6-35B-A3B"))?;
    tracing::info!(speech = ai.speech.is_some(), tutor = ai.tutor.is_some(), "models connected");
    let web = PathBuf::from(var("WEB_DIR", "web/build"));
    let app: App = Arc::new(Inner { db, cfg, ai, hub: Default::default(), wake: Default::default() });

    tokio::spawn(jobs::work(app.clone()));
    tokio::spawn(jobs::sweep(app.clone()));

    let api = Router::new()
        .route("/players", post(auth::sign_up))
        .route("/me", delete(auth::delete_me))
        .route("/sync", post(learn::sync))
        .route("/recaps", get(learn::recaps))
        .route("/recaps/{call}", get(learn::recap))
        .route("/calls", post(calls::create))
        .route("/calls/{code}", get(calls::invite))
        .route("/calls/{code}/join", post(calls::join))
        .route("/calls/{code}/live", get(live::connect))
        .route("/calls/{code}/audio", post(calls::audio).layer(DefaultBodyLimit::max(1 << 20)))
        .route("/calls/{code}/help", post(calls::help))
        .route("/calls/{code}/end", post(calls::end))
        .route("/calls/{code}/report", post(calls::report))
        .route("/health", get(|| async { "ok" }))
        .fallback(|| async { error::Error::NotFound })
        .layer(middleware::from_fn(auth::same_origin))
        .with_state(app.clone());
    let site = ServeDir::new(&web).precompressed_gzip().fallback(ServeFile::new(web.join("200.html")));
    let router = Router::new().nest("/api", api).fallback_service(site).layer(middleware::map_response(headers));

    let addr = var("LISTEN", "127.0.0.1:8080");
    let listener = tokio::net::TcpListener::bind(&addr).await?;
    tracing::info!("Tong is on http://{addr}");
    axum::serve(listener, router).with_graceful_shutdown(async { tokio::signal::ctrl_c().await.ok(); }).await?;
    Ok(())
}
