//! The same rules as the server, for the browser. JSON in, JSON out.

use tong_core::{content, grade, moment, text};
use wasm_bindgen::prelude::*;

fn js<T: serde::Serialize>(v: &T) -> String {
    serde_json::to_string(v).expect("plain data")
}
fn from<T: serde::de::DeserializeOwned>(s: &str) -> Result<T, JsError> {
    serde_json::from_str(s).map_err(Into::into)
}

#[wasm_bindgen]
pub fn situations() -> String {
    js(&content::situations())
}

#[wasm_bindgen]
pub fn missions() -> String {
    js(&content::missions())
}

#[wasm_bindgen]
pub fn grade(exercise: &str, answer: &str) -> Result<String, JsError> {
    Ok(js(&grade::grade(&from(exercise)?, answer)))
}

/// A phrase without its accents, case or punctuation, to tell when two are the same.
#[wasm_bindgen]
pub fn words(phrase: &str) -> String {
    text::words(phrase).join(" ")
}

/// The moment a missed situation turns into, before the server has heard about it.
#[wasm_bindgen]
pub fn missed(id: &str, situation_id: &str, now: f64) -> Result<String, JsError> {
    let s = content::situation(situation_id).ok_or_else(|| JsError::new("unknown situation"))?;
    Ok(js(&moment::Moment::missed(id.parse()?, s, now as i64)))
}

#[wasm_bindgen]
pub fn answer(moment: &str, outcome: &str, now: f64) -> Result<String, JsError> {
    let mut m: moment::Moment = from(moment)?;
    m.answer(from(outcome)?, now as i64);
    Ok(js(&m))
}
