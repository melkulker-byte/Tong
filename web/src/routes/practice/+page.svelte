<script lang="ts">
	import { page } from '$app/state';
	import Icon from '#lib/Icon.svelte';
	import Person from '#lib/Person.svelte';
	import { grade, situations } from '#lib/core.ts';
	import { knew, miss, review, store, sync } from '#lib/store.svelte.ts';
	import { when } from '#lib/time.ts';
	import type { Exercise } from '#lib/types/Exercise.ts';
	import type { Moment } from '#lib/types/Moment.ts';

	type Card = { x: Exercise; moment?: Moment; situation?: string };
	const ROUND = 5;

	/** What's due first, then something new. A link from a recap goes to the front. */
	function deal(): Card[] {
		const now = Date.now(), first = page.url.searchParams.get('m');
		const open = store.moments.filter((m) => m.id === first || (!m.closed_at && m.review.due_at <= now));
		open.sort((a, b) => +(b.id === first) - +(a.id === first) || b.review.misses - a.review.misses || a.review.due_at - b.review.due_at);
		const met = new Set([...store.known, ...store.moments.map((m) => m.situation_id)]);
		const fresh = situations.filter((s) => !met.has(s.id));
		return [...open.map((m) => ({ x: m, moment: m })), ...fresh.map((s) => ({ x: s, situation: s.id }))].slice(0, ROUND);
	}

	let cards = $state.raw(deal()), i = $state(0);
	let typed = $state(''), say = $state(''), tips = $state(0);
	let step = $state<'ask' | 'compare' | 'done'>('ask');
	let field = $state<HTMLInputElement>(), next = $state<HTMLButtonElement>();
	const card = $derived(cards[i]);
	const waiting = $derived(store.moments.filter((m) => !m.closed_at).sort((a, b) => a.review.due_at - b.review.due_at));
	const closed = $derived(store.moments.filter((m) => m.closed_at));

	function finish(right: boolean, words: string) {
		const c = card!;
		const outcome = !right || tips > 2 ? 'missed' : tips ? 'with_help' : 'knew';
		let m: Moment | undefined;
		if (c.moment) m = review(c.moment, outcome);
		else if (outcome === 'knew') knew(c.situation!);
		else m = miss(c.situation!);
		say = m ? `${words} We’ll bring this back ${when(m.review.due_at).replace('now', 'soon')}.` : words;
		step = 'done';
		setTimeout(() => next?.focus({ preventScroll: true }));
	}
	function answer(e: SubmitEvent) {
		e.preventDefault();
		if (step !== 'ask') return;
		const g = grade(card!.x, typed);
		if (g.verdict === 'right' || g.verdict === 'close') return finish(true, g.say);
		say = g.say;
		if (g.verdict === 'different') step = 'compare';
		else field?.focus();
	}
	function tip() {
		const x = card!.x, line = [...x.hints.slice(0, 2), x.better][tips++];
		say = line ?? '';
		if (tips > 2) { finish(false, x.why); } else field?.focus();
	}
	function move() {
		i++; typed = ''; say = ''; tips = 0; step = 'ask';
		if (i >= cards.length) sync();
		else setTimeout(() => field?.focus({ preventScroll: true }));
	}
	function again() { cards = deal(); i = 0; }
</script>

<svelte:head><title>Practice · Tong</title></svelte:head>

