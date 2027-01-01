<script lang="ts">
	// Keeps the search in sight on every other page, and brings you back when there's someone to meet.
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import Icon from './Icon.svelte';
	import { partner } from './partner.svelte.ts';
	import { store } from './store.svelte.ts';
	import { clock } from './time.ts';
	let { at }: { at: string } = $props();

	let now = $state(Date.now());
	const line = $derived(partner.line);
	const meeting = $derived(line?.t === 'meet' ? line.id : '');
	const shown = $derived(at !== '/partner' && !!store.me && (partner.looking || line?.t === 'out'));
	$effect(() => { if (meeting) untrack(() => { if (at !== '/partner') void goto('/partner'); }); });
	$effect(() => {
		if (line?.t !== 'booth') return;
		void goto(`/booth/${line.code}`, { replace: true }).then(partner.stop);
	});
	$effect(() => {
		if (!shown) return;
		now = partner.now();
		const t = setInterval(() => (now = partner.now()), 1000);
		return () => clearInterval(t);
	});
</script>

{#if shown}
	<aside aria-label="Your search for a partner">
		<a href="/partner">
			{#if line?.t === 'out'}You’re no longer in line<b>Look again</b>
			{:else if line?.t === 'meet'}{line.name} can talk now<b>Open</b>
			{:else}<i></i>Looking for a partner{#if line?.t === 'waiting'}<time>{clock(now - line.since)}</time>{/if}{/if}
		</a>
		<button aria-label={partner.looking ? 'Stop looking' : 'Close'} onclick={partner.stop}><Icon name="close" /></button>
	</aside>
{/if}

<style>
	aside { position: fixed; z-index: 21; inset: calc(var(--bar) + 2px) 0 auto; display: flex; width: max-content; max-width: calc(100vw - 24px); margin: auto; border-radius: 18px; background: #38332d; box-shadow: inset 0 0 0 1px var(--edge), 0 10px 30px #0007; animation: rise .28s var(--ease); font-size: 16px; font-weight: 590; }
	a { display: flex; align-items: center; gap: 10px; min-height: 48px; padding-left: 16px; }
	a b { color: var(--lamp); }
	i { width: 8px; height: 8px; border-radius: 50%; background: var(--lamp); }
	time { color: var(--pale); font-variant-numeric: tabular-nums; }
	button { display: grid; place-items: center; width: 48px; color: var(--pale); }
	button :global(svg) { width: 19px; height: 19px; }
	@media (hover: hover) { button:hover { color: var(--cream); } }
	@media (min-width: 840px), (min-width: 540px) and (max-height: 510px) { aside { inset: auto auto 20px 24px; } }
	:global(html[data-typing]) aside { display: none; }
</style>
