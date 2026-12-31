//! Keeps one visitor from filling the database or running up the bill.
//! Counts live in memory, so addresses are never saved. A restart forgets them, which is fine.

use crate::{App, now};
use axum::http::HeaderMap;
use std::{collections::{HashMap, VecDeque}, net::{IpAddr, SocketAddr}, sync::Mutex};

pub const HOUR: i64 = 60 * 60_000;
pub const DAY: i64 = 24 * HOUR;

#[derive(Default)]
pub struct Limits(Mutex<HashMap<String, VecDeque<i64>>>);

impl Limits {
    /// Counts this one if there's room for it in the last hour.
    pub fn allow(&self, key: String, most: usize) -> bool {
        self.allow_at(key, most, now())
    }
    fn allow_at(&self, key: String, most: usize, now: i64) -> bool {
        let mut all = self.0.lock().unwrap();
        let times = all.entry(key).or_default();
        while times.front().is_some_and(|t| now - t >= HOUR) {
            times.pop_front();
        }
        let ok = times.len() < most;
        if ok {
            times.push_back(now);
        }
        ok
    }
    pub fn forget_old(&self) {
        let now = now();
        self.0.lock().unwrap().retain(|_, t| t.back().is_some_and(|t| now - t < HOUR));
    }
}

/// Who is asking. Behind a host's proxy every connection comes from the proxy, so the host has to tell us,
/// in a header that visitors can't set themselves. `X-Forwarded-For` usually isn't one.
pub fn visitor(app: &App, headers: &HeaderMap, peer: SocketAddr) -> String {
    let told = app.cfg.ip_header.as_deref().and_then(|h| headers.get(h)?.to_str().ok()?.trim().parse().ok());
    home(told.unwrap_or(peer.ip()))
}

/// One home gets a whole block of IPv6 addresses, so count the block.
fn home(ip: IpAddr) -> String {
    match ip.to_canonical() {
        IpAddr::V4(ip) => ip.to_string(),
        IpAddr::V6(ip) => format!("{:x?}", &ip.segments()[..4]),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn room_comes_back_after_an_hour() {
        let l = Limits::default();
        let ask = |t| l.allow_at("a".into(), 2, t);
        assert!(ask(0) && ask(10) && !ask(20));
        assert!(l.allow_at("b".into(), 2, 20), "others aren't affected");
        assert!(ask(HOUR) && !ask(HOUR + 5) && ask(HOUR + 10));
    }

    #[test]
    fn a_home_counts_once() {
        let h = |s: &str| home(s.parse().unwrap());
        assert_eq!(h("2001:db8:1:2::1"), h("2001:db8:1:2:ffff::9"));
        assert_ne!(h("2001:db8:1:2::1"), h("2001:db8:1:3::1"));
        assert_eq!(h("::ffff:203.0.113.7"), h("203.0.113.7"));
        assert_ne!(h("203.0.113.7"), h("203.0.113.8"));
    }
}
