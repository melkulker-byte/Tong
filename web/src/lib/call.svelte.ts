import { ConnectionQuality, ConnectionState, Room, RoomEvent, Track, VideoPresets, type LocalTrack, type RemoteTrack } from 'livekit-client';
import { api, ApiError } from './api.ts';
import { Recorder } from './recorder.ts';
import type { Live } from './types/Live.ts';
import type { Seat } from './types/Seat.ts';

/** One video call: pictures and voices through LiveKit, everything else through our own server. */
export class Call {
	live = $state<Live | null>(null);
	state = $state<'joining' | 'on' | 'reconnecting' | 'over'>('joining');
	mic = $state(false);
	cam = $state(false);
	theirCam = $state(false);
	theirMic = $state(true);
	weak = $state(false);
	needsTap = $state(false);
	id = '';

	#room = new Room({ adaptiveStream: true, dynacast: true, videoCaptureDefaults: { resolution: VideoPresets.h720.resolution }, publishDefaults: { simulcast: true, red: true, dtx: true } });
	#ws: WebSocket | null = null;
	#recorder: Recorder | null = null;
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

	async join(tracks: LocalTrack[], record: boolean) {
		const seat = await api<Seat>('POST', `/calls/${this.code}/join`);
		this.id = seat.call_id;
		const r = this.#room;
		r.on(RoomEvent.TrackSubscribed, (t) => this.#show(t))
			.on(RoomEvent.TrackUnsubscribed, (t) => { t.detach(); this.#look(); })
			.on(RoomEvent.TrackMuted, () => this.#look()).on(RoomEvent.TrackUnmuted, () => this.#look())
			.on(RoomEvent.ParticipantConnected, () => this.#look()).on(RoomEvent.ParticipantDisconnected, () => this.#look())
			.on(RoomEvent.LocalTrackPublished, () => this.#look()).on(RoomEvent.LocalTrackUnpublished, () => this.#look())
			.on(RoomEvent.AudioPlaybackStatusChanged, () => { this.needsTap = !r.canPlaybackAudio; })
			.on(RoomEvent.ConnectionQualityChanged, (q) => { this.weak = q === ConnectionQuality.Poor || q === ConnectionQuality.Lost; })
			.on(RoomEvent.ConnectionStateChanged, (s) => { if (this.state !== 'over') this.state = s === ConnectionState.Connected ? 'on' : this.state === 'joining' ? 'joining' : 'reconnecting'; })
			.on(RoomEvent.Disconnected, () => { if (this.state !== 'over') this.#again(); });
		await r.connect(seat.url, seat.token);
		await Promise.all(tracks.map((t) => r.localParticipant.publishTrack(t)));
		this.#look();
		this.#listen(record);
		this.#timer = setInterval(() => this.#tick(), 1000);
		this.#wake();
		document.addEventListener('visibilitychange', this.#wake);
	}
	/** LiveKit retries by itself for a while. If it gives up, take the seat again with a new pass. */
	async #again(tries = 0): Promise<void> {
		if (this.state === 'over') return;
		this.state = 'reconnecting';
		try {
			const seat = await api<Seat>('POST', `/calls/${this.code}/join`);
			await this.#room.connect(seat.url, seat.token);
			const p = this.#room.localParticipant;
			if (this.mic) await p.setMicrophoneEnabled(true);
			if (this.cam) await p.setCameraEnabled(true);
			this.#look();
		} catch (e) {
			if (e instanceof ApiError && e.status >= 400 && e.status < 500) return void this.close();
			await new Promise((r) => setTimeout(r, Math.min(8000, 1000 * 2 ** tries)));
			return this.#again(tries + 1);
		}
	}
	#listen(record?: boolean) {
		const ws = (this.#ws = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/api/calls/${this.code}/live`));
		ws.onopen = () => { if (record !== undefined) this.record(record); };
		ws.onmessage = (e) => {
			const live = JSON.parse(e.data) as Live;
			this.#offset = live.now - Date.now();
			this.live = live;
			if (live.ended) return void this.close();
			void this.#keep(live.recording);
		};
		ws.onclose = () => { if (this.state !== 'over') setTimeout(() => this.state !== 'over' && this.#listen(), 1500); };
	}
	#tell(v: unknown) { if (this.#ws?.readyState === WebSocket.OPEN) this.#ws.send(JSON.stringify(v)); }
	record(yes: boolean) { if (!yes) void this.#keep(false); this.#tell({ t: 'record', yes }); }
	goal(id: string, done: boolean) { this.#tell({ t: 'goal', id, done }); }

	async #keep(on: boolean) {
		const mic = this.#room.localParticipant.getTrackPublication(Track.Source.Microphone)?.track?.mediaStreamTrack;
		if (on && !this.#recorder && mic) {
			const r = (this.#recorder = new Recorder(this.code, this.elapsed));
			await r.start(mic).catch(() => { this.#recorder = null; });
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
	#wake = async () => { if (document.visibilityState === 'visible' && this.state !== 'over') this.#lock = (await navigator.wakeLock?.request('screen').catch(() => null)) ?? null; };

	#show(t: RemoteTrack) {
		if (t.kind === Track.Kind.Audio) this.#sounds.push(t.attach());
		else if (this.#theirs) t.attach(this.#theirs);
		this.#look();
	}
	#look() {
		const p = this.#room.localParticipant, other = [...this.#room.remoteParticipants.values()][0];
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

	/** Ends the call for both people. */
	async leave() {
		this.#tell({ t: 'spoke', ms: this.#spoke });
		await this.#keep(false);
		await api('POST', `/calls/${this.code}/end`).catch(() => {});
		this.close();
	}
	close() {
		if (this.state === 'over') return;
		this.state = 'over';
		clearInterval(this.#timer);
		document.removeEventListener('visibilitychange', this.#wake);
		void this.#lock?.release().catch(() => {});
		void this.#keep(false);
		this.#ws?.close();
		this.#sounds.forEach((s) => s.remove());
		void this.#room.disconnect();
	}
}
