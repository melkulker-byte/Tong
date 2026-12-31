//! Comparing what a learner said with what we hoped for, forgiving accents, case and punctuation.

fn fold(c: char) -> char {
    match c {
        'á' | 'à' | 'â' | 'ä' => 'a',
        'é' | 'è' | 'ê' | 'ë' => 'e',
        'í' | 'ì' | 'î' | 'ï' => 'i',
        'ó' | 'ò' | 'ô' | 'ö' => 'o',
        'ú' | 'ù' | 'û' | 'ü' => 'u',
        c => c,
    }
}

/// Lowercase words without punctuation or accents. `ñ` is its own letter in Spanish, so it stays.
pub fn words(s: &str) -> Vec<String> {
    // Combining accents can arrive separately from some phone keyboards.
    let s = s.to_lowercase().replace("n\u{303}", "ñ");
    s.chars()
        .filter(|c| !('\u{300}'..='\u{36f}').contains(c))
        .map(|c| if c.is_alphanumeric() { fold(c) } else { ' ' })
        .collect::<String>()
        .split_whitespace()
        .map(str::to_owned)
        .collect()
}

/// Lowercase words that keep their accents, to notice a missing one.
pub fn accented_words(s: &str) -> Vec<String> {
    s.to_lowercase()
        .chars()
        .map(|c| if c.is_alphanumeric() || ('\u{300}'..='\u{36f}').contains(&c) { c } else { ' ' })
        .collect::<String>()
        .split_whitespace()
        .map(str::to_owned)
        .collect()
}

/// Where `needle` first appears as whole words in `hay`.
pub fn find(hay: &[String], needle: &[String]) -> Option<usize> {
    if needle.is_empty() || needle.len() > hay.len() {
        return None;
    }
    hay.windows(needle.len()).position(|w| w == needle)
}

pub fn distance(a: &str, b: &str) -> usize {
    let b: Vec<char> = b.chars().collect();
    let mut row: Vec<usize> = (0..=b.len()).collect();
    for (i, ca) in a.chars().enumerate() {
        let mut diag = row[0];
        row[0] = i + 1;
        for (j, cb) in b.iter().enumerate() {
            let next = (diag + usize::from(ca != *cb)).min(row[j] + 1).min(row[j + 1] + 1);
            diag = std::mem::replace(&mut row[j + 1], next);
        }
    }
    row[b.len()]
}

/// Every phrase a pattern allows. `[yo] prefiero (comer|cenar)` has an optional word and a choice.
pub fn expand(pattern: &str) -> Vec<Vec<String>> {
    const LIMIT: usize = 4000;
    fn alternatives(s: &mut std::iter::Peekable<std::str::Chars>, close: Option<char>) -> Vec<String> {
        let (mut done, mut cur) = (vec![], vec![String::new()]);
        while let Some(c) = s.next() {
            if Some(c) == close {
                break;
            }
            let add = match c {
                '(' => alternatives(s, Some(')')),
                '[' => {
                    let mut a = alternatives(s, Some(']'));
                    a.push(String::new());
                    a
                }
                '|' => {
                    done.append(&mut cur);
                    cur.push(String::new());
                    continue;
                }
                c => {
                    cur.iter_mut().for_each(|p| p.push(c));
                    continue;
                }
            };
            cur = cur.iter().flat_map(|p| add.iter().map(move |a| format!("{p}{a}"))).take(LIMIT).collect();
        }
        done.append(&mut cur);
        done
    }
    let mut out: Vec<_> = alternatives(&mut pattern.chars().peekable(), None).iter().map(|p| words(p)).collect();
    out.retain(|p| !p.is_empty());
    out.sort();
    out.dedup();
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn words_forgive_accents_but_not_enye() {
        assert_eq!(words("¿A QUÉ hora?"), ["a", "que", "hora"]);
        assert_eq!(words("mañana"), ["mañana"]);
        assert_eq!(words("man\u{303}ana cafe\u{301}"), ["mañana", "cafe"]);
    }

    #[test]
    fn patterns_expand() {
        let all: Vec<String> = expand("[yo] prefiero (comer|cenar [aca]) fuera").iter().map(|w| w.join(" ")).collect();
        assert_eq!(all.len(), 6);
        assert!(all.contains(&"prefiero cenar fuera".into()) && all.contains(&"yo prefiero comer fuera".into()));
    }

    #[test]
    fn edit_distance() {
        assert_eq!(distance("prefiero", "prefero"), 1);
        assert_eq!(distance("", "abc"), 3);
    }
}
