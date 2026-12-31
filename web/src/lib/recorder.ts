import { api, ApiError } from './api.ts';

/** Sends this person's own microphone, piece by piece, while both people agree to it. */
export class Recorder {
	#ctx: AudioContext | null = null;
	#node: AudioWorkletNode | null = null;
	#queue: Promise<unknown> = Promise.resolve();
	#next = 0;
	#stopped = false;

	/** `clock` says how long the call has been going, in milliseconds. */
	constructor(private code: string, private clock: () => number) {}

	async start(track: MediaStreamTrack) {
		const ctx = (this.#ctx = new AudioContext());
		await ctx.audioWorklet.addModule('/recorder.js');
		if (this.#stopped) return void ctx.close();
		const node = (this.#node = new AudioWorkletNode(ctx, 'recorder', { numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit' }));
		node.port.onmessage = (e) => { if (e.data !== 'done') this.#send(e.data.pcm, e.data.ms); };
		ctx.createMediaStreamSource(new MediaStream([track])).connect(node);
		// Browsers only run nodes that lead somewhere. This one outputs silence.
		node.connect(ctx.destination);
		await ctx.resume();
	}
	#send(pcm: ArrayBuffer, ms: number) {
		const began = Math.max(0, Math.round(this.clock() - ms));
		// Follow the sample count, and only jump if the device paused us.
		const at = Math.abs(began - this.#next) < 400 && this.#next ? this.#next : began;
		this.#next = at + Math.round(ms);
		if (new Int16Array(pcm).every((v) => Math.abs(v) < 60)) return;
		this.#queue = this.#queue.then(async () => {
			for (let i = 0; i < 4; i++) {
				try { return await api('POST', `/calls/${this.code}/audio?at=${at}`, pcm); }
				catch (e) { if (!(e instanceof ApiError) || (e.status && e.status < 500)) return; await new Promise((r) => setTimeout(r, 500 * 2 ** i)); }
			}
		});
	}
	/** Sends what's left, but never holds up leaving for long. */
	async stop() {
		if (this.#stopped) return;
		this.#stopped = true;
		const node = this.#node;
		if (node) await Promise.race([new Promise<void>((r) => { const f = node.port.onmessage!; node.port.onmessage = (e) => { f.call(node.port, e); if (e.data === 'done') r(); }; node.port.postMessage('stop'); }), new Promise((r) => setTimeout(r, 300))]);
		await Promise.race([this.#queue, new Promise((r) => setTimeout(r, 2500))]);
		await this.#ctx?.close().catch(() => {});
	}
}
