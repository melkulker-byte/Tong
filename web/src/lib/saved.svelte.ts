// A seat someone saved for you. Asked for while there's signal and never stored, so a card can't offer a seat that's gone.
import { api } from './api.ts';
import { store } from './store.svelte.ts';
import type { Invite } from './types/Invite.ts';

class Saved {
	seat = $state<Invite | null>(null);
	#turn = 0;

	constructor() {
		addEventListener('offline', () => { this.#turn++; this.seat = null; });
		addEventListener('online', () => void this.check());
		document.addEventListener('visibilitychange', () => { if (!document.hidden) void this.check(); });
	}
	async check() {
		// Only the last answer counts: an earlier one may still show a seat you just turned down.
		const turn = ++this.#turn;
		const seat = store.me && navigator.onLine ? await api<Invite | null>('GET', '/seat').catch(() => null) : null;
		if (turn === this.#turn) this.seat = seat;
	}
}
export const saved = new Saved();
