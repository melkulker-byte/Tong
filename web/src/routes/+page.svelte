<script module lang="ts">
	/** Home has had its first answers since the app opened. */
	let asked = false;
</script>

<script lang="ts">
	import { onMount } from 'svelte';
	import Icon from '#lib/Icon.svelte';
	import NextCard from '#lib/NextCard.svelte';
	import SeatCard from '#lib/SeatCard.svelte';
	import Night from '#lib/diner/Night.svelte';
	import Landmark from '#lib/diner/Landmark.svelte';
	import { nextThing } from '#lib/next.ts';
	import { partner } from '#lib/partner.svelte.ts';
	import { saved } from '#lib/saved.svelte.ts';
	import { store, sync } from '#lib/store.svelte.ts';
	import { count } from '#lib/time.ts';
	import type { Recap } from '#lib/types/Recap.ts';

	let now = $state(Date.now()), ready = $state(asked);
	onMount(() => {
		void partner.check();
		// A recap may have been finished since you left it.
		const news = !asked || store.recaps.some((r) => r.status === 'working') ? sync() : undefined;
		// The first time, wait for the answers, so a card doesn't change under your finger. A slow connection doesn't hold it up for long.
		void Promise.race([Promise.all([saved.check(), news]), new Promise((ok) => setTimeout(ok, 1500))]).then(() => { ready = asked = true; });
	});
	// Recaps and moments are saved on this device, so their cards work without signal. A seat needs signal, and hides without it.
	const next = $derived(nextThing({ seat: saved.seat, recaps: store.recaps, opened: store.opened, moments: store.moments }, now));
	const card = $derived(ready || next?.kind === 'seat' ? next : null);
	const last = $derived(next?.kind === 'recap' && next.recap === store.recaps[0] ? undefined : store.recaps[0]);
	const about = (r: Recap) => r.again?.both ? 'You both want to talk again' : r.status === 'working' ? 'Your recap is on its way' : r.fixes.length ? `${count(r.fixes.length, 'moment')} worth another look` : r.mission;
	const minutes = $derived(Math.round((store.me?.spoken_ms ?? 0) / 60_000));
	const nights = $derived(store.me?.week.filter(Boolean).length ?? 0);
</script>

