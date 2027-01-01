<script lang="ts">
	import { onMount, tick } from 'svelte';
	import SendLink from './SendLink.svelte';
	import { api, ApiError } from './api.ts';
	import { missions } from './core.ts';
	import type { Invite } from './types/Invite.ts';
	/** Sets up another talk with the same partner. Saving again finds the seat you two already have. */
	let { call, partner }: { call: string; partner: string } = $props();
	let seat = $state<Invite | null>(null), offer = $state(true), busy = $state(false), oops = $state(''), booth = $state<HTMLAnchorElement>();
	const mission = $derived(missions.find((m) => m.id === seat?.mission_id));

	onMount(async () => {
		try { seat = (await api<Invite | null>('GET', `/recaps/${call}/again`)) ?? seat; }
		catch (e) { if (e instanceof ApiError && e.status === 404) offer = false; }
	});
	async function save() {
		if (busy) return;
		busy = true;
		oops = '';
		try { seat = await api<Invite>('POST', `/recaps/${call}/again`, {}); await tick(); booth?.focus(); }
		catch (e) { oops = (e as Error).message; }
		busy = false;
	}
</script>

{#if seat || offer}
	<div class="save">
		<div aria-live="polite">
			{#if seat?.mine}<b>{mission?.title} with {partner}</b><p>{partner} will see this next time they open Tong.{seat.matched ? '' : ' Want to tell them now?'}</p>
			{:else if seat}<b>{partner} saved you a seat</b><p>{mission?.title}</p>{/if}
		</div>
		{#if !seat}<button class="ghost" disabled={busy} onclick={save}>Save them a seat</button>
		{:else}
			<div class="pick">
				{#if seat.mine && !seat.matched}<SendLink code={seat.code} />{/if}
				<a class="ghost" bind:this={booth} href="/booth/{seat.code}">{seat.mine ? 'Go to the booth' : 'Sit down'}</a>
			</div>
		{/if}
		{#if oops}<p class="oops" role="alert">{oops}</p>{/if}
	</div>
{/if}

<style>
	.save { display: grid; gap: 10px; }
	.save:has(.pick) { gap: 12px; padding: 14px; border-radius: 20px; background: var(--deep); }
	.save:has(.pick) > div:first-child { padding-inline: 4px; }
	[aria-live]:empty { display: none; }
	b { display: block; font-size: 18px; font-weight: 650; line-height: 1.25; letter-spacing: -.02em; overflow-wrap: anywhere; }
	p:not(.oops) { padding: 0; margin-top: 3px; font-size: 15px; line-height: 1.4; color: var(--pale); overflow-wrap: anywhere; }
	.pick { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 8px; align-items: end; }
	.pick > *, .pick > :global(.cta) { min-height: 50px; margin: 0; padding: 8px 10px; border-radius: 15px; font-size: 16px; text-align: center; }
	.pick:has(:global(label)) { grid-auto-flow: row; }
	@media (max-width: 350px) { .pick { grid-auto-flow: row; } }
</style>
