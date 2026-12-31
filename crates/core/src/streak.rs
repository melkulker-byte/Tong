/// Days in a row with any practice or talk. Today still counts as open until it ends.
/// `days` are local day numbers since 1970.
pub fn streak(days: &[i64], today: i64) -> u32 {
    let mut days: Vec<i64> = days.iter().copied().filter(|d| *d <= today).collect();
    days.sort_unstable_by(|a, b| b.cmp(a));
    days.dedup();
    match days.first() {
        Some(d) if today - d <= 1 => days.iter().zip(0..).take_while(|(d, i)| days[0] - **d == *i).count() as u32,
        _ => 0,
    }
}

/// The local day number for a time, given minutes ahead of UTC.
pub fn local_day(ms: i64, offset_min: i32) -> i64 {
    (ms + i64::from(offset_min) * 60_000).div_euclid(86_400_000)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn counts_back_from_today_or_yesterday() {
        assert_eq!(streak(&[10, 9, 8, 6], 10), 3);
        assert_eq!(streak(&[9, 8, 8], 10), 2);
        assert_eq!(streak(&[8, 7], 10), 0);
        assert_eq!(streak(&[], 10), 0);
        assert_eq!(streak(&[11, 10], 10), 1);
    }

    #[test]
    fn days_follow_the_local_clock() {
        assert_eq!(local_day(0, -60), -1);
        assert_eq!(local_day(23 * 3_600_000, 120), 1);
    }
}
