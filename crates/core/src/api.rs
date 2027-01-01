//! What the server and the web app say to each other.

use crate::{content::Exercise, moment::{Moment, ReviewEvent}};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

macro_rules! wire {
    ($($(#[$m:meta])* pub struct $n:ident { $($(#[$fm:meta])* pub $f:ident: $t:ty),* $(,)? })*) => {$(
        $(#[$m])*
        #[derive(Debug, Clone, Serialize, Deserialize)]
        #[cfg_attr(feature = "ts", derive(ts_rs::TS))]
        pub struct $n { $($(#[$fm])* pub $f: $t),* }
    )*};
}

wire! {
    pub struct Me {
        pub id: Uuid,
        pub name: String,
        pub streak: u32,
        /// Monday to Sunday: did you practice or talk?
        pub week: Vec<bool>,
        pub spoken_ms: i64,
    }
    pub struct MissedSituation { pub id: Uuid, pub situation_id: String, pub at: i64 }
    pub struct SyncRequest {
        /// Minutes ahead of UTC, so days follow the learner's clock.
        pub tz: i32,
        pub missed: Vec<MissedSituation>,
        pub reviews: Vec<ReviewEvent>,
    }
    pub struct SyncResponse { pub me: Me, pub moments: Vec<Moment> }
    pub struct Invite {
        pub code: String,
        pub mission_id: String,
        pub host: String,
        pub mine: bool,
        pub open: bool,
        /// Who took the other seat. Only the host is told.
        pub guest: Option<String>,
        /// Is the other person sitting in the booth right now?
        pub here: bool,
    }
    pub struct Seat { pub call_id: Uuid, pub mission_id: String, pub url: String, pub token: String }
    pub struct Person { pub id: Uuid, pub name: String, pub here: bool, pub record: bool }
    /// Everything about a call that both people should see the same way.
    pub struct Live {
        pub mission_id: String,
        pub people: Vec<Person>,
        pub goals: Vec<String>,
        /// The id of the surprise, once every goal is ticked.
        pub twist: Option<String>,
        /// Kept out of `goals`, where a tab from before twists would count "4 of 3".
        pub twist_done: bool,
        pub started_at: Option<i64>,
        /// Calls have a time limit, because every minute costs money.
        pub ends_at: Option<i64>,
        pub ended: bool,
        pub recording: bool,
        pub now: i64,
    }
    pub struct Help {
        pub exercise: Exercise,
        /// Written for this conversation, rather than for the mission in general.
        pub live: bool,
    }
}
