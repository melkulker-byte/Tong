export const clock = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const count = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const day = (t: number) => { const d = new Date(t); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000; };
export function when(t: number, now = Date.now()) {
	const d = day(t) - day(now);
	if (t <= now && d >= 0) return 'now';
	if (d <= 0) return d === 0 ? 'later today' : 'now';
	return d === 1 ? 'tomorrow' : `in ${d} days`;
}
export function ago(t: number, now = Date.now()) {
	const d = day(now) - day(t);
	return d <= 0 ? 'Today' : d === 1 ? 'Yesterday' : d < 7 ? `${d} days ago` : new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}
