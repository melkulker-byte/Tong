<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import Again from '#lib/Again.svelte';
	import Icon from '#lib/Icon.svelte';
	import Listen from '#lib/Listen.svelte';
	import Person from '#lib/Person.svelte';
	import SaveSeat from '#lib/SaveSeat.svelte';
	import { api, ApiError } from '#lib/api.ts';
	import { opened, store, sync } from '#lib/store.svelte.ts';
	import { clock, spread } from '#lib/time.ts';
	import type { Fix } from '#lib/types/Fix.ts';
	import type { Recap } from '#lib/types/Recap.ts';

	const id = page.params.id;
	let r = $state<Recap | null>(store.recaps.find((x) => x.call_id === id) ?? null);
	let picked = $state(0), width = $state(0), oops = $state('');
	function scrub(e: KeyboardEvent, index: number) {
		if (!r) return;
		const last = r.fixes.length - 1;
		const move = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: last }[e.key];
		if (move === undefined) return;
		e.preventDefault();
		const group = (e.currentTarget as HTMLButtonElement).parentElement;
		const target = group?.querySelectorAll('button')[Math.max(0, Math.min(move, last))];
		target?.focus();
		target?.click();
	}
	const fix = $derived(r?.fixes[picked]);
	const tag = (f: Fix) => (f.kind === 'stuck' ? 'You asked for help' : 'Small slip');
	const spots = $derived(r ? spread(r.fixes.map((f) => (f.at / Math.max(1, r!.length_ms)) * 100), width) : []);
	const title = $derived(!r ? 'Your talk' : r.fixes.length === 1 ? 'One moment worth another look' : r.fixes.length ? `${['', '', 'Two', 'Three'][r.fixes.length] ?? r.fixes.length} moments worth another look` : r.status === 'working' ? 'Writing your recap' : r.status === 'ready' ? 'Nothing to fix' : 'You made it through');

	/** It can finish while the page is in the background, and then you haven't seen it yet. */
	const seen = () => { if (r && r.status !== 'working' && !document.hidden) opened(r.call_id); };
	onMount(() => {
		seen();
		let timer: ReturnType<typeof setTimeout>, stop = false;
		const look = async () => {
			try {
				const fresh = await api<Recap>('GET', `/recaps/${id}`);
				if (stop) return;
				// A correction can arrive before the sentence still being read.
				// Keep the active sentence and the practice link together.
				const current = r?.fixes[picked]?.moment_id;
				picked = Math.max(0, fresh.fixes.findIndex((f) => f.moment_id === current));
				r = fresh;
				oops = '';
				seen();
				if (r.status !== 'working') return void sync();
			}
			catch (e) { if (e instanceof ApiError && e.status && e.status < 500) return void (oops = e.message); if (!r) oops = (e as Error).message; }
			if (!stop) timer = setTimeout(look, 2500);
		};
		look();
		return () => { stop = true; clearTimeout(timer); };
	});
</script>

<svelte:document onvisibilitychange={seen} />
<svelte:head><title>{title} · Tong</title></svelte:head>

