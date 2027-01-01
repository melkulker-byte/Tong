// What this device knows. Practice is saved here first and sent when there's signal.
import { api, ApiError } from './api.ts';
import * as core from './core.ts';
import type { Me } from './types/Me.ts';
import type { MissedSituation } from './types/MissedSituation.ts';
import type { Moment } from './types/Moment.ts';
import type { Outcome } from './types/Outcome.ts';
import type { Recap } from './types/Recap.ts';
import type { ReviewEvent } from './types/ReviewEvent.ts';
import type { SyncResponse } from './types/SyncResponse.ts';

type Saved = { me: Me | null; moments: Moment[]; known: string[]; missed: MissedSituation[]; reviews: ReviewEvent[]; recaps: Recap[]; opened: string[] };
const KEY = 'tong-1';
const empty = (): Saved => ({ me: null, moments: [], known: [], missed: [], reviews: [], recaps: [], opened: [] });

function read(): Saved {
	try {
		const was: Partial<Saved> = JSON.parse(localStorage.getItem(KEY) ?? '{}');
		// Recaps that were here before Home kept track aren't news, unless they're still being written.
		const opened = (was.recaps ?? []).filter((r) => r.status !== 'working').map((r) => r.call_id);
		return { ...empty(), opened, ...was };
	} catch { return empty(); }
}

export const store = $state<Saved>(read());
// Another tab may have practiced too: start from what it saved.
function change(f: (s: Saved) => void) {
	Object.assign(store, read());
	f(store);
	try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* storage is full or off: carry on in memory */ }
}
addEventListener('storage', (e) => { if (e.key === KEY) Object.assign(store, read()); });

const tz = () => -new Date().getTimezoneOffset();

/** The moment for this phrase, whichever call or exercise it came from. */
export function saved(better: string): Moment | undefined {
	const words = core.words(better);
	return store.moments.find((m) => core.words(m.better) === words);
}
export function miss(situation_id: string): Moment {
	const id = crypto.randomUUID(), at = Date.now(), m = core.missed(id, situation_id, at);
	change((s) => { s.missed.push({ id, situation_id, at }); s.moments.unshift(m); });
	return m;
}
/** Answering a situation right the first time leaves no moment behind, but still counts as practice today. */
export function knew(situation_id: string) {
	change((s) => { if (!s.known.includes(situation_id)) s.known.push(situation_id); s.reviews.push({ id: crypto.randomUUID(), moment_id: crypto.randomUUID(), outcome: 'knew', at: Date.now() }); });
}
export function review(m: Moment, outcome: Outcome): Moment {
	const at = Date.now(), next = core.answer(m, outcome, at);
	change((s) => { s.moments = s.moments.map((x) => (x.id === m.id ? next : x)); s.reviews.push({ id: crypto.randomUUID(), moment_id: m.id, outcome, at }); });
	return next;
}
/** You've seen this recap on this device, so Home stops offering it. */
export function opened(call_id: string) {
	if (!store.opened.includes(call_id)) change((s) => { s.opened.push(call_id); });
}

let running: Promise<void> | null = null;
export const sync = () => (running ??= push().finally(() => { running = null; }));
async function push() {
	if (!store.me) return;
	const { missed, reviews } = read();
	try {
		const r = await api<SyncResponse>('POST', '/sync', { tz: tz(), missed, reviews });
		const recaps = await api<Recap[]>('GET', '/recaps');
		change((s) => {
			const sent = new Set([...missed, ...reviews].map((x) => x.id));
			s.missed = s.missed.filter((x) => !sent.has(x.id));
			s.reviews = s.reviews.filter((x) => !sent.has(x.id));
			// If something was answered while this was on its way, keep it until the next round.
			if (!s.missed.length && !s.reviews.length) s.moments = r.moments;
			s.me = r.me;
			s.recaps = recaps;
		});
		if (store.missed.length || store.reviews.length) setTimeout(sync, 500);
	} catch (e) {
		if (e instanceof ApiError && e.status === 401) change((s) => { s.me = null; });
	}
}

export async function signUp(name: string, adult: boolean) {
	const { id, name: saved } = await api<{ id: string; name: string }>('POST', '/players', { name, adult, tz: tz() });
	// Whoever used this device before may have had the same talk.
	change((s) => { s.me = { id, name: saved, streak: 0, week: [], spoken_ms: 0 }; s.recaps = []; s.opened = []; });
	await sync();
}
export async function deleteMe() {
	await api('DELETE', '/me');
	change((s) => { Object.assign(s, empty()); });
}