{#if card}
	<div class={['solo', { done: step === 'done' }]}>
		<div class="still">
			<Person who="theo" still={step !== 'done'} />
			<div class="shade"></div><span class="paused"></span>
			<div class="subs">
				{#if step !== 'ask'}<b lang="es">{card.x.better}</b><span>{card.x.better_en}</span>
				{:else if card.x.cue}<b lang="es">{card.x.cue}</b><span>{card.x.cue_en}</span>
				{:else}<span>{card.x.scene}</span>{/if}
			</div>
		</div>
		<form class="reply" onsubmit={answer}>
			<p class="where">{i + 1} of {cards.length}<span>. {card.x.scene}</span></p>
			<h1>{card.x.goal}</h1>
			<div class="field">
				<label class="vh" for="reply">Your reply in Spanish</label>
				<input id="reply" lang="es" autocomplete="off" autocapitalize="sentences" spellcheck="false" enterkeyhint="send" placeholder="Reply in Spanish" bind:this={field} bind:value={typed} readonly={step !== 'ask'} />
				<button aria-label="Send reply" disabled={step !== 'ask'}><Icon name="arrow" /></button>
			</div>
			<div class="under">
				<p aria-live="polite" lang={tips === 2 && step === 'ask' && say === card.x.hints[1] ? 'es' : undefined}>{say || 'Take your time.'}</p>
				{#if step === 'ask'}<button type="button" class="ghost" onclick={tip}>{['Hint', 'Start it for me', 'Show me'][tips]}</button>{/if}
			</div>
			{#if step === 'compare'}
				<div class="two"><button type="button" class="ghost" onclick={() => finish(true, 'Good. Yours works too.')}>Mine works too</button><button type="button" class="ghost" onclick={() => finish(false, card.x.why)}>I’ll learn this one</button></div>
			{:else if step === 'done'}
				<button type="button" class="cta" bind:this={next} onclick={move}>{i + 1 < cards.length ? 'Next' : 'Finish'}</button>
			{/if}
		</form>
	</div>
{:else}
	<div class="page">
		<h1>{cards.length ? 'Nice work' : 'Nothing’s waiting'}</h1>
		{#if waiting.length}<p>These come back when you’re about to forget them. Say one in a call without help and it’s done.</p>
		{:else}<p>You’ve answered everything here. Talk to someone to find your next moments.</p>{/if}
		<a class="cta" href="/invite"><Icon name="cam" />Use it in a real call</a>
		{#if deal().length}<button class="ghost" onclick={again}>Keep practicing</button>{/if}
		<ul>
			{#each waiting as m (m.id)}<li class="row"><span><b lang="es">{m.better}</b>{m.goal}</span><span>{when(m.review.due_at)}</span></li>{/each}
			{#each closed as m (m.id)}<li class="row"><span><b lang="es">{m.better}</b>You said it in a call</span><Icon name="check" /></li>{/each}
		</ul>
	</div>
{/if}

<style>
	.solo { min-height: 100dvh; display: grid; grid-template-rows: minmax(280px, 1fr) auto; padding-bottom: 74px; }
	.still { position: relative; overflow: hidden; background: #3f7b7c; }
	.still .subs { position: absolute; z-index: 3; inset: auto 18px 26px; margin: auto; }
	.paused { position: absolute; z-index: 3; right: 18px; top: 78px; display: grid; place-items: center; width: 64px; height: 64px; border-radius: 50%; background: rgb(5 38 47 / .82); transition: transform .4s, opacity .4s; }
	.paused::before { content: ''; width: 21px; height: 23px; border: solid var(--cream); border-width: 0 7px; }
	.done .paused { transform: scale(1.7); opacity: 0; }
	.reply { display: grid; gap: 12px; padding: 18px 18px 20px; }
	.where { color: var(--pale); }
	h1 { font-size: 26px; }
	.page h1 { font-size: clamp(38px, 9vw, 60px); }
	.field button { display: grid; place-items: center; width: 54px; border-radius: 18px; background: var(--night); color: var(--cream); }
	.field button:hover:enabled { background: var(--rise); }
	.under { display: flex; align-items: center; justify-content: space-between; gap: 14px; min-height: 54px; }
	.under p { color: var(--pale); }
	.two { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
	.two .ghost { padding: 0 10px; }
	ul { display: grid; gap: 8px; margin-top: 10px; }
	@media (min-width: 900px) {
		.solo { height: 100dvh; min-height: 600px; grid-template: 1fr / 1.5fr minmax(400px, 1fr); padding: 92px 24px 24px; gap: 12px; }
		.still { border-radius: 34px; }
		.reply { align-content: center; padding: 32px; }
		.solo h1 { font-size: clamp(38px, 3.6vw, 56px); margin-bottom: 10px; }
		.paused { top: 20px; }
	}
	@media (max-width: 899px) and (max-height: 700px) { .solo { grid-template-rows: minmax(210px, 1fr) auto; } .subs span, .where span { display: none; } }
</style>
