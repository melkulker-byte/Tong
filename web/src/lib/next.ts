// The one thing Home puts first. No browser or network here, so the order is easy to test.
import type { Invite } from './types/Invite.ts';
import type { Moment } from './types/Moment.ts';
import type { Recap } from './types/Recap.ts';

export type Next = { kind: 'seat'; seat: Invite } | { kind: 'recap'; recap: Recap } | { kind: 'moment'; moment: Moment };
type Known = { seat: Invite | null; recaps: Recap[]; opened: string[]; moments: Moment[] };
/** As long as a saved seat lasts. After that a recap isn't news, and it's still in Talks. */
const WEEK = 7 * 86_400_000;

export const isDue = (m: Moment, now: number) => !m.closed_at && m.review.due_at <= now;
/** The moment you miss most, then the one that has waited longest. */
export const hardest = (a: Moment, b: Moment) => b.review.misses - a.review.misses || a.review.due_at - b.review.due_at;
/** Without a recording there may be nothing in it to look at. */
const hasNews = (r: Recap) => r.status === 'ready' || (r.status !== 'working' && r.fixes.length + r.turns.length > 0);

/** A person waiting for you, then the newest recap you haven't opened, then the moment Practice would start with. */
export function nextThing({ seat, recaps, opened, moments }: Known, now: number): Next | null {
	if (seat) return { kind: 'seat', seat };
	// The server sends the newest first.
	const recap = recaps.find((r) => hasNews(r) && now - r.started_at < WEEK && !opened.includes(r.call_id));
	if (recap) return { kind: 'recap', recap };
	const [moment] = moments.filter((m) => isDue(m, now)).sort(hardest);
	return moment ? { kind: 'moment', moment } : null;
}