{#snippet notes()}
	{#if r}
		{#each r.closed as c (c)}<p class="win"><Icon name="check" /><span>You said <b lang="es">{c}</b> with no help this time.</span></p>{/each}
		{#if r.status === 'working'}<p aria-live="polite">Listening back. This takes about a minute, and you can leave this page.</p>
		{:else if r.status === 'help_only' && r.turns.length}<p>We wrote down what you both said, but nothing has checked it for slips.</p>
		{:else if r.status === 'help_only'}<p>This call wasn’t recorded, so {r.fixes.length ? 'these are the moments you asked for help' : 'there’s nothing to look back at'}. Say yes to recording next time to see small slips too.</p>
		{:else if r.status === 'failed'}<p>We couldn’t listen back to this call.{r.fixes.length ? ' The moments you asked for help are still here.' : ''}</p>{/if}
	{/if}
{/snippet}

{#snippet more()}
	{#if r?.again}<Again call={r.call_id} partner={r.partner} bind:again={r.again} />
	{:else if r}<SaveSeat call={r.call_id} partner={r.partner} />{/if}
{/snippet}

{#if r && fix}
	<div class="recap">
		<h1>{title}</h1>
		<div class="frame">
			<Person who="you" /><div class="shade"></div>
			{#key fix.moment_id}
				<Listen text={fix.exercise.better} />
				<div class="subs" aria-live="polite">
					{#if fix.said}<s lang="es">{fix.said}</s>{:else}<em>{fix.exercise.goal}</em>{/if}
					<b lang="es">{fix.exercise.better}</b><span>{fix.exercise.better_en}</span>
				</div>
			{/key}
		</div>
		<div class="scrub" role="group" aria-label="Conversation timeline">
			<div class="track" bind:clientWidth={width} style:--at={spots[picked]} style:min-width={(r.fixes.length - 1) * 44 + 'px'}><i></i>
			{#each r.fixes as f, i (f.moment_id)}<button style:--x={spots[i]} onkeydown={(e) => scrub(e, i)} aria-pressed={i === picked} aria-label="{tag(f)}, at {clock(f.at)}" onclick={() => (picked = i)}></button>{/each}
			</div>
		</div>
		<div class="side">
			<div class="list">
				<div class="chap">{#each r.fixes as f, i (f.moment_id)}<button class="row" aria-pressed={i === picked} onclick={() => (picked = i)}><span><b lang="es">{f.exercise.better}</b>{tag(f)}</span><time>{clock(f.at)}</time></button>{/each}</div>
				<p class="why"><b>{tag(fix)}, {clock(fix.at)}.</b> {fix.exercise.why}</p>
				{@render notes()}
				{#if r.turns.length}<details><summary>What you both said</summary>{#each r.turns as t (t.start + String(t.mine))}<p class={{ mine: t.mine }}><b>{t.mine ? 'You' : r.partner}</b> <span lang="es">{t.text}</span></p>{/each}</details>{/if}
			</div>
			<div class="acts">{#if r.again}{@render more()}{/if}<a class="cta" href="/practice?m={fix.moment_id}">Practice this moment</a>{#if !r.again}{@render more()}{/if}</div>
		</div>
	</div>
{:else}
	<div class="page">
		<h1>{title}</h1>
		{#if r}
			<p>{r.mission} with {r.partner}, {clock(r.length_ms)}</p>
			{@render notes()}
			{#if r.status === 'ready'}<p>We listened back and didn’t hear a mistake we’re sure about.</p>{/if}
			{#if r.turns.length}<details open><summary>What you both said</summary>{#each r.turns as t (t.start + String(t.mine))}<p class={{ mine: t.mine }}><b>{t.mine ? 'You' : r.partner}</b> <span lang="es">{t.text}</span></p>{/each}</details>{/if}
			<a class="cta" href="/practice">Practice</a>{@render more()}
		{:else if oops}<p class="oops" role="alert">{oops}</p><a class="cta" href="/talks">See your talks</a>
		{:else}<p>Loading</p>{/if}
	</div>
{/if}

<style>
	.recap { min-height: 100dvh; display: grid; grid-template-rows: auto minmax(300px, 1fr); gap: 16px; padding: calc(var(--bar) + 16px) 16px calc(var(--tabs) + 24px); }
	.recap h1 { padding: 0 6px; font-size: clamp(38px, 10.5vw, 50px); }
	.frame { position: relative; min-height: 330px; overflow: hidden; border-radius: 30px; background: #432519; }
	.frame .subs { position: absolute; z-index: 3; inset: auto 18px 24px; margin: auto; text-shadow: 0 1px 5px #100a08a6; }
	/* Keep the correction legible over the seat rail, even when it wraps. */
	.frame .subs::before {
		content: ''; position: absolute; z-index: -1; inset: -42px -24px -26px; pointer-events: none;
		background: linear-gradient(transparent, #100b0894 33%, #100b0830);
	}
	.frame s, .frame em { display: block; margin-bottom: 4px; font-size: 19px; font-style: normal; color: #f0e2cc; text-decoration-thickness: 2px; text-decoration-color: var(--coral); }
	.frame .subs b { animation: in .32s both cubic-bezier(.2, 1, .3, 1); }
	@keyframes in { from { transform: translateY(24px); opacity: 0; } }
	.scrub { overflow-x: auto; scrollbar-width: thin; padding: 0 26px; }
	.track { position: relative; height: 52px; }
	.track::before, .scrub i { content: ''; position: absolute; left: -6px; right: -6px; top: 23px; height: 6px; border-radius: 9px; background: var(--rise); }
	.scrub i { right: auto; width: calc(var(--at) * 1% + 6px); background: var(--lamp); transition: width .5s cubic-bezier(.3, 1, .4, 1); }
	.scrub button { position: absolute; z-index: 2; left: calc(var(--x) * 1%); top: 4px; width: 44px; height: 44px; margin-left: -22px; border-radius: 50%; display: grid; place-items: center; }
	.scrub button:focus-visible { outline-offset: -1px; }
	.scrub button::before { content: ''; width: 20px; height: 20px; border-radius: 50%; background: var(--cream); box-shadow: 0 0 0 5px var(--night); transition: transform .25s; }
	.scrub [aria-pressed='true'] { z-index: 3; }
	.scrub [aria-pressed='true']::before { transform: scale(1.5); background: var(--lamp); }
	.side, .list { display: contents; }
	.chap { display: grid; gap: 8px; }
	.chap time { color: var(--pale); font-variant-numeric: tabular-nums; font-weight: 650; }
	.chap button.row { border: 0; border-radius: 17px; padding: 14px 16px; }
	.chap [aria-pressed='true'] { background: var(--deep); box-shadow: inset 0 0 0 1px #ffd39960; }
	.chap [aria-pressed='true'] time { color: var(--lamp); }
	.recap p { color: var(--pale); padding: 0 6px; }
	.why b { color: var(--lamp); }
	.win { display: flex; gap: 10px; align-items: center; color: var(--cream) !important; }
	.win :global(svg) { color: var(--lamp); }
	details { padding: 14px 18px; border-radius: 20px; background: var(--deep); }
	summary { min-height: 30px; font-weight: 700; cursor: pointer; }
	details p { margin-top: 8px; color: var(--pale); }
	details .mine { color: var(--cream); }
	.acts { display: grid; gap: 8px; }
	@media (max-width: 899px) {
		.chap { display: none; }
		.recap details { order: 1; }
		.recap { gap: 11px; max-width: 590px; margin: auto; grid-template-rows: auto minmax(232px, 1fr); }
		.frame { min-height: 252px; border-radius: 23px; }
		.recap h1 { font-size: clamp(32px, 8.8vw, 44px); }
		.scrub { min-height: 52px; }
	}
	@media (max-height: 660px) and (max-width: 899px) {
		.recap h1 { font-size: 28px; }
		.frame { min-height: 200px; }
		.recap { grid-template-rows: auto minmax(200px, 1fr); padding-top: calc(var(--bar) + 8px); }
		.subs b { font-size: 23px; }
		.subs span, .frame s, .frame em { font-size: 16px; }
		.frame .subs { bottom: 12px; }
	}
	@media (min-width: 900px) {
		.recap { height: 100dvh; min-height: 680px; padding: calc(var(--bar) + 12px) 28px 28px; grid-template: auto 1fr auto / 1.7fr minmax(360px, 1fr); gap: 14px 24px; }
		.recap h1 { grid-column: 1 / -1; font-size: clamp(41px, 4.05vw, 62px); }
		.frame { min-height: 0; border-radius: 34px; }
		.scrub { grid-row: 3; }
		.side { grid-area: 2 / 2 / 4 / 3; display: grid; grid-template-rows: 1fr auto; gap: 14px; min-height: 0; }
		.list { display: grid; align-content: start; gap: 14px; overflow-y: auto; }
		.chap .row { min-height: 84px; }
		.why b { display: none; }
	}
</style>
