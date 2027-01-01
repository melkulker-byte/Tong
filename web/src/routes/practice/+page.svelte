<script lang="ts">
	import { tick } from 'svelte';
	import Listen from '#lib/Listen.svelte';
	import { cue } from '#lib/diner/audio.js';
	import { haptic } from '#lib/diner/haptics.ts';
	import { snapshot } from '$app/navigation';
	import { page } from '$app/state';
	import Icon from '#lib/Icon.svelte';
	import Person from '#lib/Person.svelte';
	import { grade, missions, situations, words } from '#lib/core.ts';
	import { knew, miss, review, saved, store, sync } from '#lib/store.svelte.ts';
	import { when } from '#lib/time.ts';
	import type { Exercise } from '#lib/types/Exercise.ts';
	import type { Mission } from '#lib/types/Mission.ts';
	import type { Moment } from '#lib/types/Moment.ts';

	type Card = { x: Exercise; moment?: Moment; situation?: string };
	const ROUND = 5;
	/** What the server makes for a booth. Anything else in the address is ignored. */
	const CODE = /^[a-hjkmnp-z2-9]{12}$/;
	const hardest = (a: Moment, b: Moment) => b.review.misses - a.review.misses || a.review.due_at - b.review.due_at;

	/** What's due first, then something new. A link from a recap goes to the front. */
	function deal(): Card[] {
		const now = Date.now(), first = page.url.searchParams.get('m');
		const open = store.moments.filter((m) => m.id === first || (!m.closed_at && m.review.due_at <= now));
		open.sort((a, b) => +(b.id === first) - +(a.id === first) || hardest(a, b));
		const met = new Set([...store.known, ...store.moments.map((m) => m.situation_id)]);
		const fresh = situations.filter((s) => !met.has(s.id) && !saved(s.better));
		return [...open.map((m) => ({ x: m, moment: m })), ...fresh.map((s) => ({ x: s, situation: s.id }))].slice(0, ROUND);
	}

	/** The lines for one conversation, then the moment you miss most. Never a twist: those are a surprise. */
	function warmUp(m: Mission): Card[] {
		const skip = [...m.goals, ...missions.flatMap((x) => x.twists)].map((g) => words(g.help.better));
		const stuck = store.moments.filter((x) => !x.closed_at && !skip.includes(words(x.better))).sort(hardest);
		return [...m.goals.map((g) => ({ x: g.help, situation: `${m.id}/${g.id}` })), ...stuck.slice(0, 1).map((x) => ({ x, moment: x }))];
	}

	let cards = $state.raw<Card[]>([]), i = $state(0);
	let mission = $state.raw<Mission>(), seat = $state<string>(), asked = '';
	let typed = $state(''), say = $state(''), tips = $state(0);
	let step = $state<'ask' | 'compare' | 'done'>('ask');
	let field = $state<HTMLInputElement>(), next = $state<HTMLButtonElement>();
	function begin() {
		asked = page.url.search;
		const q = page.url.searchParams, code = q.get('seat') ?? '';
		mission = missions.find((m) => m.id === q.get('for'));
		seat = CODE.test(code) ? code : undefined;
		cards = mission ? warmUp(mission) : deal();
		i = 0; typed = ''; say = ''; tips = 0; step = 'ask';
	}
	begin();
	// A reload or the back button returns to the same card of a warm-up. The Practice tab leaves it without leaving this page.
	const turned = () => { if (page.url.search !== asked) begin(); };
	snapshot({
		id: 'warm-up',
		capture: () => (step === 'done' ? i + 1 : i),
		restore: (n) => { turned(); if (mission) i = n; },
		reset: turned
	});
	const card = $derived(cards[i]);
	const phrase = $derived(step !== 'ask' ? card?.x.better : card?.x.cue);
	let feedback = $state<HTMLElement>();
	async function reveal(nextStep = false) {
		await tick();
		if (nextStep) next?.focus({ preventScroll: true });
		feedback?.scrollIntoView({ block: 'nearest' });
	}
	const waiting = $derived(store.moments.filter((m) => !m.closed_at).sort((a, b) => a.review.due_at - b.review.due_at));
	const closed = $derived(store.moments.filter((m) => m.closed_at));

	function finish(right: boolean, words: string) {
		const c = card!;
		const outcome = !right || tips > 2 ? 'missed' : tips ? 'with_help' : 'knew';
		const kept = c.moment ?? saved(c.x.better);
		let m: Moment | undefined;
		if (kept) m = review(kept, outcome);
		else if (outcome === 'knew') knew(c.situation!);
		else m = miss(c.situation!);
		say = m && !m.closed_at ? `${words} We’ll bring this back ${when(m.review.due_at).replace('now', 'soon')}.` : words;
		step = 'done';
		haptic(right ? 'success' : 'step');
		cue(right ? 'check' : 'hint');
		void reveal(true);
	}
	function answer(e: SubmitEvent) {
		e.preventDefault();
		if (step !== 'ask' || !typed.trim()) return;
		const g = grade(card!.x, typed);
		if (g.verdict === 'right' || g.verdict === 'close') return finish(true, g.say);
		say = g.say;
		if (g.verdict === 'different') step = 'compare';
		else field?.focus();
		haptic('press');
		cue('hint');
		void reveal();
	}
	function tip() {
		const x = card!.x, line = [...x.hints.slice(0, 2), x.better][tips++];
		say = line ?? '';
		if (tips > 2) { finish(false, x.why); }
		else {
			if (matchMedia('(pointer: fine)').matches) field?.focus();
			haptic('step');
			cue('hint');
			void reveal();
		}
	}
	function move() {
		i++; typed = ''; say = ''; tips = 0; step = 'ask';
		haptic(i >= cards.length ? 'success' : 'step');
		if (i >= cards.length) sync();
		else {
			if (matchMedia('(pointer: fine)').matches) field?.focus({ preventScroll: true });
			window.scrollTo(0, 0);
		}
	}
	function again() { cards = deal(); i = 0; window.scrollTo(0, 0); }
