<script lang="ts">
	import SaveSeat from './SaveSeat.svelte';
	import { api } from './api.ts';
	import { sync } from './store.svelte.ts';
	import type { Again } from './types/Again.ts';
	import type { Recap } from './types/Recap.ts';
	/** Asked after a call with someone Tong matched you with. Each answer stays private until both are yes. */
	let { call, partner, again = $bindable() }: { call: string; partner: string; again: Again } = $props();
	let changing = $state(false), busy = $state(false), oops = $state('');

	async function answer(yes: boolean) {
		if (busy) return;
		busy = true;
		oops = '';
		try { again = await api<Again>('PUT', `/recaps/${call}/again`, { yes }); changing = false; void sync(); }
		catch (e) { oops = (e as Error).message; }
		busy = false;
	}
	const waiting = $derived(!!again.mine && !again.both);
	$effect(() => {
		if (!waiting) return;
		const t = setInterval(async () => {
			if (document.hidden || busy) return;
			const fresh = (await api<Recap>('GET', `/recaps/${call}`).catch(() => null))?.again;
			if (fresh && waiting && !busy) again = fresh;
		}, 5000);
		return () => clearInterval(t);
	});
</script>

{#if again.ask}
	<section aria-label="Talk to {partner} again?">
		<div aria-live="polite">
			{#if again.both}<b>You both want to talk again</b><p>{partner} said yes too.</p>
			{:else if changing || again.mine === null}<b>Talk to {partner} again?</b><p>{partner} only finds out if you both say yes.</p>
			{:else if again.mine}<b>You said yes</b><p>If {partner} does too, you’ll both see it here.</p>
			{:else}<b>You said no</b><p>{partner} won’t be told.</p>{/if}
		</div>
		{#if changing || again.mine === null}
			<div class="pick"><button class="ghost" disabled={busy} onclick={() => answer(false)}>No</button><button class="ghost" disabled={busy} onclick={() => answer(true)}>Yes</button></div>
		{:else if !again.both}<button class="change" onclick={() => (changing = true)}>Change</button>{/if}
		{#if again.both}<div class="seat"><SaveSeat {call} {partner} /></div>{/if}
		{#if oops}<p class="oops" role="alert">{oops}</p>{/if}
	</section>
{/if}

<style>
	section { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 10px 14px; padding: 14px 18px; border-radius: 20px; background: var(--deep); }
	b { font-size: 18px; font-weight: 650; letter-spacing: -.02em; }
	section p { padding: 0; font-size: 15px; color: var(--pale); }
	.oops, .seat { grid-column: 1 / -1; }
	.seat:empty { display: none; }
	/* It's already on a card of its own. */
	.seat > :global(.save) { padding: 0; }
	.seat > :global(.save > div:first-child) { padding: 0; }
	.pick { display: flex; gap: 8px; }
	.pick button { min-height: 46px; min-width: 62px; padding-inline: 16px; }
	.change { min-height: 44px; padding-left: 12px; color: var(--lamp); font-size: 16px; font-weight: 600; }
</style>
