// Looking for a partner. It isn't tied to one page, so the search goes on while you practice or send a link.
// Closing the app, or losing the connection, is what ends it.
import { api } from './api.ts';
import type { Line } from './types/Line.ts';
import type { Matching } from './types/Matching.ts';

class Partner {
	/** Does the server let this device look at all? */
	open = $state(false);
	looking = $state(false);
	line = $state<Line | null>(null);
	#ws: WebSocket | null = null;
	#offset = 0;

	constructor() {
		// A phone can take a minute to notice by itself.
		addEventListener('offline', () => this.#drop());
	}
	/** The server's clock. */
	now = () => Date.now() + this.#offset;

	async check() {
		try { this.open = (await api<Matching>('GET', '/matching')).open; } catch { /* no signal: keep what we knew */ }
		return this.open;
	}
	look() {
		this.stop();
		this.looking = true;
		const ws = (this.#ws = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/api/matching/line`));
		ws.onmessage = (e) => {
			if (ws !== this.#ws) return;
			const line = JSON.parse(e.data) as Line;
			if ('now' in line) this.#offset = line.now - Date.now();
			else this.#end();
			this.line = line;
		};
		ws.onclose = () => { if (ws === this.#ws) this.#drop(); };
	}
	#say(t: 'sit' | 'skip') { if (this.line?.t === 'meet') this.#ws?.send(JSON.stringify({ t, id: this.line.id })); }
	sit = () => this.#say('sit');
	skip = () => this.#say('skip');
	stop = () => { this.#end(); this.line = null; };
	#end() {
		const ws = this.#ws;
		this.#ws = null;
		this.looking = false;
		ws?.close();
	}
	#drop() {
		if (!this.looking) return;
		this.#end();
		this.line = { t: 'out', why: 'Your connection dropped.' };
	}
}
export const partner = new Partner();
