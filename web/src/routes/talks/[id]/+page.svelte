<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import Icon from '#lib/Icon.svelte';
	import Person from '#lib/Person.svelte';
	import { api, ApiError } from '#lib/api.ts';
	import { store, sync } from '#lib/store.svelte.ts';
	import { clock, spread } from '#lib/time.ts';
	import type { Fix } from '#lib/types/Fix.ts';
	import type { Recap } from '#lib/types/Recap.ts';

	const id = page.params.id;
	let r = $state<Recap | null>(store.recaps.find((x) => x.call_id === id) ?? null);
	let picked = $state(0), oops = $state('');
	const fix = $derived(r?.fixes[picked]);
	const tag = (f: Fix) => (f.kind === 'stuck' ? 'You asked for help' : 'Small slip');
	const spots = $derived(r ? spread(r.fixes.map((f) => (f.at / Math.max(1, r!.length_ms)) * 100)) : []);
	const title = $derived(!r ? 'Your talk' : r.fixes.length === 1 ? 'One moment worth another look' : r.fixes.length ? `${['', '', 'Two', 'Three'][r.fixes.length] ?? r.fixes.length} moments worth another look` : r.status === 'working' ? 'Writing your recap' : r.status === 'ready' ? 'Nothing to fix' : 'You made it through');

	onMount(() => {
		let timer: ReturnType<typeof setTimeout>, stop = false;
		const look = async () => {
			try { r = await api<Recap>('GET', `/recaps/${id}`); oops = ''; if (r.status !== 'working') return void sync(); }
			catch (e) { if (e instanceof ApiError && e.status && e.status < 500) return void (oops = e.message); if (!r) oops = (e as Error).message; }
			if (!stop) timer = setTimeout(look, 2500);
		};
		look();
		return () => { stop = true; clearTimeout(timer); };
	});
</script>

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

{#if r && fix}
	<div class="recap">
		<h1>{title}</h1>
		<div class="frame">
			<Person who="you" /><div class="shade"></div>
			{#key picked}
				<div class="subs" aria-live="polite">
					{#if fix.said}<s lang="es">{fix.said}</s>{:else}<em>{fix.exercise.goal}</em>{/if}
					<b lang="es">{fix.exercise.better}</b><span>{fix.exercise.better_en}</span>
				</div>
			{/key}
		</div>
		<div class="scrub" style:--at={spots[picked]}><i></i>
			{#each r.fixes as f, i (f.moment_id)}<button style:--x={spots[i]} aria-pressed={i === picked} aria-label="{tag(f)}, at {clock(f.at)}" onclick={() => (picked = i)}></button>{/each}
		</div>
		<div class="side">
			<div class="list">
				<div class="chap">{#each r.fixes as f, i (f.moment_id)}<button class="row" aria-pressed={i === picked} onclick={() => (picked = i)}><span><b lang="es">{f.exercise.better}</b>{tag(f)}</span><time>{clock(f.at)}</time></button>{/each}</div>
				<p class="why"><b>{tag(fix)}, {clock(fix.at)}.</b> {fix.exercise.why}</p>
				{@render notes()}
				{#if r.turns.length}<details><summary>What you both said</summary>{#each r.turns as t (t.start + String(t.mine))}<p class={{ mine: t.mine }}><b>{t.mine ? 'You' : r.partner}</b> <span lang="es">{t.text}</span></p>{/each}</details>{/if}
			</div>
			<div class="acts"><a class="cta" href="/practice?m={fix.moment_id}">Practice this moment</a><a class="ghost" href="/invite">Talk to {r.partner} again</a></div>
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
			<a class="cta" href="/practice">Practice</a><a class="ghost" href="/invite">Talk to {r.partner} again</a>
		{:else if oops}<p class="oops" role="alert">{oops}</p><a class="cta" href="/talks">See your talks</a>
		{:else}<p>Loading</p>{/if}
	</div>
{/if}

<style>
	.recap { min-height: 100dvh; display: grid; grid-template-rows: auto minmax(300px, 1fr); gap: 16px; padding: 76px 14px 96px; }
	.recap h1 { padding: 0 6px; font-size: clamp(38px, 10.5vw, 50px); }
	.frame { position: relative; min-height: 330px; overflow: hidden; border-radius: 30px; background: #d9bd98; }
	.frame .subs { position: absolute; z-index: 3; inset: auto 18px 24px; margin: auto; }
	.frame s, .frame em { display: block; margin-bottom: 4px; font-size: 19px; font-style: normal; color: #f0e2cc; text-decoration-thickness: 2px; text-decoration-color: var(--coral); }
	.frame .subs b { animation: in .45s .2s both cubic-bezier(.2, 1, .3, 1); }
	@keyframes in { from { transform: translateY(24px); opacity: 0; } }
	.scrub { position: relative; height: 52px; margin: 0 26px; }
	.scrub::before, .scrub i { content: ''; position: absolute; left: -6px; right: -6px; top: 23px; height: 6px; border-radius: 9px; background: var(--rise); }
	.scrub i { right: auto; width: calc(var(--at) * 1% + 6px); background: var(--lamp); transition: width .5s cubic-bezier(.3, 1, .4, 1); }
	.scrub button { position: absolute; z-index: 2; left: calc(var(--x) * 1%); top: 0; width: 52px; height: 52px; margin-left: -26px; display: grid; place-items: center; }
	.scrub button::before { content: ''; width: 20px; height: 20px; border-radius: 50%; background: var(--cream); box-shadow: 0 0 0 5px var(--night); transition: transform .25s; }
	.scrub [aria-pressed='true'] { z-index: 3; }
	.scrub [aria-pressed='true']::before { transform: scale(1.5); background: var(--lamp); }
	.side, .list { display: contents; }
	.chap { display: grid; gap: 8px; }
	.chap time { color: var(--pale); font-variant-numeric: tabular-nums; font-weight: 650; }
	.chap [aria-pressed='true'] { background: var(--rise); box-shadow: inset 0 0 0 2px var(--lamp); }
	.recap p { color: var(--pale); padding: 0 6px; }
	.why b { color: var(--lamp); }
	.win { display: flex; gap: 10px; align-items: center; color: var(--cream) !important; }
	.win :global(svg) { color: var(--lamp); }
	details { padding: 14px 18px; border-radius: 20px; background: var(--deep); }
	summary { min-height: 30px; font-weight: 700; cursor: pointer; }
	details p { margin-top: 8px; color: var(--pale); }
	details .mine { color: var(--cream); }
	.acts { display: grid; gap: 8px; }
	@media (max-width: 899px) { .chap { display: none; } .recap details { order: 1; } }
	@media (min-width: 900px) {
		.recap { height: 100dvh; min-height: 680px; padding: 92px 28px 28px; grid-template: auto 1fr auto / 1.7fr minmax(360px, 1fr); gap: 14px 24px; }
		.recap h1 { grid-column: 1 / -1; font-size: clamp(44px, 4.6vw, 68px); }
		.frame { min-height: 0; border-radius: 34px; }
		.scrub { grid-row: 3; }
		.side { grid-area: 2 / 2 / 4 / 3; display: grid; grid-template-rows: 1fr auto; gap: 14px; min-height: 0; }
		.list { display: grid; align-content: start; gap: 14px; overflow-y: auto; }
		.chap .row { min-height: 84px; }
		.why b { display: none; }
	}
</style>
