<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { beforeNavigate, goto } from '$app/navigation';
	import { page } from '$app/state';
	import { createLocalAudioTrack, createLocalVideoTrack, VideoPresets, type LocalAudioTrack, type LocalVideoTrack } from 'livekit-client';
	import Hello from '#lib/Hello.svelte';
	import Icon from '#lib/Icon.svelte';
	import { api, ApiError } from '#lib/api.ts';
	import { Call } from '#lib/call.svelte.ts';
	import { missions } from '#lib/core.ts';
	import { scene } from '#lib/scene.ts';
	import { store, sync } from '#lib/store.svelte.ts';
	import { clock } from '#lib/time.ts';
	import type { Exercise } from '#lib/types/Exercise.ts';
	import type { Help } from '#lib/types/Help.ts';
	import type { Invite } from '#lib/types/Invite.ts';

	const code = page.params.code!;
	let invite = $state<Invite | null>(null), oops = $state(''), gone = $state(false);
	const mission = $derived(missions.find((m) => m.id === invite?.mission_id));

	/* before the call */
	let video = $state.raw<LocalVideoTrack | null>(null), audio = $state.raw<LocalAudioTrack | null>(null);
	let blocked = $state(''), looking = $state(false), record = $state(sessionStorage.getItem(`record-${code}`) === 'yes'), sitting = $state(false), shared = $state('');
	const link = `${location.origin}/booth/${code}`;
	/** Remembered for this call, so a refresh doesn't take back a yes and delete the recording. */
	function agree(yes: boolean) { record = yes; sessionStorage.setItem(`record-${code}`, yes ? 'yes' : 'no'); call?.record(yes); }

	/* during the call */
	let call = $state.raw<Call | null>(null);
	let time = $state(0), list = $state(false), opener = $state(true), wait = $state(0);
	let help = $state.raw<Exercise | null>(null), level = $state(0), thinking = $state(false), slow = $state('');
	let safety = $state<HTMLDialogElement>(), why = $state('');
	const live = $derived(call?.live);
	const them = $derived(call?.them);
	const goals = $derived(live?.goals ?? []);
	/** Whole minutes, so a screen reader doesn't count every second. */
	const minutes = $derived(live?.started_at && live.ends_at ? Math.ceil((live.ends_at - live.started_at - time) / 60_000) : 99);
	const lines = $derived(help ? [{ kind: 'Hint', text: help.hints[0]!, es: false }, { kind: 'Start with', text: help.hints[1]!, es: true }, { kind: 'Full line', text: help.better, es: true }] : []);

	async function look() {
		looking = true;
		blocked = '';
		// One at a time, so a broken camera doesn't take the microphone with it.
		try { audio ??= await createLocalAudioTrack({ echoCancellation: true, noiseSuppression: true, autoGainControl: true }); }
		catch (e) { blocked = (e as Error).name === 'NotAllowedError' ? 'Your browser is blocking the microphone. Allow it from the address bar, then try again.' : 'We can’t find a microphone. Plug one in, then try again.'; }
		try { video ??= await createLocalVideoTrack({ resolution: VideoPresets.h720.resolution }); } catch { /* voice alone is fine */ }
		looking = false;
	}
	async function sit() {
		sitting = true;
		oops = '';
		const c = new Call(code, store.me!.id);
		try {
			await c.join([audio, video].filter((t) => !!t), record);
			call = c;
			audio = video = null;
		} catch (e) {
			c.close();
			oops = e instanceof ApiError ? e.message : 'We couldn’t connect the call. Check your connection and try again.';
			sitting = false;
		}
	}
	async function share() {
		const text = `Practice Spanish with me on Tong: ${mission?.title}`;
		try {
			if (navigator.share && matchMedia('(pointer: coarse)').matches) { await navigator.share({ title: 'Tong', text, url: link }); return; }
			await navigator.clipboard.writeText(link);
			shared = 'Copied';
		} catch (e) { if ((e as Error).name !== 'AbortError') shared = 'Select the link and copy it'; }
	}
	async function rescue() {
		if (help) { level = Math.min(2, level + 1); return; }
		thinking = true;
		slow = '';
		try { help = (await api<Help>('POST', `/calls/${code}/help`)).exercise; level = 0; opener = false; }
		catch (e) { slow = (e as Error).message; setTimeout(() => (slow = ''), 4000); }
		thinking = false;
	}
	async function report(reason: string) {
		safety?.close();
		await api('POST', `/calls/${code}/report`, { reason }).catch((e) => (oops = (e as Error).message));
		call?.close();
	}

	// However the call ends, land on the recap. A call that never started goes home.
	$effect(() => {
		if (call?.state !== 'over') return;
		untrack(() => { const c = call!; void sync(); void goto(c.live?.started_at ? `/talks/${c.id}` : '/', { replace: true }); });
	});
	$effect(() => { if (store.me && invite?.open && !call) untrack(look); });
	beforeNavigate((nav) => {
		if (call && call.state !== 'over' && !nav.willUnload && !confirm('Leave the call? It ends for both of you.')) nav.cancel();
	});

	onMount(() => {
		api<Invite>('GET', `/calls/${code}`).then((i) => { invite = i; gone = !i.open; }).catch((e) => { if (e instanceof ApiError && e.status === 404) gone = true; else oops = (e as Error).message; });
		const t = setInterval(() => { time = call?.elapsed() ?? 0; wait = them && !them.here ? wait + 1 : 0; }, 1000);
		return () => { clearInterval(t); audio?.stop(); video?.stop(); if (call && call.state !== 'over') void call.leave(); };
	});
	const preview = (t: LocalVideoTrack) => (el: HTMLVideoElement) => { t.attach(el); return () => { t.detach(el); }; };