</script>

{#if card}
	<div class={['solo', { done: step === 'done' }]}>
		<div class="still">
			<Person who="theo" still={step !== 'done'} />
			<div class="shade"></div>
			{#if phrase}{#key phrase}<Listen text={phrase} />{/key}{/if}
			{#key i + step}
			<div class={['subs', { reveal: i > 0 || step !== 'ask' }]}>
				{#if step !== 'ask'}<b lang="es">{card.x.better}</b><span>{card.x.better_en}</span>
				{:else if card.x.cue}<b lang="es">{card.x.cue}</b><span>{card.x.cue_en}</span>
				{:else}<span>{card.x.scene}</span>{/if}
			</div>
			{/key}
		</div>
		<form class="reply" onsubmit={answer}>
			<div class="round">
				<span>{i + 1} of {cards.length}</span>
				<div aria-hidden="true">{#each cards as _, n (n)}<i class={{ reached: n <= i }}></i>{/each}</div>
			</div>
			{#key i}
				<div class={['question', { reveal: i > 0 }]}>
					<p class="where">{card.x.scene}</p>
					<h1>{card.x.goal}</h1>
				</div>
			{/key}
			{#if step === 'ask' || typed.trim()}
			<div class="field">
				<label class="vh" for="reply">Your reply in Spanish</label>
				<input id="reply" lang="es" autocomplete="off" autocapitalize="sentences" spellcheck="false" enterkeyhint="send" placeholder="Reply in Spanish" bind:this={field} bind:value={typed} readonly={step !== 'ask'} />
				{#if step === 'ask'}<button aria-label="Send reply" data-cue="unlock" disabled={!typed.trim()}><Icon name="arrow" /></button>{/if}
			</div>
			{/if}
			<div class="feedback" bind:this={feedback}>
			<div class="under">
				<p aria-live="polite" lang={tips === 2 && step === 'ask' && say === card.x.hints[1] ? 'es' : undefined}>{say || 'Take your time.'}</p>
				{#if step === 'ask'}<button type="button" class="ghost" data-cue="unlock" onclick={tip}>{['Hint', 'Start it for me', 'Show me'][tips]}</button>{/if}
			</div>
			{#if step === 'compare'}
				<div class="two"><button type="button" class="ghost" data-cue="unlock" onclick={() => finish(true, 'Good. Yours works too.')}>Mine works too</button><button type="button" class="ghost" data-cue="unlock" onclick={() => finish(false, card.x.why)}>I’ll learn this one</button></div>
			{:else if step === 'done'}
				<button type="button" class="cta" bind:this={next} onclick={move}>{i + 1 < cards.length ? 'Next' : 'Finish'}</button>
			{/if}
			</div>
		</form>
	</div>
{:else if mission}
	<div class="page reveal">
		<h1 class="ready" tabindex="-1" {@attach (el) => el.focus({ preventScroll: true })}>Ready when you are</h1>
		<p>If a line slips away in the call, press <b>Help me</b>.</p>
		{#if seat}<a class="cta" href="/booth/{seat}">Take your seat</a>{:else}<a class="cta" href="/invite"><Icon name="cam" />Use it in a real call</a>{/if}
	</div>
{:else}
	<div class={['page', { reveal: i > 0 }]}>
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
	.solo { min-height: var(--view, 100dvh); display: grid; grid-template-rows: minmax(252px, 1fr) auto; padding-bottom: var(--tabs); }
	.still { position: relative; overflow: hidden; background: #32241c; }
	.still .subs { position: absolute; z-index: 3; inset: auto 20px 26px; margin: auto; }
	.still .shade { background: linear-gradient(#120e0bbb, transparent 31%, transparent 44%, #120d09db 87%); }
	.reply { display: grid; gap: 17px; width: min(100%,565px); margin: auto; padding: 21px var(--gutter) 24px; }
	.round, .under { display: flex; align-items: center; justify-content: space-between; gap: 14px; }
	.round { color: var(--lamp); font-weight: 580; font-size: 15px; font-variant-numeric: tabular-nums; }
	.round div { display: flex; gap: 4px; }
	.round i { width: 22px; height: 4px; border-radius: 4px; background: var(--rise); transition: background-color .26s; }
	.round i.reached { background: var(--lamp); }
	.reveal { animation: rise .28s var(--ease); }
	.where { color: var(--pale); line-height: 1.38; margin-bottom: 9px; text-wrap: pretty; }
	h1 { font-size: clamp(27px, 7vw, 34px); }
	.page h1 { font-size: clamp(38px, 9vw, 56px); }
	.ready { outline: none; }
	.field { margin-top: 4px; }
	.field button { display: grid; place-items: center; width: 50px; border-radius: 14px; background: var(--night); color: var(--cream); }
	.field button:hover:enabled { background: var(--rise); }
	.feedback { display: grid; gap: 10px; }
	.under { min-height: 46px; }
	.under p { color: var(--pale); font-size: 16px; text-wrap: pretty; }
	.under .ghost { min-height: 46px; flex: none; font-size: 16px; padding: 9px 16px; max-width: 48%; }
	.solo:has(input:read-only) .field { grid-template-columns: 1fr; border-color: var(--edge); background: var(--deep); color: var(--cream); }
	.done .under p { color: var(--lamp); }
	.two { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
	.two .ghost { padding: 10px; font-size: 16px; }
	.feedback > .cta, .two { animation: rise .24s var(--ease); }
	ul { display: grid; gap: 8px; }
	@media (max-width: 839px) and (min-height: 481px), (max-width: 567px) {
		.still .shade { background: linear-gradient(#100b09f0 0, #120e0bd6 42px, transparent 30%, transparent 45%, #120d09db 87%); }
	}
	@media (min-width: 840px) {
		.solo { height: var(--view, 100dvh); min-height: 580px; grid-template: 1fr / 1.34fr minmax(376px, 1fr); padding: var(--bar) 28px 28px; gap: 12px; max-width: 1800px; margin: auto; }
		.still { border-radius: 28px; }
		.still .subs { bottom: clamp(32px,6svh,72px); padding-inline: 16px; }
		.reply { align-content: center; padding: clamp(20px,3.2vw,54px); gap: 23px; }
		.solo h1 { font-size: clamp(35px, 3.3vw, 50px); margin: 14px 0 7px; }
		.where { font-size: 18px; }
	}
	@media (max-width: 839px) and (max-height: 730px) {
		.solo { grid-template-rows: minmax(194px,1fr) auto; }
		.reply { padding-block: 15px; gap: 10px; }
		.field input, .under { min-height: 44px; }
		.field button { width: 44px; }
		.where { margin-bottom: 4px; font-size: 15px; }
		.still .subs { bottom: 16px; padding-inline: 28px; }
		.subs span { display: none; }
		.subs b { font-size: 24px; }
		.feedback .cta { min-height: 46px; }
		.feedback { gap: 6px; }
	}
	@media (max-width: 839px) and (max-height: 600px) {
		.solo { grid-template-rows: minmax(170px,1fr) auto; }
		.where { display: none; }
		.still .subs b { font-size: 22px; }
		.reply { gap: 8px; }
		.under p { font-size: 15px; }
		.round { font-size: 14px; }
	}
	@media (max-height: 480px) and (min-width: 568px) {
		.solo { min-height: var(--view,100dvh); height: auto; grid-template: minmax(220px,1fr) / .9fr 1fr; gap: 10px; padding: var(--bar) 14px var(--tabs); }
		.still { border-radius: 20px; }
		.still .shade { background: linear-gradient(#120e0ba6, transparent 38%, #120d09db 95%); }
		.solo h1 { font-size: 24px; }
		.reply { padding: 10px; gap: 8px; }
		.feedback .cta { min-height: 44px; }
		.still .subs { inset-inline: 9px; padding: 0; }
		.still .subs b { font-size: 21px; }
	}
	:global(html[data-typing]) .solo { grid-template-rows: minmax(135px,1fr) auto; padding: 0; }
	@media (min-width: 568px) and (max-height: 480px) {
		:global(html[data-typing]) .solo { grid-template-rows: 1fr; padding: 0 14px; }
	}
	:global(html[data-compact]) .solo { grid-template-rows: minmax(88px,1fr) auto; }
	:global(html[data-compact]) .round { display: none; }
	:global(html[data-compact]) .solo h1 { font-size: 23px; }
	:global(html[data-typing]) .reply { padding-block: 12px; gap: 9px; }
	:global(html[data-typing]) .where, :global(html[data-typing]) .subs span { display: none; }
	:global(html[data-typing]) .still .subs { bottom: 16px; padding: 0 32px; }
	:global(html[data-typing]) .subs b { font-size: 22px; }
	:global(html[data-typing]) .still :global(button) { top: 10px; right: 10px; }
	:global(html[data-compact]) .still .subs { bottom: 10px; }
	:global(html[data-compact]) .still .subs b { font-size: 19px; }
	:global(html[data-compact]) .reply { gap: 6px; padding-block: 8px; }
	:global(html[data-compact]) .field input { min-height: 40px; font-size: 17px; }
</style>
