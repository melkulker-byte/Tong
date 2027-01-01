//! Hand-written situations and missions, bundled so practice needs no signal.

use serde::{Deserialize, Serialize};
use std::{collections::HashMap, sync::LazyLock};
use uuid::Uuid;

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
    /// Surprises that upset the plan once every goal is done. Each call gets one.
    pub twists: Vec<Goal>,
    /// Help for when every goal is done, or the moment fits none of them.
    pub spare: Exercise,
}

impl Mission {
    /// Picked by the call's id, so both people always get the same one and nothing needs saving.
    pub fn twist(&self, call_id: Uuid) -> &Goal {
        &self.twists[(call_id.as_u128() % self.twists.len() as u128) as usize]
    }
}

static SITUATIONS: LazyLock<Vec<Situation>> =
    LazyLock::new(|| serde_json::from_str(include_str!("../content/situations.json")).expect("situations.json"));
static MISSIONS: LazyLock<Vec<Mission>> =
    LazyLock::new(|| serde_json::from_str(include_str!("../content/missions.json")).expect("missions.json"));
/// Each mission's goals as situations, for warming up before a call. Twists stay out: they're a surprise.
static GOALS: LazyLock<Vec<Situation>> = LazyLock::new(|| {
    MISSIONS.iter().flat_map(|m| m.goals.iter().map(|g| Situation { id: format!("{}/{}", m.id, g.id), level: 1, exercise: g.help.clone() })).collect()
});

pub fn situations() -> &'static [Situation] {
    &SITUATIONS
}
pub fn missions() -> &'static [Mission] {
    &MISSIONS
}
/// Also finds a mission's goal, as `friday-dinner/day`.
pub fn situation(id: &str) -> Option<&'static Situation> {
    SITUATIONS.iter().chain(GOALS.iter()).find(|s| s.id == id)
}
pub fn mission(id: &str) -> Option<&'static Mission> {
    MISSIONS.iter().find(|m| m.id == id)
}
/// The conversation to offer next: a new one if there is one, or else the one from longest ago.
/// `done` has each mission's id and when it last happened.
pub fn next_mission(done: &HashMap<String, i64>) -> &'static Mission {
    MISSIONS.iter().min_by_key(|m| done.get(&m.id)).expect("missions.json isn't empty")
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
            .chain(missions().iter().flat_map(|m| m.goals.iter().chain(&m.twists).map(|g| &g.help).chain([&m.spare])));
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

    #[test]
    fn goals_are_found_but_not_dealt() {
        assert_eq!(situations().len(), 12);
        assert!(situations().iter().all(|s| !s.id.contains('/')));
        for m in missions() {
            assert_eq!(m.goals.len(), 3, "{}", m.id);
            for g in &m.goals {
                let id = format!("{}/{}", m.id, g.id);
                let s = situation(&id).unwrap();
                assert_eq!((&s.id, &s.exercise), (&id, &g.help));
            }
            for t in &m.twists {
                assert!(situation(&format!("{}/{}", m.id, t.id)).is_none(), "{} is a surprise", t.id);
            }
        }
        assert_eq!(situation("seat-outside").unwrap().id, "seat-outside");
        for id in ["", "/", "day", "friday-dinner", "friday-dinner/", "friday-dinner/nope", "nope/day", "friday-dinner/day/"] {
            assert!(situation(id).is_none(), "{id}");
        }
    }

    #[test]
    fn the_next_mission_is_the_one_from_longest_ago() {
        let next = |done: &[(&str, i64)]| next_mission(&done.iter().map(|(id, at)| (id.to_string(), *at)).collect()).id.as_str();
        assert_eq!(next(&[]), "friday-dinner");
        assert_eq!(next(&[("friday-dinner", 5)]), "weekend-trip");
        assert_eq!(next(&[("weekend-trip", 1), ("friday-dinner", 5)]), "movie-night");
        assert_eq!(next(&[("weekend-trip", 3), ("friday-dinner", 5), ("movie-night", 2), ("retired", 1)]), "movie-night");
    }

    #[test]
    fn every_mission_has_two_twists() {
        for m in missions() {
            assert_eq!(m.twists.len(), 2, "{}", m.id);
            let ids: HashSet<_> = m.goals.iter().chain(&m.twists).map(|g| &g.id).collect();
            assert_eq!(ids.len(), m.goals.len() + 2, "{} uses an id twice", m.id);
            for t in &m.twists {
                let x = &t.help;
                assert!([&t.label, &x.scene, &x.cue, &x.cue_en, &x.better_en, &x.why].iter().all(|s| !s.is_empty()), "{} has a gap", t.id);
                assert!(!x.accept.is_empty(), "{} accepts only one answer", t.id);
                // Spain says sitio where most of Latin America says lugar.
                for said in x.accept.iter().flat_map(|p| text::expand(p)).chain([text::words(&x.better)]) {
                    let spain = said.join(" ").replace("lugar", "sitio");
                    assert_eq!(grade(x, &spain).verdict, Verdict::Right, "{spain}");
                }
            }
        }
    }

    #[test]
    fn a_call_keeps_its_twist() {
        for m in missions() {
            let pick = |n| &m.twist(Uuid::from_u128(n)).id;
            assert_eq!([pick(6), pick(7), pick(6)], [&m.twists[0].id, &m.twists[1].id, &m.twists[0].id]);
        }
    }

    #[test]
    fn twists_accept_natural_spanish() {
        let right = |mission: &str, twist: usize, answers: &[&str]| for a in answers {
            assert_eq!(grade(&super::mission(mission).unwrap().twists[twist].help, a).verdict, Verdict::Right, "{a}");
        };
        right("friday-dinner", 0, &["¿Y si lo dejamos para otro día?", "Mejor vayamos otro día."]);
        right("friday-dinner", 1, &["Busquemos un sitio vegetariano.", "¿Por qué no buscamos un restaurante con platos vegetarianos?"]);
        right("weekend-trip", 0, &["Mejor vayamos a un museo.", "¿Y si vamos al museo?"]);
        right("weekend-trip", 1, &["Busquemos un sitio más barato.", "Necesitamos algo más económico."]);
        right("movie-night", 0, &["¿Y si vamos a otro sitio?", "Vayamos a otro lugar.", "¿Por qué no la vemos en otro lado?"]);
        right("movie-night", 1, &["Veamos algo más corto.", "Mejor vemos una película más corta."]);
    }
}
