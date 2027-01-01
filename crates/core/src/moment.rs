//! A Moment is one point where a learner got stuck. Rescues, recaps and missed exercises create
//! them, practice replays them, and saying the phrase unaided in a later call closes them.

use crate::{content::{Exercise, Situation}, text};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

pub const MINUTE: i64 = 60_000;
pub const DAY: i64 = 24 * 60 * MINUTE;
/// How long until a moment returns after each success in a row.
const LADDER: [i64; 6] = [10 * MINUTE, DAY, 3 * DAY, 7 * DAY, 16 * DAY, 35 * DAY];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub enum Source {
    Rescue,
    Recap,
    Missed,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub enum Outcome {
    Knew,
    WithHelp,
    Missed,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct Review {
    pub step: u8,
    pub due_at: i64,
    pub times: u32,
    pub misses: u32,
    pub last_at: Option<i64>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct Moment {
    pub id: Uuid,
    pub source: Source,
    pub situation_id: Option<String>,
    pub call_id: Option<Uuid>,
    /// Who you were talking to.
    pub partner: Option<String>,
    /// What came out at the time, when we heard it.
    pub said: Option<String>,
    #[serde(flatten)]
    pub exercise: Exercise,
    pub created_at: i64,
    pub review: Review,
    /// When the phrase came out unaided in a later call.
    pub closed_at: Option<i64>,
}

/// One answer. The id lets the phone resend after losing signal without counting twice.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct ReviewEvent {
    pub id: Uuid,
    pub moment_id: Uuid,
    pub outcome: Outcome,
    pub at: i64,
}

impl Moment {
    pub fn new(id: Uuid, source: Source, exercise: Exercise, now: i64) -> Self {
        let review = Review { step: 0, due_at: now + LADDER[0], times: 0, misses: 0, last_at: None };
        Moment { id, source, situation_id: None, call_id: None, partner: None, said: None, exercise, created_at: now, review, closed_at: None }
    }

    pub fn missed(id: Uuid, s: &Situation, now: i64) -> Self {
        Moment { situation_id: Some(s.id.clone()), ..Moment::new(id, Source::Missed, s.exercise.clone(), now) }
    }

    pub fn is_due(&self, now: i64) -> bool {
        self.closed_at.is_none() && self.review.due_at <= now
    }

    /// A miss reopens a closed moment: saying it once in a call didn't make it stick.
    pub fn answer(&mut self, outcome: Outcome, now: i64) {
        if outcome == Outcome::Missed {
            self.closed_at = None;
        }
        self.review = review(&self.review, outcome, now);
    }

    /// Did these words include the phrase, or another accepted way of saying it?
    pub fn used_in(&self, said: &[String]) -> bool {
        let long_enough = |p: &Vec<String>| p.len() >= 2;
        std::iter::once(text::words(&self.exercise.better))
            .chain(self.exercise.accept.iter().flat_map(|p| text::expand(p)))
            .filter(long_enough)
            .any(|p| text::find(said, &p).is_some())
    }
}

pub fn review(r: &Review, outcome: Outcome, now: i64) -> Review {
    let early = now < r.due_at && r.step > 0;
    let last = (LADDER.len() - 1) as u8;
    let (step, due_at) = match outcome {
        // Repeating something early is good practice, but it doesn't prove you remember it.
        Outcome::Knew | Outcome::WithHelp if early => (r.step, r.due_at),
        Outcome::Knew => {
            let step = (r.step + 1).min(last);
            (step, now + LADDER[step as usize])
        }
        Outcome::WithHelp => (r.step.min(1), now + DAY),
        Outcome::Missed => (0, now + LADDER[0]),
    };
    Review { step, due_at, times: r.times + 1, misses: r.misses + u32::from(outcome == Outcome::Missed), last_at: Some(now) }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::content::situation;

    fn moment() -> Moment {
        Moment::missed(Uuid::nil(), situation("seat-outside").unwrap(), 0)
    }

    #[test]
    fn missed_phrases_come_back_and_spread_out() {
        let mut m = moment();
        assert!(!m.is_due(0) && m.is_due(10 * MINUTE));
        let mut now = 10 * MINUTE;
        for gap in [DAY, 3 * DAY, 7 * DAY, 16 * DAY, 35 * DAY, 35 * DAY] {
            m.answer(Outcome::Knew, now);
            assert_eq!(m.review.due_at - now, gap);
            now = m.review.due_at;
        }
        m.answer(Outcome::Missed, now);
        assert_eq!((m.review.step, m.review.misses, m.review.due_at), (0, 1, now + 10 * MINUTE));
    }

    #[test]
    fn help_and_early_practice_do_not_climb() {
        let mut m = moment();
        m.answer(Outcome::Knew, 10 * MINUTE);
        let r = m.review.clone();
        m.answer(Outcome::Knew, 11 * MINUTE);
        assert_eq!((m.review.step, m.review.due_at), (r.step, r.due_at));
        m.answer(Outcome::WithHelp, r.due_at);
        assert_eq!((m.review.step, m.review.due_at), (1, r.due_at + DAY));
        m.answer(Outcome::Missed, r.due_at + 1);
        assert_eq!(m.review.step, 0, "a miss always counts, even early");
    }

    #[test]
    fn only_a_miss_reopens_a_closed_moment() {
        let mut m = moment();
        m.closed_at = Some(DAY);
        m.answer(Outcome::Knew, 2 * DAY);
        m.answer(Outcome::WithHelp, 2 * DAY);
        assert_eq!(m.closed_at, Some(DAY));
        m.answer(Outcome::Missed, 2 * DAY);
        assert_eq!(m.closed_at, None);
        assert!(!m.is_due(2 * DAY) && m.is_due(2 * DAY + 10 * MINUTE));
    }

    #[test]
    fn notices_a_phrase_used_later() {
        let m = moment();
        assert!(m.used_in(&text::words("pues, eh, yo prefiero cenar afuera si se puede")));
        assert!(!m.used_in(&text::words("prefiero cenar adentro. ¿Afuera? No")));
        // One-word answers are too easy to hit by chance.
        assert!(!m.used_in(&text::words("estoy afuera")));
    }
}
