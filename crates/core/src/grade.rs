//! Checking a typed reply. Free text can be right in ways we never listed, so an unknown answer
//! is `Different`, never "wrong", and the learner decides after seeing our version.

use crate::{content::Exercise, text};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub enum Verdict {
    Right,
    /// Right, with a typo or a missing accent worth pointing out.
    Close,
    /// A mix-up we recognise.
    Trap,
    /// Not on our list. It may still be fine.
    Different,
    Empty,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct Grade {
    pub verdict: Verdict,
    pub say: String,
}

fn out(verdict: Verdict, say: impl Into<String>) -> Grade {
    Grade { verdict, say: say.into() }
}

/// Same words, allowing one slip in each longer word.
fn nearly(a: &[String], b: &[String]) -> bool {
    a.len() == b.len()
        && a.iter().zip(b).all(|(x, y)| x == y || (x.chars().count().min(y.chars().count()) >= 5 && text::distance(x, y) == 1))
}

pub fn grade(x: &Exercise, answer: &str) -> Grade {
    let said = text::words(answer);
    if said.is_empty() {
        return out(Verdict::Empty, "Type a reply first, or ask for a hint.");
    }
    let better = text::words(&x.better);
    if said == better {
        let (a, b) = (text::accented_words(answer), text::accented_words(&x.better));
        // Many people type without accents, so mention it only when they used some.
        let tried = a.iter().any(|w| w.chars().any(|c| "áéíóú".contains(c)));
        return if tried && a != b {
            out(Verdict::Close, format!("That works. Check the accents: {}", x.better))
        } else {
            out(Verdict::Right, "That works.")
        };
    }
    let accepted: Vec<_> = x.accept.iter().flat_map(|p| text::expand(p)).collect();
    if accepted.contains(&said) {
        return out(Verdict::Right, "That works.");
    }
    if let Some(t) = x.traps.iter().find(|t| said.contains(&text::words(&t.word).concat())) {
        return out(Verdict::Trap, &t.say);
    }
    if let Some(near) = std::iter::once(&better).chain(&accepted).find(|p| nearly(&said, p)) {
        let (typed, meant) = said.iter().zip(near).find(|(a, b)| a != b).expect("differs somewhere");
        return out(Verdict::Close, format!("That works. Small typo: {typed} should be {meant}."));
    }
    out(Verdict::Different, "That’s not on our list, but it may still be right. Compare it with this one.")
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::content::situation;

    fn check(id: &str, answer: &str) -> Verdict {
        grade(&situation(id).unwrap().exercise, answer).verdict
    }

    #[test]
    fn accepts_natural_variants() {
        for a in ["prefiero sentarme afuera", "Yo prefiero cenar fuera.", "PREFIERO  AFUERA!", "me gustaría comer afuera"] {
            assert_eq!(check("seat-outside", a), Verdict::Right, "{a}");
        }
        assert_eq!(check("agree", "Sí, estoy totalmente de acuerdo contigo"), Verdict::Right);
    }

    #[test]
    fn names_known_mixups() {
        assert_eq!(check("seat-outside", "prefiero sentarme adentro"), Verdict::Trap);
        assert_eq!(check("agree", "soy de acuerdo"), Verdict::Trap);
        assert_eq!(check("unless", "no puedo a menos que hay un tren más tarde"), Verdict::Trap);
    }

    #[test]
    fn typos_and_unknowns_are_not_failures() {
        assert_eq!(check("seat-outside", "prefero sentarme afuera"), Verdict::Close);
        assert_eq!(check("no-dish", "¿Qué me recomíenda?"), Verdict::Close);
        assert_eq!(check("seat-outside", "la terraza suena bien"), Verdict::Different);
        assert_eq!(check("seat-outside", "mejor"), Verdict::Different);
        assert_eq!(check("seat-outside", " ¿? "), Verdict::Empty);
    }
}
