//! Tong's rules, with no I/O. The server uses this crate directly and the web app
//! uses the same code compiled to WebAssembly, so practice works offline.

pub mod api;
pub mod content;
pub mod grade;
pub mod moment;
pub mod recap;
pub mod streak;
pub mod text;

#[cfg(all(test, feature = "ts"))]
mod export {
    #[test]
    fn typescript() {
        use ts_rs::{Config, TS};
        let out = concat!(env!("CARGO_MANIFEST_DIR"), "/../../web/src/lib/types");
        let cfg = Config::new().with_out_dir(out).with_large_int("number");
        crate::content::Situation::export_all(&cfg).unwrap();
        crate::content::Mission::export_all(&cfg).unwrap();
        crate::grade::Grade::export_all(&cfg).unwrap();
        crate::moment::Moment::export_all(&cfg).unwrap();
        crate::moment::ReviewEvent::export_all(&cfg).unwrap();
        crate::recap::Recap::export_all(&cfg).unwrap();
        crate::api::SyncRequest::export_all(&cfg).unwrap();
        crate::api::SyncResponse::export_all(&cfg).unwrap();
        crate::api::Invite::export_all(&cfg).unwrap();
        crate::api::Seat::export_all(&cfg).unwrap();
        crate::api::Matching::export_all(&cfg).unwrap();
        crate::api::Line::export_all(&cfg).unwrap();
        crate::api::Live::export_all(&cfg).unwrap();
        crate::api::Help::export_all(&cfg).unwrap();
    }
}
