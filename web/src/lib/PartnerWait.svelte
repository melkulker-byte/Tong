<script lang="ts">
	// The diner while you look for a partner, and the few seconds in which you both decide.
	import { untrack } from 'svelte';
	import { Pause, Play } from '@lucide/svelte';
	import Flight from './diner/Flight.svelte';
	import Sound from './diner/Sound.svelte';
	import { cue } from './diner/audio.js';
	import { haptic } from './diner/haptics';
	import { missions } from './core.ts';
	import Icon from './Icon.svelte';
	import { partner } from './partner.svelte.ts';
	import { clock } from './time.ts';
	import type { Line } from './types/Line.ts';
	let { stop }: { stop: () => void } = $props();

	let ready = $state(false), paused = $state(false), phase = $state('approach'), now = $state(partner.now()), total = $state(1);
	const meet = $derived(partner.line?.t === 'meet' ? partner.line : null);
	const line = $derived(partner.line?.t === 'waiting' ? partner.line : null);
	const waited = $derived(line ? now - line.since : 0);
	const mission = $derived(missions.find((m) => m.id === meet?.mission_id));
	const left = (m: Extract<Line, { t: 'meet' }>) => Math.max(0, Math.ceil((m.until - now) / 1000));

	$effect(() => {
		const t = setInterval(() => (now = partner.now()), 200);
		return () => clearInterval(t);
	});
	// To the name rather than the button, so someone who was typing can't sit down by accident.
	const arrive = (el: HTMLElement) => untrack(() => {
		now = partner.now();
		total = Math.max(1, (meet?.until ?? now) - now);
		el.focus();
		cue('bell');
		haptic('match');
	});
</script>

<section aria-label="Find a partner" data-soundstage>
	<Flight live matched={false} bind:paused bind:ready bind:phase finish={() => {}} />
	<div class="vignette"></div>
	<div class="top">
		<span>Voice only</span>
		{#if ready}
			<button class="circle" aria-label={paused ? 'Resume animation' : 'Pause animation'} title={paused ? 'Resume animation' : 'Pause animation'} onclick={() => (paused = !paused)}>
				{#if paused}<Play fill="currentColor" />{:else}<Pause fill="currentColor" />{/if}
			</button>
		{/if}
		<Sound cinematic />
	</div>
	{#if meet}
		{#key meet.id}
			<div class="card">
				<h1 tabindex="-1" {@attach arrive}>{meet.sat ? `Waiting for ${meet.name}` : `Meet ${meet.name}`}</h1>
				{#if mission}<p><b>{mission.title}</b>{mission.brief}</p>{/if}
				<div class="time" aria-hidden="true" style:--left={Math.max(0, meet.until - now) / total}><i></i></div>
				<p class="vh" role="status">{meet.sat ? 'You’re sitting down.' : `You have ${Math.round(total / 1000)} seconds to decide.`}</p>
				{#if meet.sat}
					<p>If they don’t sit down, you go back to the front of the line.</p>
					<button class="ghost" onclick={partner.skip}>Skip</button>
				{:else}
					<div class="pick"><button class="ghost" onclick={partner.skip}>Skip</button><button class="cta" data-haptic="press" onclick={partner.sit}>Sit down<small aria-hidden="true">{left(meet)}</small></button></div>
					<p class="small">{meet.name} isn’t told if you skip. Nothing is recorded unless you both say yes.</p>
				{/if}
			</div>
		{/key}
	{:else}
		<div class="low">
			{#if line}<time>{clock(waited)}</time>{/if}
			<div role="status">
				<h1>{line?.next ? 'You’re next in line' : 'Looking for a partner'}</h1>
				{#if line?.next}<p>That didn’t work out, so you’re first for whoever comes next.</p>{/if}
			</div>
			{#if waited >= 30_000}
				<div class="else">
					<p>We keep looking while you do something else.</p>
					<a class="ghost" href="/invite"><Icon name="share" />Invite a friend</a><a class="ghost" href="/practice"><Icon name="practice" />Practice</a>
				</div>
			{/if}
			<button class="ghost" data-cue="off" onclick={stop}>Stop looking</button>
		</div>
	{/if}
</section>

<style>
	section { position: relative; isolation: isolate; height: 100dvh; min-height: 420px; overflow: hidden; }
	.vignette { position: absolute; inset: 0; background: linear-gradient(#100a06bb, transparent 22% 42%, #110a07a1 66%, #0e0a08fa 100%); pointer-events: none; }
	.top { position: absolute; inset: max(16px, env(safe-area-inset-top)) var(--gutter) auto; display: flex; align-items: center; gap: 8px; }
	.top span { flex: 1; font-size: 17px; font-weight: 600; }
	.top .circle, .top :global(.tone), .low .ghost { background: #161311bc; box-shadow: inset 0 0 0 1px var(--edge); }
	.top .circle :global(svg) { width: 18px; height: 18px; }
	.low { position: absolute; inset: auto var(--gutter) max(28px, env(safe-area-inset-bottom)); display: grid; justify-items: center; gap: 12px; text-align: center; }
	.low time { font-size: 18px; font-weight: 650; font-variant-numeric: tabular-nums; color: var(--lamp); }
	h1 { font-size: clamp(29px, min(7.8vw, 5.2svh), 44px); letter-spacing: -.035em; outline: none; }
	p { color: var(--pale); text-wrap: balance; }
	.low h1, .low p { text-shadow: 0 1px 12px #150903; }
	.low h1 + p { margin-top: 8px; }
	.low > .ghost { margin-top: 8px; }
	.else { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; width: min(100%, 408px); animation: rise .34s var(--ease); }
	.else p { grid-column: 1 / -1; }
	.else .ghost { padding-inline: 10px; }
	.card { position: absolute; inset: auto 16px max(24px, env(safe-area-inset-bottom)); display: grid; gap: 14px; max-width: 460px; margin: auto; padding: 24px 22px 20px; border-radius: 30px; background: rgb(24 20 17 / .95); box-shadow: inset 0 0 0 1px var(--edge); text-align: center; animation: rise .28s var(--ease); }
	.card h1 { font-size: clamp(34px, 9vw, 46px); }
	.card p b { display: block; color: var(--cream); font-size: 19px; }
	.card .small { font-size: 15px; }
	.time { height: 6px; overflow: hidden; border-radius: 6px; background: var(--rise); }
	.time i { display: block; height: 100%; border-radius: inherit; background: var(--lamp); transform-origin: left; transform: scaleX(var(--left)); transition: transform .2s linear; }
	.pick { display: grid; grid-template-columns: 1fr 1.6fr; gap: 10px; }
	.pick button { min-height: 58px; }
	.pick small { font-size: inherit; font-variant-numeric: tabular-nums; opacity: .62; min-width: 1.2em; }
	@media (min-width: 900px) { .card { bottom: 11svh; } .low { bottom: 6svh; } }
	@media (max-height: 510px) { .low { gap: 6px; bottom: 12px; } .card { gap: 8px; padding: 14px 18px; bottom: 10px; } .low h1, .card h1 { font-size: 25px; } .card .small { display: none; } .pick button { min-height: 46px; } }
</style>
