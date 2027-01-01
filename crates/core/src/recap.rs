//! Turning two transcripts into a conversation, and checking the tutor's suggestions before
//! anyone sees them. A model may invent mistakes, so a fix must quote words that were really said.

use crate::{content::Exercise, text};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

pub const MAX_FIXES: usize = 3;
/// A silence this long before replying counts as getting stuck.
pub const FREEZE_MS: i64 = 5_000;
const TURN_GAP_MS: i64 = 1_500;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct Word {
    pub text: String,
    pub start: i64,
    pub end: i64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct Turn {
    pub mine: bool,
    pub start: i64,
    pub end: i64,
    pub text: String,
}

/// What the tutor is asked to return for each suggestion.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct TutorFix {
    /// The learner's exact words.
    pub quote: String,
    pub better: String,
    pub better_en: String,
    pub why: String,
    /// What they were trying to do, as an instruction: "Say you agree".
    pub goal: String,
    pub hint: String,
    #[serde(default)]
    pub other_ways: Vec<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub enum FixKind {
    /// You asked for help.
    Stuck,
    Slip,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct Fix {
    pub moment_id: Uuid,
    pub kind: FixKind,
    pub at: i64,
    pub said: Option<String>,
    pub exercise: Exercise,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub enum RecapStatus {
    Working,
    Ready,
    /// Not recorded, or no model to check it: only your help requests are here, and what was said if we know.
    HelpOnly,
    /// We tried and couldn't finish. Help requests are still here.
    Failed,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct Recap {
    pub call_id: Uuid,
    pub partner: String,
    pub mission: String,
    pub started_at: i64,
    pub length_ms: i64,
    pub spoken_ms: i64,
    pub status: RecapStatus,
    pub fixes: Vec<Fix>,
    pub turns: Vec<Turn>,
    /// Moments from earlier that you said unaided this time.
    pub closed: Vec<String>,
    /// Only after a call with someone Tong matched you with. Filled in when it's read, because the other person can answer any time.
    #[serde(default)]
    pub again: Option<Again>,
}

/// "Talk to them again?", with nothing about the other person's answer until both say yes.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct Again {
    /// Not once they've deleted their data, or you've blocked them.
    pub ask: bool,
    pub mine: Option<bool>,
    pub both: bool,
}

fn turns_of(words: &[Word], mine: bool) -> Vec<Turn> {
    let mut out: Vec<Turn> = vec![];
    for w in words {
        match out.last_mut() {
            Some(t) if w.start - t.end < TURN_GAP_MS => {
                t.text.push(' ');
                t.text.push_str(&w.text);
                t.end = t.end.max(w.end);
            }
            _ => out.push(Turn { mine, start: w.start, end: w.end, text: w.text.clone() }),
        }
    }
    out
}

/// Weaves both people's words into one conversation, in the order they spoke.
pub fn conversation(mine: &[Word], theirs: &[Word]) -> Vec<Turn> {
    let mut all = turns_of(mine, true);
    all.extend(turns_of(theirs, false));
    all.sort_by_key(|t| (t.start, t.mine));
    let mut out: Vec<Turn> = vec![];
    for t in all {
        match out.last_mut() {
            Some(p) if p.mine == t.mine && t.start - p.end < 2 * TURN_GAP_MS => {
                p.text = format!("{} {}", p.text, t.text);
                p.end = p.end.max(t.end);
            }
            _ => out.push(t),
        }
    }
    out
}

pub fn spoken_ms(turns: &[Turn]) -> i64 {
    turns.iter().filter(|t| t.mine).map(|t| t.end - t.start).sum()
}

fn tidy(s: &str) -> String {
    s.split_whitespace().collect::<Vec<_>>().join(" ")
}

pub struct Checked {
    pub at: i64,
    pub said: String,
    pub exercise: Exercise,
}

/// The words that carry the message: no fillers, no stutters, and none of the subject pronouns
/// that Spanish lets you keep or drop.
fn gist(words: &[String]) -> Vec<&str> {
    const OPTIONAL: [&str; 20] = ["yo", "tu", "vos", "el", "ella", "usted", "nosotros", "nosotras", "ustedes", "ellos", "ellas", "eh", "em", "um", "este", "pues", "bueno", "o", "sea", "y"];
    let mut out: Vec<&str> = words.iter().map(String::as_str).filter(|w| !OPTIONAL.contains(w)).collect();
    out.dedup();
    out
}

/// A correction reuses most of what was said. A brand new sentence is something else.
fn related(quote: &[String], better: &[String]) -> bool {
    let shared = better.iter().filter(|w| quote.contains(w)).count();
    shared * 3 >= quote.len().min(better.len())
}

/// "exprímalos" to "exprímalas", "lo veo" to "la veo": whether that's a mistake depends on what they
/// were talking about, which may have come much earlier. We can't know, so we don't say.
fn only_a_pronoun(quote: &[String], better: &[String]) -> bool {
    const ENDS: [&str; 6] = ["los", "las", "les", "lo", "la", "le"];
    let stem = |w: &str| ENDS.iter().find_map(|e| w.strip_suffix(e)).map(str::to_owned);
    let mut changed = quote.iter().filter(|w| !better.contains(w)).peekable();
    changed.peek().is_some()
        && changed.all(|w| stem(w).is_some_and(|s| better.iter().any(|b| !quote.contains(b) && stem(b).as_ref() == Some(&s))))
}

/// Keeps only suggestions that quote the learner, change something and fit on a card.
pub fn check(fixes: Vec<TutorFix>, turns: &[Turn]) -> Vec<Checked> {
    let mut out: Vec<Checked> = vec![];
    for f in fixes {
        let (quote, better) = (text::words(&f.quote), text::words(&f.better));
        let fits = |s: &str, max| !s.trim().is_empty() && s.chars().count() <= max;
        // A change of accents or commas alone is the transcript's doing, not the speaker's.
        if quote.len() < 2 || gist(&quote) == gist(&better) || !related(&quote, &better) || only_a_pronoun(&quote, &better) || !fits(&f.better, 120) || !fits(&f.why, 200) || !fits(&f.goal, 90) || !fits(&f.better_en, 140) {
            continue;
        }
        let Some(i) = turns.iter().position(|t| t.mine && text::find(&text::words(&t.text), &quote).is_some()) else { continue };
        if out.iter().any(|c| text::words(&c.exercise.better) == better || text::words(&c.said) == quote) {
            continue;
        }
        let cue = turns[..i].iter().rev().find(|t| !t.mine).map(|t| tidy(&t.text)).filter(|c| c.chars().count() <= 160).unwrap_or_default();
        let first: Vec<&str> = f.better.split_whitespace().collect();
        let starter = format!("{}…", first[..first.len().div_ceil(2)].join(" ").trim_end_matches([',', '.', '?', '!']));
        out.push(Checked {
            at: turns[i].start,
            said: tidy(&f.quote),
            exercise: Exercise {
                scene: "From your last conversation.".into(),
                cue, cue_en: String::new(),
                goal: tidy(&f.goal), better: tidy(&f.better), better_en: tidy(&f.better_en), why: tidy(&f.why),
                hints: vec![if fits(&f.hint, 120) { tidy(&f.hint) } else { "Think about how you’d start.".into() }, starter],
                // Drop pattern symbols, so a model can't widen what counts as right.
                accept: f.other_ways.iter().take(4).map(|w| text::words(w).join(" ")).filter(|w| w.contains(' ')).collect(),
                traps: vec![],
            },
        });
        if out.len() == MAX_FIXES {
            break;
        }
    }
    out
}

/// Up to three things to work on. Asking for help shows where it hurt, but leave room for a slip.
pub fn choose(stuck: Vec<Fix>, slips: Vec<Fix>) -> Vec<Fix> {
    let room = if slips.is_empty() { MAX_FIXES } else { MAX_FIXES - 1 };
    let mut out: Vec<Fix> = stuck.into_iter().take(room).collect();
    let left = MAX_FIXES - out.len();
    out.extend(slips.into_iter().take(left));
    out.sort_by_key(|f| f.at);
    out
}

#[cfg(test)]
mod tests {
    #[test]
    fn leaves_good_spanish_alone() {
        let w = |s| crate::text::words(s);
        assert!(super::only_a_pronoun(&w("exprímalos para formar una bola"), &w("Exprímalas para formar una bola.")));
        assert!(super::only_a_pronoun(&w("lo veo mañana"), &w("La veo mañana.")));
        assert!(!super::only_a_pronoun(&w("la problema es grande"), &w("El problema es grande.")));
        assert!(!super::only_a_pronoun(&w("me gusta los tacos"), &w("Me gustan los tacos.")));
        assert_eq!(super::gist(&w("eh yo yo creo que sí")), super::gist(&w("Creo que sí.")));
        assert!(!super::related(&w("vale quedamos allí"), &w("¿Qué día te viene bien?")));
    }

    use super::*;

    fn w(text: &str, start: i64) -> Word {
        Word { text: text.into(), start, end: start + 300 }
    }
    fn say(line: &str, start: i64) -> Vec<Word> {
        line.split(' ').zip(0..).map(|(t, i)| w(t, start + i * 350)).collect()
    }
    fn fix(quote: &str, better: &str) -> TutorFix {
        TutorFix { quote: quote.into(), better: better.into(), better_en: "I agree.".into(), why: "Agreeing uses estar.".into(), goal: "Say you agree".into(), hint: "Use estar.".into(), other_ways: vec!["[todo] (claro|que)".into(), "Estoy de acuerdo contigo".into()] }
    }

    #[test]
    fn weaves_both_voices_in_order() {
        let mine = [say("Sí, soy de acuerdo.", 3_000), say("a las ocho", 20_000)].concat();
        let theirs = say("¿Cenamos el viernes?", 0);
        let t = conversation(&mine, &theirs);
        assert_eq!(t.iter().map(|t| t.mine).collect::<Vec<_>>(), [false, true, true]);
        assert_eq!(t[1].text, "Sí, soy de acuerdo.");
        assert_eq!(spoken_ms(&t), 1_350 + 1_000);
    }

    #[test]
    fn drops_invented_and_empty_fixes() {
        let t = conversation(&say("Sí, soy de acuerdo.", 3_000), &say("¿Vamos en tren?", 0));
        let kept = check(vec![
            fix("yo tengo hambre", "Tengo hambre."),      // never said
            fix("Vamos en tren", "Vayamos en tren."),     // the partner said it
            fix("si soy de acuerdo", "Sí, soy de acuerdo"), // changes nothing
            fix("soy de acuerdo", "Estoy de acuerdo."),
            fix("soy de acuerdo", "Yo estoy de acuerdo."), // same slip again
        ], &t);
        assert_eq!(kept.len(), 1);
        let k = &kept[0];
        assert_eq!((k.at, k.exercise.cue.as_str(), k.exercise.hints[1].as_str()), (3_000, "¿Vamos en tren?", "Estoy de…"));
        assert_eq!(k.exercise.accept, ["todo claro que", "estoy de acuerdo contigo"]);
    }

    #[test]
    fn at_most_three_with_room_for_a_slip() {
        let f = |kind, at| Fix { moment_id: Uuid::nil(), kind, at, said: None, exercise: crate::content::situations()[0].exercise.clone() };
        let (s, l) = (FixKind::Stuck, FixKind::Slip);
        let kinds = |v: Vec<Fix>| v.iter().map(|f| f.kind).collect::<Vec<_>>();
        assert_eq!(kinds(choose(vec![f(s, 1), f(s, 5), f(s, 9)], vec![f(l, 3)])), [s, l, s]);
        assert_eq!(kinds(choose(vec![f(s, 1); 4], vec![])).len(), 3);
        assert_eq!(kinds(choose(vec![], vec![f(l, 3); 3])).len(), 3);
    }
}
