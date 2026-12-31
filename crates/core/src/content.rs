//! Hand-written situations and missions, bundled so practice needs no signal.

use serde::{Deserialize, Serialize};
use std::sync::LazyLock;

/// A word that shows a common mix-up, and what to say about it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct Trap {
    pub word: String,
    pub say: String,
}

/// The part every exercise and help card shares: where you are, what you want to say and one good way to say it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct Exercise {
    pub scene: String,
    #[serde(default)]
    pub cue: String,
    #[serde(default)]
    pub cue_en: String,
    pub goal: String,
    pub better: String,
    pub better_en: String,
    pub why: String,
    /// A hint, then a starter. The full line is `better`.
    pub hints: Vec<String>,
    #[serde(default)]
    pub accept: Vec<String>,
    #[serde(default)]
    pub traps: Vec<Trap>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct Situation {
    pub id: String,
    pub level: u8,
    #[serde(flatten)]
    pub exercise: Exercise,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct Goal {
    pub id: String,
    pub label: String,
    pub help: Exercise,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct Mission {
    pub id: String,
    pub title: String,
    pub brief: String,
    pub opener: String,
    pub opener_en: String,
    pub goals: Vec<Goal>,
    /// Help for when every goal is done, or the moment fits none of them.
    pub spare: Exercise,
}

static SITUATIONS: LazyLock<Vec<Situation>> =
    LazyLock::new(|| serde_json::from_str(include_str!("../content/situations.json")).expect("situations.json"));
static MISSIONS: LazyLock<Vec<Mission>> =
    LazyLock::new(|| serde_json::from_str(include_str!("../content/missions.json")).expect("missions.json"));

pub fn situations() -> &'static [Situation] {
    &SITUATIONS
}
pub fn missions() -> &'static [Mission] {
    &MISSIONS
}
pub fn situation(id: &str) -> Option<&'static Situation> {
    SITUATIONS.iter().find(|s| s.id == id)
}
pub fn mission(id: &str) -> Option<&'static Mission> {
    MISSIONS.iter().find(|m| m.id == id)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{grade::{grade, Verdict}, text};
    use std::collections::HashSet;

    #[test]
    fn content_is_consistent() {
        let ids: HashSet<_> = situations().iter().map(|s| &s.id).collect();
        assert_eq!(ids.len(), situations().len(), "duplicate situation id");
        let all = situations().iter().map(|s| &s.exercise)
            .chain(missions().iter().flat_map(|m| m.goals.iter().map(|g| &g.help).chain([&m.spare])));
        for x in all {
            assert_eq!(x.hints.len(), 2, "{} needs a hint and a starter", x.goal);
            assert_eq!(grade(x, &x.better).verdict, Verdict::Right, "{} rejects its own answer", x.better);
            for p in &x.accept {
                let n = text::expand(p).len();
                assert!((1..4000).contains(&n), "{p} expands to {n}");
                // A pattern that allows one bare filler word would pass almost anything.
                for phrase in text::expand(p) {
                    assert!(!matches!(phrase.join(" ").as_str(), "mejor" | "antes" | "prefiero" | "yo prefiero"), "{p} is too loose");
                }
                // An accepted line wins even if it contains a trap word, as in "me voy a quedar en casa".
                for phrase in text::expand(p) {
                    assert_eq!(grade(x, &phrase.join(" ")).verdict, Verdict::Right, "{}", phrase.join(" "));
                }
            }
        }
    }
}
