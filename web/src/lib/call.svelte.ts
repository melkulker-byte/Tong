import { ConnectionQuality, ConnectionState, Room, RoomEvent, Track, VideoPresets, type LocalTrack, type RemoteTrack } from 'livekit-client';
import { api, ApiError } from './api.ts';
import { Recorder } from './recorder.ts';
import type { Live } from './types/Live.ts';
import type { Seat } from './types/Seat.ts';

/** One video call: pictures and voices through LiveKit, everything else through our own server. */
export class Call {
	live = $state<Live | null>(null);
	state = $state<'joining' | 'on' | 'reconnecting' | 'leaving' | 'over'>('joining');
	mic = $state(false);
	cam = $state(false);
	theirCam = $state(false);
	theirMic = $state(true);
	weak = $state(false);
	peerPresent = $state(false);
	needsTap = $state(false);
	id = '';

	#room = new Room({ adaptiveStream: true, dynacast: true, videoCaptureDefaults: { resolution: VideoPresets.h720.resolution }, publishDefaults: { simulcast: true, red: true, dtx: true } });
	#ws: WebSocket | null = null;
	#recorder: Recorder | null = null;
	#consent = false;
	#unsent = true;
	#offset = 0;
	#spoke = 0;
	#timer: ReturnType<typeof setInterval> | undefined;
	#lock: WakeLockSentinel | null = null;
	#theirs: HTMLVideoElement | null = null;
	#mine: HTMLVideoElement | null = null;
	#sounds: HTMLMediaElement[] = [];

	constructor(private code: string, private me: string) {}

