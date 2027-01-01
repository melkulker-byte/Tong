<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { beforeNavigate, goto } from '$app/navigation';
	import { page } from '$app/state';
	import { createLocalAudioTrack, createLocalVideoTrack, VideoPresets, type LocalAudioTrack, type LocalVideoTrack } from 'livekit-client';
	import Conversation from '#lib/Conversation.svelte';
	import Goals from '#lib/Goals.svelte';
	import Hello from '#lib/Hello.svelte';
	import Icon from '#lib/Icon.svelte';
	import PrivacyLink from '#lib/PrivacyLink.svelte';
	import SendLink from '#lib/SendLink.svelte';
	import { api, ApiError } from '#lib/api.ts';
	import { Call } from '#lib/call.svelte.ts';
	import { missions } from '#lib/core.ts';
	import { noMic } from '#lib/mic.ts';
	import { partner } from '#lib/partner.svelte.ts';
	import BoothWait from '#lib/BoothWait.svelte';
	import { conversation, audible } from '#lib/diner/audio.js';
	import { warmDiner } from '#lib/diner/warm.js';
	import { store, sync } from '#lib/store.svelte.ts';
	import { clock } from '#lib/time.ts';
	import type { Exercise } from '#lib/types/Exercise.ts';
	import type { Help } from '#lib/types/Help.ts';
	import type { Invite } from '#lib/types/Invite.ts';

	const code = page.params.code!;
	/** Said wherever someone is asked to record. The privacy page names the same companies. */
	const HANDLED = 'To write it, OpenRouter passes the sound to Cohere and the words to a company that runs Qwen. We ask for companies that don’t keep them.';
	let invite = $state<Invite | null>(null), oops = $state(''), gone = $state(false), taken = $state(false);
	const mission = $derived(missions.find((m) => m.id === (call?.live?.mission_id ?? invite?.mission_id)));
	/** The host's link still needs someone, so they can send it and change the conversation. */
	const empty = $derived(!!invite?.mine && !invite.guest);
	/** Two strangers have no way to send each other a link. */
	const sendable = $derived(empty && !invite?.matched);
	/** Tong just put these two together, so they're both on their way right now. A saved seat can wait for days. */
	const paired = $derived(!!invite?.matched && !invite.saved_for);

	/* before the call */
	let video = $state.raw<LocalVideoTrack | null>(null), audio = $state.raw<LocalAudioTrack | null>(null);
	let blocked = $state(''), looking = $state(false), record = $state(sessionStorage.getItem(`record-${code}`) === 'yes'), sitting = $state(false);
	let checked = false, disposed = false, cameraBusy = $state(false), micOff = $state(false), changing = $state(false);
	let pending = $state.raw<Call | null>(null), journey = $state(false);
	let firstSnapshot = true, left = false;
	let declined = $state(sessionStorage.getItem(`record-${code}`) === 'no');
	/** Remembered for this call, so a refresh doesn't take back a yes and delete the recording. */
	function agree(yes: boolean) {
		declined = !yes;
		offering = false;
		record = yes; sessionStorage.setItem(`record-${code}`, yes ? 'yes' : 'no');
		call?.record(yes);
	}

	/* during the call */
	let call = $state.raw<Call | null>(null);
	let time = $state(0), list = $state(false), opener = $state(true), offering = $state(false);
	let help = $state.raw<Exercise | null>(null), level = $state(0), thinking = $state(false), slow = $state('');
	let safety = $state<HTMLDialogElement>(), why = $state(''), reporting = $state(false), reportError = $state('');
	const live = $derived(call?.live);
	const ringing = $derived(!live?.started_at || journey);
	const them = $derived(call?.them);
	const requested = $derived(!journey && live?.started_at && them?.here && them?.record && !call?.self?.record);
	const asking = $derived(requested && !declined);
	const goals = $derived(live?.goals ?? []);
	/** Whole minutes, so a screen reader doesn't count every second. */
	const minutes = $derived(live?.started_at && live.ends_at ? Math.ceil((live.ends_at - live.started_at - time) / 60_000) : 99);
	const lines = $derived(help ? [{ kind: 'Hint', text: help.hints[0]!, es: false }, { kind: 'Start with', text: help.hints[1]!, es: true }, { kind: 'Full line', text: help.better, es: true }] : []);

	/** Nobody has a live connection before they sit down, so this asks again every few seconds. */
	let edits = 0;
	async function refresh() {
		if (gone || sitting || call) return;
		const before = edits;
		try {
			const i = await api<Invite>('GET', `/calls/${code}`);
			// Sitting down or changing the conversation in the meantime makes this answer old.
			if (disposed || sitting || call || before !== edits) return;
			if (!invite) oops = '';
			invite = i;
			if (!i.open) close();
		} catch (e) {
			if (e instanceof ApiError && (e.status === 404 || e.status === 409)) { taken = e.status === 409; close(); }
			else if (!invite) oops = (e as Error).message;
		}
	}
	function close() {
		gone = true;
		audio?.stop();
		video?.stop();
		audio = video = null;
	}
	async function change(mission_id: string) {
		edits++;
		oops = '';
		try { invite = await api<Invite>('PUT', `/calls/${code}/mission`, { mission_id }); }
		catch (e) { oops = (e as Error).message; }
		edits++;
	}
	const allowed = () => Promise.all((['microphone', 'camera'] as const).map((name) => navigator.permissions.query({ name })))
		.then((all) => all.every((p) => p.state === 'granted')).catch(() => false);
	/** The browser's question can cover the whole screen, so someone with a link to send gets to do that first. */
	async function arrive() {
		// Two people Tong matched have already said yes to each other, so they go straight to their seats.
		if (paired) return void take();
		if (sendable && !(await allowed())) return;
		if (!checked) void look();
	}

	async function camera() {
		if (cameraBusy || sitting || disposed) return;
		cameraBusy = true;
		if (video) { video.stop(); video = null; }
		else {
			try {
				const t = await createLocalVideoTrack({ resolution: VideoPresets.h720.resolution });
				if (disposed || gone) t.stop();
				else { video = t; oops = ''; }
			} catch { oops = 'Your camera isn’t available. You can still join with just your voice.'; }
		}
		cameraBusy = false;
	}
	async function look() {
		if (looking || sitting || disposed) return;
		checked = looking = true;
		blocked = '';
		try {
			const t = await createLocalAudioTrack({ echoCancellation: true, noiseSuppression: true, autoGainControl: true });
			if (disposed || gone) { t.stop(); return; }
			audio = t;
			micOff = false;
			if (!video && !invite?.matched) await camera();
		} catch (e) {
			blocked = noMic(e);
		} finally { looking = false; }
	}
	async function mute() {
		if (!audio || changing || sitting) return;
		changing = true;
		try {
			if (micOff) await audio.unmute();
			else await audio.mute();
			micOff = audio.isMuted;
		} catch { oops = 'We couldn’t change your microphone. Please try again.'; }
		finally { changing = false; }
	}
	async function sit() {
		if (sitting || !audio || !store.me) return;
		sitting = true;
		oops = '';
		partner.stop();
		const c = new Call(code, store.me.id);
		pending = c;
		try {
			await c.join([audio, video].filter((t) => !!t), record);
			if (disposed) { c.close(); return; }
			call = c;
			audio = video = null;
		} catch (e) {
			c.close();
			oops = e instanceof ApiError ? e.message : 'We couldn’t connect the call. Check your connection and try again.';
			sitting = false;
			if (audio?.mediaStreamTrack.readyState === 'ended') {
				audio = null;
				video?.stop();
				video = null;
				blocked = 'Start the camera and microphone again to reconnect.';
			}
		} finally { pending = null; }
	}
	async function take() {
		if (!audio) await look();
		await sit();
	}
	async function switchDevice(device: 'mic' | 'camera') {
		if (changing || !call) return;
		changing = true;
		try {
			if (device === 'mic') await call.setMic(!call.mic);
			else await call.setCam(!call.cam);
			slow = '';
		} catch {
			slow = 'Check your device permissions and try again.';
		} finally { changing = false; }
	}
	async function rescue() {
		list = false;
		if (help) { level = Math.min(2, level + 1); return; }
		thinking = true;
		slow = '';
		try { help = (await api<Help>('POST', `/calls/${code}/help`)).exercise; level = 0; opener = false; }
		catch (e) { slow = (e as Error).message; setTimeout(() => (slow = ''), 4000); }
		thinking = false;
	}
	async function report(reason: string) {
		if (reporting) return;
		reporting = true;
		reportError = '';
		try {
			await api('POST', `/calls/${code}/report`, { reason });
			safety?.close();
			call?.close();
		} catch (e) {
			if (safety?.open) reportError = (e as Error).message;
			else { slow = (e as Error).message; setTimeout(() => (slow = ''), 4000); }
		} finally { reporting = false; }
	}

	function leave() {
		left = true;
		if (invite?.saved_for && !live?.started_at) sessionStorage.removeItem(`record-${code}`);
		void call!.leave(!!invite?.saved_for);
	}

	// However the call ends, land on the recap. A call that never started goes home, or back to the line if a match didn't show up.
	// If a saved seat is turned down while you're waiting in it, say so instead.
	$effect(() => {
		if (call?.state !== 'over') return;
		untrack(() => { const c = call!; void sync(); if (invite?.saved_for && !c.live?.started_at && !left) return void (gone = true); void goto(c.live?.started_at ? `/talks/${c.id}` : paired && !left ? '/partner' : '/', { replace: true }); });
	});
	// Sync replaces the profile on visibility changes. Never re-prompt for media.
	$effect(() => { if (store.me && invite?.open && !call && !checked) untrack(arrive); });
	$effect(() => {
		// Only a genuinely waiting seat gets a flight. Someone rejoining an
		// already-started conversation goes directly to their partner.
		if (!live || !firstSnapshot) return;
		firstSnapshot = false;
		journey = !live.started_at && !live.ended;
	});
	$effect(() => {
		// A remote audio track may arrive before the shared WebSocket clock.
		// Release as soon as the call ends, even if the recap is slow to load.
		conversation(!disposed && !!(pending?.peerPresent || (call && call.state !== 'over' && (call.peerPresent || live?.started_at))));
	});
	beforeNavigate((nav) => {
		if (call && call.state !== 'over' && call.state !== 'leaving' && !nav.willUnload && !(invite?.saved_for && !live?.started_at) && !confirm('Leave the call? It ends for both of you.')) nav.cancel();
	});

	onMount(() => {
		void refresh();
		const ask = setInterval(() => { if (!document.hidden) void refresh(); }, 3000);
		const cancelWarm = warmDiner($audible);
		const t = setInterval(() => { time = call?.elapsed() ?? 0; }, 1000);
		return () => {
			disposed = true;
			cancelWarm();
			clearInterval(ask);
			clearInterval(t);
			audio?.stop();
			video?.stop();
			pending?.close();
			if (call && call.state !== 'over') void call.leave(!!invite?.saved_for);
			// Don't keep the other person waiting for someone who walked away.
			if (!call && !gone && paired) void api('POST', `/calls/${code}/end`).catch(() => {});
			conversation(false);
		};
	});
	// A connected track can take a moment to paint. Keep the seat visible
	// underneath, including when a remote camera comes back after a drop.
	function showWhenPlaying(el: HTMLVideoElement) {
		const ready = () => el.toggleAttribute('data-ready', el.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA);
		ready();
		el.addEventListener('playing', ready);
		el.addEventListener('emptied', ready);
		return () => {
			el.removeEventListener('playing', ready);
			el.removeEventListener('emptied', ready);
		};
	}
	const preview = (t: LocalVideoTrack) => (el: HTMLVideoElement) => { t.attach(el); return () => { t.detach(el); }; };
