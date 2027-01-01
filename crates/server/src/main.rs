mod ai;
mod auth;
mod calls;
mod error;
mod jobs;
mod learn;
mod limits;
mod live;
mod matching;
mod seats;

use anyhow::{Context, ensure};
use axum::{Router, extract::DefaultBodyLimit, http::{HeaderValue, header}, middleware, response::Response, routing::{delete, get, post, put}};
use sqlx::{PgPool, postgres::PgPoolOptions};
use std::{net::SocketAddr, path::PathBuf, sync::Arc, time::{SystemTime, UNIX_EPOCH}};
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
    /// Where the host puts a visitor's real address.
    pub ip_header: Option<String>,
    pub sign_ups_per_hour: usize,
    /// Across everyone, so a busy day can't become a big bill.
    pub calls_per_day: i64,
    pub longest_call: i64,
    pub matching: matching::Switch,
    /// How long two matched people have to sit down.
    pub sit_ms: i64,
}

pub struct Inner {
    pub db: PgPool,
    pub cfg: Config,
    pub ai: ai::Ai,
    pub hub: live::Hub,
    pub queue: matching::Queue,
    pub limits: limits::Limits,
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

/// A model's address and key. One OpenRouter key covers both models, unless they're set to run somewhere else.
fn model(name: &str) -> (String, String) {
    let router = var("OPENROUTER_API_KEY", "");
    match var(&format!("{name}_URL"), "") {
        url if !url.is_empty() => (url, var(&format!("{name}_KEY"), "")),
        _ if !router.is_empty() => ("https://openrouter.ai/api/v1".into(), router),
        _ => Default::default(),
    }
}

fn number<T: std::str::FromStr>(name: &str, default: &str) -> anyhow::Result<T> {
    var(name, default).parse().ok().with_context(|| format!("{name} should be a number"))
}

/// Hosts ask a program to stop with SIGTERM. On a PC it's Ctrl+C.
async fn stopped() {
    #[cfg(unix)]
    {
        let mut term = tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate()).expect("signals");
        tokio::select! { _ = term.recv() => {}, _ = tokio::signal::ctrl_c() => {} }
    }
    #[cfg(not(unix))]
    tokio::signal::ctrl_c().await.ok();
    tracing::info!("stopping");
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
        // Render fills in its own variable, so there's nothing to set there.
        https: var("PUBLIC_URL", &var("RENDER_EXTERNAL_URL", "")).starts_with("https://"),
        ip_header: Some(var("CLIENT_IP_HEADER", "").to_lowercase()).filter(|h| !h.is_empty()),
        sign_ups_per_hour: number("SIGN_UPS_PER_HOUR", "20")?,
        calls_per_day: number("CALLS_PER_DAY", "200")?,
        longest_call: (number::<f64>("CALL_MINUTES", "30")? * 60_000.0) as i64,
        matching: matching::Switch::read(&var("MATCHING", "off"), var("MATCHING_CODE", ""))?,
        sit_ms: (number::<f64>("SIT_SECONDS", "10")? * 1000.0) as i64,
    };
    // Everyone knows the practice secret, so online it would let anyone into any call.
    ensure!(!cfg.https || cfg.livekit_secret != "secret", "Set LIVEKIT_URL, LIVEKIT_API_KEY and LIVEKIT_API_SECRET before putting Tong online.");
    let ((speech, speech_key), (tutor, tutor_key)) = (model("SPEECH"), model("TUTOR"));
    let ai = ai::Ai::new(&speech, &speech_key, &tutor, &tutor_key, &var("TUTOR_MODEL", "qwen/qwen3.6-35b-a3b"))?;
    tracing::info!(speech = ai.speech.is_some(), tutor = ai.tutor.is_some(), "models connected");
    let web = PathBuf::from(var("WEB_DIR", "web/build"));
    let app: App = Arc::new(Inner { db, cfg, ai, hub: Default::default(), queue: Default::default(), limits: Default::default(), wake: Default::default() });

    tokio::spawn(jobs::work(app.clone()));
    tokio::spawn(jobs::sweep(app.clone()));
    tokio::spawn(matching::work(app.clone()));

    let api = Router::new()
        .route("/players", post(auth::sign_up))
        .route("/me", delete(auth::delete_me))
        .route("/sync", post(learn::sync))
        .route("/recaps", get(learn::recaps))
        .route("/recaps/{call}", get(learn::recap))
        .route("/recaps/{call}/again", get(seats::saved).post(seats::save).put(matching::answer))
        .route("/seat", get(seats::waiting))
        .route("/matching", get(matching::open))
        .route("/matching/tester", post(matching::tester))
        .route("/matching/line", get(matching::connect))
        .route("/calls", post(calls::create))
        .route("/calls/{code}", get(calls::invite))
        .route("/calls/{code}/mission", put(calls::change))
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

    // Hosts say which port to use, and need it open to their proxy.
    let addr = var("LISTEN", &std::env::var("PORT").map_or("127.0.0.1:8080".into(), |p| format!("0.0.0.0:{p}")));
    let listener = tokio::net::TcpListener::bind(&addr).await?;
    tracing::info!("Tong is on http://{addr}");
    axum::serve(listener, router.into_make_service_with_connect_info::<SocketAddr>()).with_graceful_shutdown(stopped()).await?;
    Ok(())
}