	get them() { return this.live?.people.find((p) => p.id !== this.me); }
	get self() { return this.live?.people.find((p) => p.id === this.me); }
	/** Milliseconds since both people sat down, by the server's clock. */
	elapsed = () => (this.live?.started_at ? Date.now() + this.#offset - this.live.started_at : 0);

	#closed() { return this.state === 'over' || this.state === 'leaving'; }

	async join(tracks: LocalTrack[], record: boolean) {
		const seat = await api<Seat>('POST', `/calls/${this.code}/join`);
		if (this.#closed()) return;
		this.id = seat.call_id;
		const r = this.#room;
		r.on(RoomEvent.TrackSubscribed, (t) => this.#show(t))
			.on(RoomEvent.TrackUnsubscribed, (t) => { t.detach(); this.#look(); })
			.on(RoomEvent.TrackMuted, () => this.#look()).on(RoomEvent.TrackUnmuted, () => this.#look())
			.on(RoomEvent.ParticipantConnected, () => this.#look()).on(RoomEvent.ParticipantDisconnected, () => this.#look())
			.on(RoomEvent.LocalTrackPublished, () => this.#look()).on(RoomEvent.LocalTrackUnpublished, () => this.#look())
			.on(RoomEvent.AudioPlaybackStatusChanged, () => { this.needsTap = !r.canPlaybackAudio; })
			.on(RoomEvent.ConnectionQualityChanged, (q) => { this.weak = q === ConnectionQuality.Poor || q === ConnectionQuality.Lost; })
			.on(RoomEvent.ConnectionStateChanged, (s) => { if (!this.#closed()) this.state = s === ConnectionState.Connected ? 'on' : this.state === 'joining' ? 'joining' : 'reconnecting'; })
			.on(RoomEvent.Disconnected, () => { if (!this.#closed()) this.#again(); });
		// A back gesture can close this preflight during either network round trip.
		await r.connect(seat.url, seat.token);
		if (this.#closed()) { await r.disconnect(); return; }
		await Promise.all(tracks.map((t) => r.localParticipant.publishTrack(t)));
		if (this.#closed()) { await r.disconnect(); return; }
		this.#look();
		this.#consent = record;
		this.#listen();
		this.#timer = setInterval(() => this.#tick(), 1000);
		this.#wake();
		document.addEventListener('visibilitychange', this.#wake);
	}
	/** LiveKit retries by itself for a while. If it gives up, take the seat again with a new pass. */
	async #again(tries = 0): Promise<void> {
		if (this.#closed()) return;
		this.state = 'reconnecting';
		try {
			const seat = await api<Seat>('POST', `/calls/${this.code}/join`);
			// Sitting down again in a saved seat starts from no, so a yes has to be said again.
			if (!this.live?.started_at) this.#unsent = true;
			// The call can end while a replacement pass or device is pending.
			if (this.#closed()) return;
			await this.#room.connect(seat.url, seat.token);
			if (this.#closed()) return void this.#room.disconnect();
			const p = this.#room.localParticipant;
			if (this.mic) await p.setMicrophoneEnabled(true);
			if (!this.#closed() && this.cam) await p.setCameraEnabled(true);
			if (this.#closed()) return void this.#room.disconnect();
			this.#look();
		} catch (e) {
			if (this.#closed()) return;
			if (e instanceof ApiError && e.status >= 400 && e.status < 500) return void this.close();
			await new Promise((r) => setTimeout(r, Math.min(8000, 1000 * 2 ** tries)));
			return this.#again(tries + 1);
		}
	}
	#listen() {
		const ws = (this.#ws = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/api/calls/${this.code}/live`));
		ws.onopen = () => {
			// A choice made offline survives until the server confirms it.
			if (!this.#closed() && ws === this.#ws && this.#unsent) this.#tell({ t: 'record', yes: this.#consent });
		};
		ws.onmessage = (e) => {
			if (this.#closed() || ws !== this.#ws) return;
			const live = JSON.parse(e.data) as Live;
			this.#offset = live.now - Date.now();
			this.live = live;
			if (this.self?.record === this.#consent) this.#unsent = false;
			if (live.ended) return void this.close();
			void this.#keep(live.recording);
		};
		ws.onclose = () => {
			if (this.#closed() || ws !== this.#ws) return;
			void this.#keep(false);
			setTimeout(() => !this.#closed() && this.#listen(), 1500);
		};
	}
	#tell(v: unknown) { if (this.#ws?.readyState === WebSocket.OPEN) this.#ws.send(JSON.stringify(v)); }
	record(yes: boolean) {
		this.#consent = yes;
		this.#unsent = true;
		if (!yes) void this.#keep(false);
		this.#tell({ t: 'record', yes });
	}
	goal(id: string, done: boolean) { this.#tell({ t: 'goal', id, done }); }

	async #keep(requested: boolean) {
		// A stale snapshot must never reopen a recorder after a local stop.
		const on = requested && this.#consent && !this.#unsent && !this.#closed() && this.#ws?.readyState === WebSocket.OPEN;
		const mic = this.#room.localParticipant.getTrackPublication(Track.Source.Microphone)?.track?.mediaStreamTrack;
		if (on && !this.#recorder && mic) {
			const r = (this.#recorder = new Recorder(this.code, this.elapsed));
			await r.start(mic).catch(() => { if (this.#recorder === r) this.#recorder = null; void r.stop(); });
		} else if (!on && this.#recorder) {
			const r = this.#recorder;
			this.#recorder = null;
			await r.stop();
		}
	}
	#tick() {
		if (this.live?.started_at && this.#room.localParticipant.isSpeaking) this.#spoke += 1000;
		if (this.#spoke && Math.floor(this.elapsed() / 1000) % 10 === 0) this.#tell({ t: 'spoke', ms: this.#spoke });
	}
	#wake = async () => {
		if (this.#closed() || document.hidden || (this.#lock && !this.#lock.released)) return;
		const lock = await navigator.wakeLock?.request('screen').catch(() => null);
		if (!lock) return;
		if (this.#closed() || document.hidden) void lock.release().catch(() => {});
		else this.#lock = lock;
	};

	#show(t: RemoteTrack) {
		if (t.kind === Track.Kind.Audio) this.#sounds.push(t.attach());
		else if (this.#theirs) t.attach(this.#theirs);
		this.#look();
	}
	#look() {
		const p = this.#room.localParticipant, other = [...this.#room.remoteParticipants.values()][0];
		this.peerPresent = !!other;
		this.mic = p.isMicrophoneEnabled || (this.state === 'reconnecting' && this.mic);
		this.cam = p.isCameraEnabled || (this.state === 'reconnecting' && this.cam);
		this.theirCam = !!other?.isCameraEnabled && !!other.getTrackPublication(Track.Source.Camera)?.isSubscribed;
		this.theirMic = !other || other.isMicrophoneEnabled;
		if (this.#mine && this.cam) p.getTrackPublication(Track.Source.Camera)?.track?.attach(this.#mine);
	}
	mine = (el: HTMLVideoElement) => { this.#mine = el; this.#look(); return () => { this.#mine = null; }; };
	theirs = (el: HTMLVideoElement) => {
		this.#theirs = el;
		for (const p of this.#room.remoteParticipants.values()) p.getTrackPublication(Track.Source.Camera)?.track?.attach(el);
		return () => { this.#theirs = null; };
	};
	hear = () => this.#room.startAudio();
	async setMic(on: boolean) { await this.#room.localParticipant.setMicrophoneEnabled(on); this.#look(); if (on) await this.#keep(!!this.live?.recording); }
	async setCam(on: boolean) { await this.#room.localParticipant.setCameraEnabled(on); this.#look(); }

	/** Release both devices immediately, before waiting for the final audio upload. */
	#release() {
		clearInterval(this.#timer);
		document.removeEventListener('visibilitychange', this.#wake);
		void this.#lock?.release().catch(() => {});
		const flushed = this.#keep(false);
		for (const publication of this.#room.localParticipant.trackPublications.values()) publication.track?.stop();
		this.#sounds.forEach((s) => s.remove());
		void this.#room.disconnect();
		return flushed;
	}
	/** `keep` leaves a saved seat as it was, unless the talk has started. */
	async leave(keep = false) {
		if (this.#closed()) return;
		this.state = 'leaving';
		this.#tell({ t: 'spoke', ms: this.#spoke });
		await this.#release();
		await api('POST', `/calls/${this.code}/end${keep ? '?keep=true' : ''}`).catch(() => {});
		this.#ws?.close();
		this.state = 'over';
	}
	close() {
		if (this.#closed()) return;
		this.state = 'over';
		this.#ws?.close();
		void this.#release();
	}
}