</script>

<svelte:head><title>{them ? `Talking with ${them.name}` : 'Your booth'} · Tong</title></svelte:head>

{#if !call && !gone}
	<a class="circle exit" href="/" aria-label="Go home" title="Go home"><Icon name="close" /></a>
{/if}

{#if gone}
	<div class="page"><h1>{taken ? 'This seat is taken' : 'This booth is closed'}</h1>{#if paired}<p>The call has ended, or {invite?.host} didn’t make it.</p><a class="cta" href="/partner">Find a partner</a>{:else if taken}<p>It’s saved for someone. If that’s you, open this link where you used Tong last time.</p>{:else if invite?.saved_for}<p>The call has ended, or the seat isn’t saved anymore.</p>{:else}<p>The call has ended, or someone else took the seat. Ask for a new link, or send your own.</p><a class="cta" href="/invite">Invite a friend</a>{/if}<a class="ghost" href="/">Go home</a></div>
{:else if !invite || !mission}
	<div class="page"><h1>Finding your booth</h1>{#if oops}<p class="oops" role="alert">{oops}</p><button class="ghost" onclick={() => location.reload()}>Try again</button>{/if}</div>
{:else if !store.me}
	<div class="page welcome"><Hello title="{invite.host} saved you a seat" button="Sit down" /><p>{invite.here ? `${invite.host} is here.` : `${invite.host} isn’t here yet, but you can sit down and wait.`} You’ll talk in Spanish, with help when you get stuck. No account needed.</p></div>
{:else if !call && paired}
	<div class="page"><h1>{mission.title}</h1><p>With {invite.host}. {mission.brief}</p>
		{#if oops || blocked}<p class="oops" role="alert">{oops || blocked}</p><button class="cta" onclick={take}>Try again</button>
		{:else}<p role="status">Taking your seat</p>{/if}
	</div>
{:else if !call}
	<div class="before">
		<div class="mirror">
			<span class="initial" aria-hidden="true">{store.me.name[0]}</span>
			{#if video}<video {@attach preview(video)} {@attach showWhenPlaying} muted autoplay playsinline></video>
			{:else}<p>{looking || cameraBusy ? 'Checking devices' : invite.matched ? 'Voice only' : 'Camera off'}</p>{/if}
			{#if audio}
				<div class="preflight">
					<button class="circle" disabled={changing || sitting} aria-label="Mute microphone" aria-pressed={micOff} title={micOff ? 'Unmute' : 'Mute'} onclick={mute}><Icon name={micOff ? 'micoff' : 'mic'} /></button>
					{#if !invite.matched}<button class="circle" disabled={cameraBusy || sitting} aria-label="Turn camera off" aria-pressed={!video} title={video ? 'Turn camera off' : 'Turn camera on'} onclick={camera}><Icon name={video ? 'cam' : 'camoff'} /></button>{/if}
				</div>
			{:else if !looking && !blocked}
				<div class="preflight"><button class="ghost" onclick={look}><Icon name="cam" />Check your camera</button></div>
			{/if}
		</div>
		<div class="set">
			<Conversation {mission} intro={invite.mine ? '' : `With ${invite.host}. `} disabled={sitting} change={empty ? change : undefined} />
			<p class="who" role="status">{#if invite.guest}{invite.guest} {invite.here ? 'is here.' : 'has the other seat.'}{:else if invite.mine && invite.saved_for}This seat is saved for {invite.saved_for}.{:else if !invite.mine}{invite.host} {invite.here ? 'is here.' : 'isn’t here yet. You can sit down and wait.'}{/if}</p>
			{#if blocked}<p class="oops" role="alert">{blocked}</p><button class="ghost" onclick={look}>Try again</button>{/if}
			<label class="check"><input type="checkbox" checked={record} disabled={sitting} onchange={(e) => agree(e.currentTarget.checked)} /><span><b>Record our voices for a recap</b>Only if you both say yes. {HANDLED} We delete the audio once the recap is written.</span></label>
			<p class="fine"><PrivacyLink /></p>
			{#if oops}<p class="oops" role="alert">{oops}</p>{/if}
			<div class={['go', { both: sendable }]}>
				{#if sendable}<SendLink code={invite.code} sent={() => { if (!checked) void look(); }} />{/if}
				<button class={sendable ? 'ghost' : 'cta'} data-haptic="press" disabled={sitting || looking || changing || cameraBusy || !audio} onclick={sit}>{sitting ? 'Taking your seat' : 'Take your seat'}</button>
			</div>
			<a class="first" href="/practice?for={mission.id}&seat={invite.code}">Warm up first</a>
		</div>
	</div>
{:else if call.state === 'leaving' || call.state === 'over'}
	<div class="ending" role="status">Closing your booth…</div>
{:else}
	<div class={["film", { ringing }]}>
		{#if live?.started_at}
			{#if them?.here}<span class="initial" data-arrival aria-hidden="true">{them.name[0]}</span>{/if}
			{#if !invite.matched}<video class={['them', { off: !call.theirCam || !them?.here }]} {@attach call.theirs} {@attach showWhenPlaying} autoplay playsinline muted></video>{/if}
			<div class="shade"></div>
			{#if !them?.here}<div class="mid card" role="status"><h2>{them?.name ?? 'Your friend'} dropped off</h2><p>We’ll hold the seat for a couple of minutes.</p></div>
			{:else if call.state === 'reconnecting'}<div class="mid card" role="status"><h2>Reconnecting</h2></div>{/if}
		{:else if !live}
			<div class="mid" role="status">Connecting to your booth…</div>
		{/if}
		{#if journey}
			<BoothWait {invite} title={mission.title} partner={them?.name} matched={!!live?.started_at}
				reconnecting={call.state === 'reconnecting'} finish={() => (journey = false)} />
		{/if}

		{#if live?.started_at}
		<div class={['hud', { entering: journey }]}>
			<div class="name"><b>{them?.name ?? mission.title}</b>
				<Goals {mission} {live} clear={!journey && !help && !asking && !!them?.here} bind:open={list} tick={(id, done) => call!.goal(id, done)} />
			</div>
			<div class="right">
				{#if live?.started_at}<time>{clock(time)}</time>{/if}
				{#if live?.recording && !record}
					<span class="chip" role="status">Stopping recap…</span>
				{:else if live?.recording}
					<button class="chip on" onclick={() => agree(false)} title="Stop recording and delete it"><Icon name="rec" />Recording</button>
				{:else if requested && declined}
					<button class="chip" onclick={() => { list = false; declined = false; }} title="Review recording request">Recap off</button>
				{:else if invite.matched && live.started_at && record}
					<button class="chip" onclick={() => agree(false)} title="Take it back">Asked {them?.name}</button>
				{:else if invite.matched && live.started_at && !requested}
					<button class="chip" aria-expanded={offering} onclick={() => { list = false; offering = !offering; }}>Recap off</button>
				{/if}
			</div>
		</div>
		{/if}
		{#if !invite.matched}<div class="selfcam">
			<span>{call.cam ? store.me.name[0] : 'Camera off'}</span>
			<video class={{ off: !call.cam }} {@attach call.mine} {@attach showWhenPlaying} muted autoplay playsinline></video>
		</div>{/if}

		<div class="low">
			{#if call.needsTap}<button class="cta" onclick={call.hear}>Tap to hear {them?.name ?? 'the call'}</button>{/if}
			{#if !list && asking && !help && !call.needsTap}
				<div class="ask" role="group" aria-label="Recording request">
					<p>{them?.name} would like a recap. Record both voices? {invite.matched ? `${HANDLED} ` : ''}We delete the audio afterwards. <PrivacyLink text="Who handles it?" /></p>
					<button class="ghost" onclick={() => agree(false)}>No thanks</button>
					<button class="ghost" onclick={() => agree(true)}>Yes, record</button>
				</div>
			{:else if offering && !list && !help}
				<div class="ask" role="group" aria-label="Recording">
					<p>Record both voices for a recap? Only if {them?.name} says yes too. {HANDLED} We delete the audio afterwards. <PrivacyLink text="Who handles it?" /></p>
					<button class="ghost" onclick={() => (offering = false)}>No thanks</button>
					<button class="ghost" onclick={() => agree(true)}>Yes, ask</button>
				</div>
			{:else if help && !list}
				<div class="hint" aria-live="polite"><p>{lines[level]!.kind}</p><b lang={lines[level]!.es ? 'es' : 'en'}>{lines[level]!.text}</b>{#if level === 2}<p class="en">{help.better_en}</p>{/if}
					<div>{#if level < 2}<button onclick={() => level++}>{level ? 'Show it all' : 'Give me a start'}</button>{/if}<button onclick={() => (help = null)}>I’ve got it</button></div></div>
			{:else if !list && !journey && live?.started_at && them?.here && opener && !goals.length}
				<div class="hint"><p>One way to start</p><b lang="es">{mission.opener}</b><p class="en">{mission.opener_en}</p><div><button onclick={() => (opener = false)}>Got it</button></div></div>
			{/if}
			<p class="note" role="status">{slow || (call.weak ? 'Your connection is weak. If the picture drops, your voices come first.' : minutes <= 3 ? `This call ends in ${minutes > 1 ? `${minutes} minutes` : 'a minute'}. You can start another.` : live?.started_at && !call.theirMic ? `${them?.name} is muted` : '')}</p>
			<div class="ctl">
				<button aria-label="Mute" aria-pressed={!call.mic} disabled={changing} title={call.mic ? 'Mute' : 'Unmute'} onclick={() => switchDevice('mic')}><Icon name={call.mic ? 'mic' : 'micoff'} /></button>
				{#if !invite.matched}<button aria-label="Turn camera off" aria-pressed={!call.cam} disabled={changing} title={call.cam ? 'Turn camera off' : 'Turn camera on'} onclick={() => switchDevice('camera')}><Icon name={call.cam ? 'cam' : 'camoff'} /></button>{/if}
				{#if live?.started_at}
				<button class="res" disabled={!live?.started_at || thinking} onclick={rescue}><Icon name="help" />{thinking ? 'Thinking' : 'Help me'}</button>
				{#if invite.matched}
				<button class="say" disabled={!them || reporting} title="End the call and never meet again" onclick={() => report('')}>Block</button>
				<button class="say" disabled={!them || reporting} onclick={() => { why = reportError = ''; safety?.showModal(); }}>Report</button>
				{:else}
				<button aria-label="Report or block" disabled={!them} onclick={() => { why = reportError = ''; safety?.showModal(); }}><Icon name="more" /></button>
				{/if}
				{/if}
				<button class="end" aria-label="Leave call" title={live?.started_at || invite.matched || invite.saved_for ? 'Leave call' : 'Cancel invitation'} data-cue="off" onclick={leave}><Icon name="leave" /></button>
			</div>
		</div>
	</div>
	<dialog bind:this={safety} aria-labelledby="wrong">
		<h2 id="wrong">Is something wrong?</h2><p>{them?.name} won’t be told what you choose. Both of these end the call, and you won’t be seated together again.</p>
		<label for="why">What happened?</label><textarea id="why" rows="3" maxlength="1000" bind:value={why}></textarea>
		{#if reportError}<p class="oops" role="alert">{reportError}</p>{/if}
		<button class="stop" disabled={reporting || !why.trim()} onclick={() => report(why)}>Report {them?.name}</button><button disabled={reporting} onclick={() => report('')}>Just block</button><button class="quiet" onclick={() => safety?.close()}>Go back</button>
	</dialog>
{/if}

<style>
	.ending { min-height: 100dvh; display: grid; place-items: center; color: var(--pale); font-weight: 550; animation: rise .28s var(--ease); }
	.before { min-height: 100dvh; display: grid; grid-template-rows: minmax(260px, 1fr) auto; }
	.mirror { position: relative; overflow: hidden; background: radial-gradient(ellipse at 50% 34%, #533424, #241d19 65%, #171311); }
	.mirror p { position: absolute; z-index: 2; left: 16px; top: 16px; padding: 6px 12px; border-radius: 12px; background: rgb(24 20 17 / .82); font-weight: 650; }
	video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0; transition: opacity .24s var(--ease); }
	video:global([data-ready]) { opacity: 1; }
	.mirror video, .selfcam video { transform: scaleX(-1); }
	video.off { visibility: hidden; }
	.set { display: grid; max-width: 570px; gap: 18px; padding: 24px 22px max(20px, env(safe-area-inset-bottom)); }
	.exit { position: absolute; z-index: 8; top: max(14px,env(safe-area-inset-top)); right: max(18px,env(safe-area-inset-right)); background: #1a1612cf; box-shadow: inset 0 0 0 1px #fff2; }
	.preflight { display: flex; gap: 10px; position: absolute; bottom: 20px; inset-inline: 0; justify-content: center; }
	.preflight .circle { width: 50px; height: 50px; background: #1a1612cf; box-shadow: inset 0 0 0 1px #fff2; }
	.preflight .circle[aria-pressed="true"] { background: var(--cream); color: var(--ink); }
	.preflight .ghost { background: #1a1612cf; box-shadow: inset 0 0 0 1px #fff2; }
	.set .check { align-items: start; }
	.set .check b { margin-bottom: 4px; }
	.set .check input { margin-top: 1px; }
	.set, .before { align-self: center; }
	.set { width: 100%; margin: auto; }
	.who { color: var(--lamp); font-weight: 600; }
	.who:empty { display: none; }
	.go { display: grid; gap: 10px; align-items: end; }
	.both { grid-template-columns: 1fr 1fr; }
	.both > :global(button) { min-height: 58px; padding-inline: 10px; }
	.both:has(:global(label)) { grid-template-columns: 1fr; }
	.both > :global(label) { width: 100%; }
	.first { justify-self: center; display: inline-flex; align-items: center; min-height: 44px; margin-top: -8px; padding: 0 16px; font-weight: 545; font-size: 16px; color: var(--pale); }
	@media (hover: hover) { .first:hover { color: var(--cream); } }

	.film { position: relative; height: 100dvh; overflow: hidden; background: radial-gradient(ellipse at 50% 34%, #533424, #241d19 65%, #171311); }
	.mid { position: absolute; z-index: 3; inset: 30% 18px auto; display: grid; gap: 12px; justify-items: center; text-align: center; }
	.card { max-width: 440px; margin: auto; padding: 24px 20px 20px; border-radius: 30px; background: rgb(24 20 17 / .92); }
	.initial { position: absolute; left: 50%; top: 42%; display: grid; place-items: center; width: min(46vw, 260px); aspect-ratio: 1; border-radius: 50%; transform: translate(-50%, -50%); background: var(--cream); color: var(--night); font-size: min(24vw, 136px); font-weight: 750; letter-spacing: -.04em; }
	.mid h2 { font-size: clamp(32px, 5vw, 52px); }
	.film .shade { background: linear-gradient(#0d0b09db, #110c09b8 calc(max(15px, env(safe-area-inset-top)) + 74px), transparent max(165px, 28%), transparent 50%, #100b09a6 96%); }
	.hud { text-shadow: 0 1px 8px #160c06; position: absolute; z-index: 6; inset: 0 0 auto; display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; padding: max(14px, env(safe-area-inset-top)) 18px; }
	.name > b { display: block; font-size: 19px; }
	.right { display: grid; justify-items: end; gap: 6px; }
	time { font-size: 18px; font-weight: 700; font-variant-numeric: tabular-nums; }
	.chip { display: flex; gap: 6px; align-items: center; min-height: 36px; padding: 0 12px 0 8px; border-radius: 12px; background: rgb(24 20 17 / .82); font-size: 15px; font-weight: 650; white-space: nowrap; }
	.chip :global(svg) { width: 20px; color: var(--coral); }
	.selfcam { position: absolute; z-index: 4; right: 16px; top: 108px; width: 104px; aspect-ratio: 3/4; overflow: hidden; border-radius: 20px; background: #211c19; box-shadow: 0 12px 30px rgb(0 0 0 / .35); }
	.selfcam span { position: absolute; inset: 0; display: grid; place-items: center; font-size: 14px; font-weight: 650; color: var(--pale); }
	.hud.entering { pointer-events: none; }
	.hud.entering .name, .hud.entering time { visibility: hidden; }
	.hud.entering .chip { pointer-events: auto; margin-top: 44px; }
	.selfcam {
		transition: width .48s var(--ease), right .48s var(--ease), top .48s var(--ease),
			aspect-ratio .48s var(--ease), border-radius .48s var(--ease);
	}
	.ringing .selfcam { top: 92px; right: var(--gutter); bottom: auto; width: clamp(75px, 15vw, 175px); aspect-ratio: 4/3; border-radius: 14px; box-shadow: inset 0 0 0 1px #fff2; }
	.ringing .selfcam span { font-size: 12px; }
	.ringing .low { pointer-events: none; }
	.ringing .ctl, .ringing .low button { pointer-events: auto; }
	.low { position: absolute; z-index: 5; inset: auto 0 0; display: grid; gap: 12px; justify-items: center; padding: 0 14px max(16px, env(safe-area-inset-bottom)); }
	.note:empty { display: none; }
	.note { min-height: 24px; text-align: center; font-weight: 600; text-shadow: 0 1px 8px #000; }
	.ask { display: grid; grid-template-columns: 1fr auto auto; animation: rise .28s var(--ease); align-items: center; font-size: 15px; gap: 10px; width: 100%; max-width: 560px; padding: 16px 18px; border-radius: 24px; background: rgb(24 20 17 / .94); }
	.ctl { display: flex; gap: 9px; padding: 8px; border-radius: 26px; background: rgb(24 20 17 / .88); }
	.ctl button { flex: none; display: grid; place-items: center; width: 54px; height: 54px; border-radius: 18px; transition: background .2s; }
	.ringing .ctl .res, .ringing .res + button {
		min-width: 0; overflow: hidden; animation: unfold .32s var(--ease);
	}
	@keyframes unfold {
		from { max-width: 0; padding-inline: 0; opacity: 0; }
		to { max-width: 150px; opacity: 1; }
	}
	.ctl button:hover:enabled { background: var(--rise); }
	.ctl [aria-pressed='true'] { background: var(--cream) !important; color: var(--night); }
	.ctl .res { display: flex; gap: 9px; justify-content: center; width: auto; padding: 0 18px; background: var(--lamp); color: #2a1406; font-weight: 700; white-space: nowrap; }
	.ctl .res:hover:enabled { background: #ffe0b0; }
	.ctl .say { width: auto; padding: 0 12px; font-size: 16px; font-weight: 650; }
	.ctl .end { background: var(--stop); }
	.ctl .end:hover { background: #b92c1c !important; }
	.ask .ghost { min-height: 44px; font-size: 15px; padding-inline: 12px; }
	/* Its own line, and tall, so a tap that misses it can't answer the question below. */
	.ask p :global(a) { display: flex; align-items: center; width: fit-content; min-height: 44px; margin-bottom: -6px; }
	.hint { width: 100%; max-width: 560px; padding: 20px; border-radius: 26px; background: var(--cream); color: var(--ink); animation: in .35s cubic-bezier(.2, 1, .3, 1); }
	@keyframes in { from { transform: translateY(24px); opacity: 0; } }
	.hint p { font-weight: 650; color: #685a4a; }
	.hint b { display: block; margin: 3px 0 12px; font-size: clamp(27px, 3vw, 38px); line-height: 1.08; letter-spacing: -.03em; }
	.hint .en { margin: -6px 0 14px; }
	.hint div { display: flex; flex-wrap: wrap; gap: 8px; }
	.hint button { flex: 1; min-height: 52px; padding: 0 16px; border-radius: 16px; background: var(--night); color: var(--cream); font-weight: 700; }
	.hint button + button { background: #ecdfc6; color: var(--ink); }

	dialog { width: min(400px, calc(100vw - 32px)); padding: 24px; border: 0; border-radius: 28px; background: var(--cream); color: var(--ink); color-scheme: light; }
	dialog[open] { display: grid; gap: 10px; }
	dialog::backdrop { background: rgb(16 13 10 / .7); }
	dialog h2 { font-size: 28px; }
	dialog label { font-weight: 700; margin-top: 6px; }
	textarea { padding: 12px 14px; border: 2px solid #988b7e; border-radius: 16px; background: #fff; resize: vertical; }
	dialog button { min-height: 52px; border-radius: 16px; background: #ecdfc6; font-weight: 700; }
	dialog .stop { background: var(--stop); color: #fff; }
	dialog .quiet { background: none; }
	:is(dialog, .hint) :focus-visible { outline-color: var(--night); }

	@media (max-width: 899px) { .ctl { gap: 4px; padding: 7px; } .ctl button { width: 48px; } .ctl .res { padding: 0 13px; } }
	@media (min-width: 900px) {
		.before { grid-template: 1fr / 1.5fr minmax(420px, 1fr); gap: 12px; height: 100dvh; padding: 24px; }
		.mirror { border-radius: 34px; }
		.set { align-content: center; padding: 42px 32px; }
		.hud { padding: 24px 30px; }
		.name > b { font-size: 22px; }
		.selfcam { top: auto; bottom: 24px; right: 24px; width: clamp(200px, 19vw, 300px); aspect-ratio: 4/3; border-radius: 26px; }
		.low { padding-bottom: 24px; }
		/* Keep the local feed anchored as the chrome recedes. */
		.ringing .selfcam { top: auto; bottom: 24px; right: 24px; }
	}
	@media (max-width: 540px) {
		.ask { grid-template-columns: repeat(2, 1fr); gap: 8px; }
		.ask p { grid-column: span 2; }
	}
	@media (max-width: 480px) {
		.ask { padding: 12px 14px; border-radius: 18px; font-size: 14px; }
		.ctl { width: 100%; max-width: 365px; justify-content: space-between; gap: 3px; transition: max-width .32s var(--ease); }
		.ctl button { width: 44px; }
		.ctl .res { gap: 6px; padding: 0 10px; }
		.ringing .ctl:not(:has(.res)) { max-width: 166px; }
		.low { padding-inline: 12px; }
	}
	@media (max-width: 350px) {
		.both > :global(button) { gap: 6px; padding-inline: 6px; font-size: 15px; }
		.ctl .res :global(svg) { display: none; }
		.ctl .say { padding: 0 6px; font-size: 14px; }
		.ctl button { height: 46px; }
		.low { padding-inline: 8px; }
	}
	@media (max-height: 670px) and (max-width: 899px) {
		.before { grid-template-rows: minmax(187px, 1fr) auto; }
		.before .initial { width: 106px; font-size: 56px; top: 34%; }
		.preflight { bottom: 12px; }
		.preflight .circle { width: 44px; height: 44px; }
		.set { padding: 18px; gap: 10px; }
		.set .check { font-size: 14px; padding: 12px; }
		.set .check span { font-size: 14px; }
		.hint { padding: 12px 14px; border-radius: 18px; }
		.hint b { font-size: 22px; }
		.hint button { min-height: 44px; font-size: 15px; }
		.hint .en { font-size: 15px; }
		.low { gap: 8px; padding-bottom: 9px; }
		.selfcam { width: 80px; top: 97px; }
	}
	@media (max-height: 510px) and (min-width: 540px) {
		.before { grid-template: 1fr / 1fr 1.3fr; }
		.set { padding-top: 62px; }
		.before .cta { min-height: 45px; }
		.before .initial { width: 128px; font-size: 72px; }
		.low { padding: 0 14px 10px; }
		.ringing .low { justify-items: end; }
		.selfcam, .ringing .selfcam { top: 82px; right: 14px; width: 84px; aspect-ratio: 4/3; }
		.low .hint, .low .ask { max-width: min(74%,520px); }
		.hud { padding-top: 10px; }
		.hint b { font-size: 20px; }
		.hint { font-size: 14px; }
		.ctl button { height: 44px; }
	}
</style>