<svelte:document onvisibilitychange={() => { if (!document.hidden) now = Date.now(); }} />
<div class={['home', { carded: card }]}>
	<Night />
	<div class="hello">
		<h1>There’s a seat free</h1>
		<p>Speak Spanish with a friend. <span>Get hints as you go.</span></p>
	</div>
	<Landmark />
	<div class="panel">
		{#if card}
			<div class="card">
				{#if card.kind === 'seat'}{#key card.seat.code}<SeatCard seat={card.seat} />{/key}
				{:else if card.kind === 'recap'}<NextCard title="Your recap with {card.recap.partner} is ready" about={about(card.recap)} href="/talks/{card.recap.call_id}" action="Open your recap" />
				{:else}<NextCard title="Go back to that moment" about={card.moment.goal} href="/practice?m={card.moment.id}" action="Practice this moment" />{/if}
			</div>
		{/if}
		<div class={['actions', { pair: partner.open }]}>
			{#if partner.open}<a class="cta" href="/partner" data-haptic="press"><Icon name="mic" />Find a partner</a>{/if}
			<a class="cta" href="/invite" data-haptic="press"><Icon name="cam" />Invite a friend</a>
			<a class="ghost" href="/practice" data-haptic="step"><Icon name="practice" />Practice on your own</a>
		</div>
		<a class="try" href="/demo?match" data-cue="press"><Icon name="play" />Try a demo</a>
	</div>
</div>
{#if last || nights}
	<section class="recent" aria-label="Your week">
		{#if last}
			<a class="row" href="/talks/{last.call_id}">
				<span><b>Your talk with {last.partner}</b>{about(last)}</span>
				<Icon name="arrow" />
			</a>
		{/if}
		{#if store.me && nights}
			<a class="row" href="/you">
				<span><b>{minutes ? `${count(minutes, 'minute')} spoken` : 'Your week'}</b>{count(nights, 'day')} this week</span>
				<div class="lights" aria-hidden="true">{#each store.me.week as on, i (i)}<i class={{ on }}></i>{/each}</div>
			</a>
		{/if}
	</section>
{/if}

<style>
	.home {
		position: relative; isolation: isolate; overflow: clip;
		height: max(520px, 100svh); display: grid;
		grid-template-rows: auto minmax(0, 1fr) auto;
		padding: calc(var(--bar) + clamp(18px, 4.8svh, 65px)) 0 calc(var(--tabs) + clamp(12px, 4.6svh, 64px));
		background: #100f0e;
	}
	.hello, .panel { position: relative; text-align: center; z-index: 1; padding: 0 var(--gutter); }
	h1 { font-size: clamp(48px, min(6.05vw, 8.6svh), 92px); color: var(--cream); letter-spacing: -.039em; }
	.hello p { color: var(--pale); text-wrap: balance; margin: 12px auto 0; line-height: 1.32; font-size: clamp(17px, 1.45vw, 20px); letter-spacing: -.012em; }
	.panel { display: grid; justify-items: center; gap: 11px; }
	.actions { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; width: min(100%, 550px); }
	.actions a { min-height: 61px; font-size: 18px; }
	.card { width: min(100%, 550px); }
	.actions .ghost { background: #2a2723; }
	.pair .ghost { grid-column: 1 / -1; }
	.try { display: inline-flex; align-items: center; gap: 6px; padding: 0 16px; min-height: 44px; font-weight: 545; font-size: 16px; color: var(--pale); }
	.try :global(svg) { width: 17px; height: 17px; }
	.recent { max-width: 580px; margin: 0 auto; padding: 12px 18px calc(44px + var(--tabs)); }
	.lights { display: flex; gap: 5px; }
	.lights i { width: 9px; height: 21px; border-radius: 4px; background: var(--rise); }
	.lights .on { background: var(--lamp); }
	@media (hover: hover) {
		.try:hover { color: var(--cream); }
		.actions .ghost:hover { background: #38342e; }
	}
	@media (max-width: 740px), (max-aspect-ratio: 4/5) {
		.home { padding: calc(var(--bar) + clamp(13px, 6.5svh, 80px)) 0 calc(var(--tabs) + clamp(9px, 2.1svh, 24px)); }
		h1 { font-size: clamp(33px, 10.3vw, 58px); }
		.hello p { font-size: clamp(16px, 4.35vw, 19px); max-width: 32ch; margin-top: 11px; }
		.hello p span { display: block; }
		.actions { width: min(100%, 408px); grid-template-columns: 1fr; gap: 10px; }
		.actions.pair { grid-template-columns: 1fr 1fr; }
		.pair .cta { padding-inline: 8px; gap: 8px; }
		.panel { gap: 8px; }
		.actions a { min-height: 55px; font-size: 17px; }
		.panel { padding-inline: max(22px, 6vw); }
		.try { font-size: 15px; }
	}
	@media (max-height: 690px) {
		.home { padding-block: calc(var(--bar) + 14px) calc(var(--tabs) + 4px); }
		.hello p { font-size: 16px; margin-top: 7px; }
		/* Leaves the diner some room. */
		.carded .hello p { display: none; }
		.card { margin-bottom: 7px; }
		.actions a { min-height: 49px; }
		.actions { gap: 8px; }
		.panel { gap: 1px; }
	}
	@media (max-width: 350px) { .pair .cta { font-size: 15px; gap: 5px; } .pair .cta :global(svg) { width: 18px; } }
	@media (max-height: 500px) and (min-width: 540px) {
		.home { grid-template-columns: 1fr 1fr; grid-template-rows: auto auto; min-height: max(312px, 100svh); height: auto; align-content: center; padding: calc(var(--bar) + 8px) var(--gutter) calc(var(--tabs) + 2px); }
		.hello, .panel { grid-column: 2; padding: 0; }
		h1 { font-size: clamp(29px, 5.2vw, 34px); }
		.hello p { display: none; }
		.panel { margin-top: 13px; }
		.actions { grid-template-columns: 1fr; max-width: 265px; }
		.actions a { min-height: 45px; }
		.home :global(.frame) { grid-area: 1 / 1 / 3 / 2; }
	}
</style>
