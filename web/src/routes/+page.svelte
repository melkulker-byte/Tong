<script lang="ts">
	import Icon from '#lib/Icon.svelte';
	import { scene } from '#lib/scene.ts';
	import { store } from '#lib/store.svelte.ts';
	import { count } from '#lib/time.ts';

	const now = Date.now();
	const due = $derived(store.moments.filter((m) => !m.closed_at && m.review.due_at <= now));
	const last = $derived(store.recaps[0]);
	const minutes = $derived(Math.round((store.me?.spoken_ms ?? 0) / 60_000));
	const nights = $derived(store.me?.week.filter(Boolean).length ?? 0);
</script>

<svelte:head><title>Tong</title></svelte:head>

<div class="home">
	<svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">{@html scene}</svg>
	<h1>There’s a seat free</h1>
	<div class="panel">
		<a class="cta" href="/invite"><Icon name="cam" />Invite a friend</a>
		<a class="row" href="/practice">
			{#if due[0]}<span><b>Go back to that moment</b>{due[0].goal}</span>
			{:else}<span><b>Practice on your own</b>Reply to someone, no signal needed</span>{/if}
			<Icon name="arrow" />
		</a>
		{#if last}
			<a class="row" href="/talks/{last.call_id}">
				<span><b>Your talk with {last.partner}</b>{last.status === 'working' ? 'Your recap is on its way' : last.fixes.length ? `${count(last.fixes.length, 'moment')} worth another look` : last.mission}</span>
				<Icon name="arrow" />
			</a>
		{/if}
		{#if store.me && nights}
			<div class="row">
				<span><b>{minutes ? `${count(minutes, 'minute')} spoken` : 'Your week'}</b>{count(nights, 'day')} this week</span>
				<div class="lights" aria-hidden="true">{#each store.me.week as on, i (i)}<i class={{ on }}></i>{/each}</div>
			</div>
		{/if}
	</div>
</div>

<style>
	.home { position: relative; min-height: 100dvh; display: flex; flex-direction: column; justify-content: flex-end; overflow: hidden; }
	svg:not(:global(a svg)) { position: absolute; inset: 0 0 auto; width: 100%; height: max(66dvh, 520px); }
	h1 { position: absolute; z-index: 4; left: 22px; right: 22px; top: 80px; font-size: clamp(44px, 12.5vw, 58px); }
	.panel { position: relative; z-index: 5; display: grid; gap: 10px; margin-top: max(57dvh, 460px); padding: 12px 14px 88px; background: linear-gradient(transparent, var(--night) 90px); }
	.cta { min-height: 68px; font-size: 21px; }
	.lights { display: flex; gap: 6px; }
	.lights i { width: 11px; height: 26px; border-radius: 4px; background: #27606a; }
	.lights .on { background: var(--lamp); }
	.home :global(.steam path) { animation: steam 3.5s ease-in-out infinite alternate; }
	.home :global(.steam path + path) { animation-delay: -1.5s; }
	.home :global(.seat) { animation: glow 1.9s ease-in-out infinite alternate; }
	@keyframes steam { from { transform: translateY(4px); opacity: .45; } to { transform: translateY(-5px); opacity: 1; } }
	@keyframes glow { from { opacity: .25; } to { opacity: 1; } }
	@media (min-width: 900px) {
		.home { height: 100dvh; min-height: 660px; }
		svg:not(:global(a svg)) { height: 100%; }
		h1 { left: 0; right: 0; text-align: center; top: 104px; font-size: clamp(60px, 7vw, 108px); }
		.panel { margin: 0; grid-template-columns: repeat(auto-fit, minmax(270px, 1fr)); padding: 80px 28px 28px; gap: 12px; background: linear-gradient(transparent, var(--night) 92%); }
		.cta, .row { min-height: 88px; }
	}
</style>