</script>

<svelte:head><title>{them ? `Talking with ${them.name}` : 'Your booth'} · Tong</title></svelte:head>

{#snippet sharing()}
	<p class="link">{link.replace(/^https?:\/\//, '')}</p>
	<button class="cta" onclick={share}><Icon name={shared === 'Copied' ? 'check' : 'share'} />{shared || 'Send the link'}</button>
{/snippet}

{#if gone}
	<div class="page"><h1>This booth is closed</h1><p>The call has ended, or someone else took the seat. Ask for a new link, or send your own.</p><a class="cta" href="/invite">Invite a friend</a><a class="ghost" href="/">Go home</a></div>
{:else if !invite || !mission}
	<div class="page"><h1>Finding your booth</h1>{#if oops}<p class="oops" role="alert">{oops}</p><button class="ghost" onclick={() => location.reload()}>Try again</button>{/if}</div>
{:else if !store.me}
	<div class="page"><Hello title="{invite.host} saved you a seat" button="Sit down" /><p>You’ll talk in Spanish, with help when you get stuck. No account needed.</p></div>
{:else if !call}
	<div class="before">
		<div class="mirror">
			{#if video}<video {@attach preview(video)} muted autoplay playsinline></video>{:else}<span class="initial" aria-hidden="true">{store.me.name[0]}</span><p>{looking ? 'Starting your camera' : 'Camera off'}</p>{/if}
		</div>
		<div class="set">
			<h1>{mission.title}</h1>
			<p>{invite.mine ? mission.brief : `With ${invite.host}. ${mission.brief}`}</p>
			{#if blocked}<p class="oops" role="alert">{blocked}</p><button class="ghost" onclick={look}>Try again</button>{/if}
			<label class="check"><input type="checkbox" checked={record} onchange={(e) => agree(e.currentTarget.checked)} /><span><b>Record our voices for a recap</b>Only if you both say yes. Services we rent turn it into text and don’t keep it. We delete the audio once the recap is written.</span></label>
			{#if oops}<p class="oops" role="alert">{oops}</p>{/if}
			<button class="cta" disabled={sitting || looking || !audio} onclick={sit}>{sitting ? 'Taking your seat' : 'Take your seat'}</button>
		</div>
	</div>
{:else}
	<div class="film">
		{#if live?.started_at}
			{#if them?.here}<span class="initial" aria-hidden="true">{them.name[0]}</span>{/if}
			<video class={['them', { off: !call.theirCam || !them?.here }]} {@attach call.theirs} autoplay playsinline muted></video>
			<div class="shade"></div>
			{#if !them?.here}<div class="mid card" role="status"><h2>{them?.name ?? 'Your friend'} dropped off</h2><p>We’ll hold the seat for a couple of minutes.</p></div>
			{:else if call.state === 'reconnecting'}<div class="mid card" role="status"><h2>Reconnecting</h2></div>{/if}
		{:else}
			<svg class="street" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">{@html scene}</svg><div class="shade"></div>
			<div class="mid up card"><h2 role="status">{invite.mine ? 'Save them a seat' : `Waiting for ${invite.host}`}</h2>{#if invite.mine}{@render sharing()}{/if}</div>
		{/if}

		<div class="hud">
			<div class="name"><b>{them?.name ?? mission.title}</b>
				<button class="goals" aria-expanded={list} onclick={() => (list = !list)}>{goals.length === mission.goals.length ? 'All three sorted' : mission.brief} <span>{goals.length} of {mission.goals.length}</span></button>
				{#if list}<ul>{#each mission.goals as g (g.id)}<li><button aria-pressed={goals.includes(g.id)} onclick={() => call!.goal(g.id, !goals.includes(g.id))}><i>{#if goals.includes(g.id)}<Icon name="check" />{/if}</i>{g.label}</button></li>{/each}</ul>{/if}
			</div>
			<div class="right">
				{#if live?.started_at}<time>{clock(time)}</time>{/if}
				{#if live?.recording}<button class="chip on" onclick={() => agree(false)} title="Stop recording and delete it"><Icon name="rec" />Recording</button>{/if}
			</div>
		</div>
		<div class="selfcam"><video class={{ off: !call.cam }} {@attach call.mine} muted autoplay playsinline></video>{#if !call.cam}<span>Camera off</span>{/if}</div>

		<div class="low">
			{#if call.needsTap}<button class="cta" onclick={call.hear}>Tap to hear {them?.name ?? 'the call'}</button>{/if}
			{#if live?.started_at && them?.record && !call.self?.record}
				<div class="ask"><p>{them.name} would like a recap. Record both voices? We delete the audio afterwards.</p><button class="ghost" onclick={() => agree(true)}>Yes, record</button></div>
			{/if}
			{#if help}
				<div class="hint" aria-live="polite"><p>{lines[level]!.kind}</p><b lang={lines[level]!.es ? 'es' : 'en'}>{lines[level]!.text}</b>{#if level === 2}<p class="en">{help.better_en}</p>{/if}
					<div>{#if level < 2}<button onclick={() => level++}>{level ? 'Show it all' : 'Give me a start'}</button>{/if}<button onclick={() => (help = null)}>I’ve got it</button></div></div>
			{:else if live?.started_at && opener && !goals.length}
				<div class="hint"><p>One way to start</p><b lang="es">{mission.opener}</b><p class="en">{mission.opener_en}</p><div><button onclick={() => (opener = false)}>Got it</button></div></div>
			{/if}
			<p class="note" role="status">{slow || (call.weak ? 'Your connection is weak. If the picture drops, your voices come first.' : minutes <= 3 ? `This call ends in ${minutes > 1 ? `${minutes} minutes` : 'a minute'}. You can start another.` : live?.started_at && !call.theirMic ? `${them?.name} is muted` : '')}</p>
			<div class="ctl">
				<button aria-label="Mute" aria-pressed={!call.mic} onclick={() => call!.setMic(!call!.mic)}><Icon name={call.mic ? 'mic' : 'micoff'} /></button>
				<button aria-label="Turn camera off" aria-pressed={!call.cam} onclick={() => call!.setCam(!call!.cam)}><Icon name={call.cam ? 'cam' : 'camoff'} /></button>
				<button class="res" disabled={!live?.started_at || thinking} onclick={rescue}><Icon name="help" />{thinking ? 'Thinking' : 'Help me'}</button>
				<button aria-label="Report or block" disabled={!them} onclick={() => { why = ''; safety?.showModal(); }}><Icon name="more" /></button>
				<button class="end" aria-label="Leave call" onclick={() => call!.leave()}><Icon name="leave" /></button>
			</div>
		</div>
	</div>
	<dialog bind:this={safety} aria-labelledby="wrong">
		<h2 id="wrong">Is something wrong?</h2><p>{them?.name} won’t be told what you choose. Both of these end the call, and you won’t be seated together again.</p>
		<label for="why">What happened?</label><textarea id="why" rows="3" maxlength="1000" bind:value={why}></textarea>
		<button class="stop" disabled={!why.trim()} onclick={() => report(why)}>Report {them?.name}</button><button onclick={() => report('')}>Just block</button><button class="quiet" onclick={() => safety?.close()}>Go back</button>
	</dialog>
{/if}

<style>
	.before { min-height: 100dvh; display: grid; grid-template-rows: minmax(260px, 1fr) auto; }
	.mirror { position: relative; overflow: hidden; background: #3f7b7c; }
	.mirror p { position: absolute; z-index: 2; left: 16px; bottom: 16px; padding: 6px 12px; border-radius: 12px; background: rgb(5 38 47 / .82); font-weight: 650; }
	video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
	.mirror video, .selfcam video { transform: scaleX(-1); }
	video.off { visibility: hidden; }
	.set { display: grid; gap: 14px; padding: 24px 16px max(20px, env(safe-area-inset-bottom)); }
	.set h1 { font-size: clamp(38px, 9vw, 60px); }
	.set > p:not(.oops) { color: var(--pale); }

	.film { position: relative; height: 100dvh; overflow: hidden; background: #3f7b7c; }
	.street { position: absolute; inset: 0; width: 100%; height: 100%; }
	.mid { position: absolute; z-index: 3; inset: 30% 18px auto; display: grid; gap: 12px; justify-items: center; text-align: center; }
	.mid.up { inset: 170px 18px auto; }
	.card { max-width: 440px; margin: auto; padding: 24px 20px 20px; border-radius: 30px; background: rgb(5 38 47 / .92); }
	.initial { position: absolute; left: 50%; top: 42%; display: grid; place-items: center; width: min(46vw, 260px); aspect-ratio: 1; border-radius: 50%; transform: translate(-50%, -50%); background: var(--cream); color: var(--night); font-size: min(24vw, 136px); font-weight: 750; letter-spacing: -.04em; }
	.mid h2 { font-size: clamp(32px, 5vw, 52px); }
	.link { max-width: 100%; color: var(--pale); overflow-wrap: anywhere; user-select: all; }
	.mid .cta { width: 100%; }
	.hud { position: absolute; z-index: 6; inset: 0 0 auto; display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; padding: max(14px, env(safe-area-inset-top)) 18px; }
	.name > b { display: block; font-size: 19px; }
	.goals { padding: 4px 0 8px; min-height: 34px; text-align: left; font-weight: 550; line-height: 1.3; color: #d9ece6; }
	.goals span { font-weight: 700; color: var(--lamp); white-space: nowrap; }
	.hud ul { display: grid; padding: 6px; border-radius: 20px; background: rgb(5 38 47 / .92); }
	.hud li button { display: flex; gap: 12px; align-items: center; width: 100%; min-height: 48px; padding: 0 16px 0 10px; border-radius: 14px; font-weight: 650; }
	.hud li button:hover { background: var(--rise); }
	.hud li i { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 9px; background: rgb(255 244 223 / .16); }
	.hud li [aria-pressed='true'] i { background: var(--lamp); color: #2a1406; }
	.hud li :global(svg) { width: 18px; height: 18px; }
	.right { display: grid; justify-items: end; gap: 6px; }
	time { font-size: 18px; font-weight: 700; font-variant-numeric: tabular-nums; }
	.chip { display: flex; gap: 6px; align-items: center; min-height: 36px; padding: 0 12px 0 8px; border-radius: 12px; background: rgb(5 38 47 / .82); font-size: 15px; font-weight: 650; }
	.chip :global(svg) { width: 20px; color: var(--coral); }
	.selfcam { position: absolute; z-index: 4; right: 16px; top: 108px; width: 104px; aspect-ratio: 3/4; overflow: hidden; border-radius: 20px; background: #0a3742; box-shadow: 0 12px 30px rgb(0 0 0 / .35); }
	.selfcam span { position: absolute; inset: 0; display: grid; place-items: center; font-size: 14px; font-weight: 650; color: var(--pale); }
	.low { position: absolute; z-index: 5; inset: auto 0 0; display: grid; gap: 12px; justify-items: center; padding: 0 14px max(16px, env(safe-area-inset-bottom)); }
	.note { min-height: 24px; text-align: center; font-weight: 600; text-shadow: 0 1px 8px #000; }
	.ask { display: grid; gap: 10px; width: 100%; max-width: 560px; padding: 16px 18px; border-radius: 24px; background: rgb(5 38 47 / .94); }
	.ctl { display: flex; gap: 9px; padding: 8px; border-radius: 26px; background: rgb(5 38 47 / .88); }
	.ctl button { display: grid; place-items: center; width: 54px; height: 54px; border-radius: 18px; transition: background .2s; }
	.ctl button:hover:enabled { background: var(--rise); }
	.ctl [aria-pressed='true'] { background: var(--cream) !important; color: var(--night); }
	.ctl .res { display: flex; gap: 9px; justify-content: center; width: auto; padding: 0 18px; background: var(--lamp); color: #2a1406; font-weight: 700; white-space: nowrap; }
	.ctl .res:hover:enabled { background: #ffe0b0; }
	.ctl .end { background: var(--stop); }
	.ctl .end:hover { background: #b92c1c !important; }
	.hint { width: 100%; max-width: 560px; padding: 20px; border-radius: 26px; background: var(--cream); color: var(--ink); animation: in .35s cubic-bezier(.2, 1, .3, 1); }
	@keyframes in { from { transform: translateY(24px); opacity: 0; } }
	.hint p { font-weight: 650; color: #4b5c5e; }
	.hint b { display: block; margin: 3px 0 12px; font-size: clamp(27px, 3vw, 38px); line-height: 1.08; letter-spacing: -.03em; }
	.hint .en { margin: -6px 0 14px; }
	.hint div { display: flex; flex-wrap: wrap; gap: 8px; }
	.hint button { flex: 1; min-height: 52px; padding: 0 16px; border-radius: 16px; background: var(--night); color: var(--cream); font-weight: 700; }
	.hint button + button { background: #ecdfc6; color: var(--ink); }

	dialog { width: min(400px, calc(100vw - 32px)); padding: 24px; border: 0; border-radius: 28px; background: var(--cream); color: var(--ink); color-scheme: light; }
	dialog[open] { display: grid; gap: 10px; }
	dialog::backdrop { background: rgb(3 24 30 / .7); }
	dialog h2 { font-size: 28px; }
	dialog label { font-weight: 700; margin-top: 6px; }
	textarea { padding: 12px 14px; border: 2px solid #8a9a97; border-radius: 16px; background: #fff; resize: vertical; }
	dialog button { min-height: 52px; border-radius: 16px; background: #ecdfc6; font-weight: 700; }
	dialog .stop { background: var(--stop); color: #fff; }
	dialog .quiet { background: none; }
	:is(dialog, .hint) :focus-visible { outline-color: var(--night); }

	@media (max-width: 899px) { .ctl { gap: 4px; padding: 7px; } .ctl button { width: 48px; } .ctl .res { padding: 0 13px; } .goals { max-width: 230px; } }
	@media (min-width: 900px) {
		.before { grid-template: 1fr / 1.5fr minmax(420px, 1fr); gap: 12px; height: 100dvh; padding: 24px; }
		.mirror { border-radius: 34px; }
		.set { align-content: center; padding: 32px; }
		.hud { padding: 24px 30px; }
		.name > b { font-size: 22px; }
		.selfcam { top: auto; bottom: 24px; right: 24px; width: clamp(200px, 19vw, 300px); aspect-ratio: 4/3; border-radius: 26px; }
		.low { padding-bottom: 24px; }
	}
</style>
