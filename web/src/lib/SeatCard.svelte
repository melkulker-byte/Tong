<script lang="ts">
	import { tick } from 'svelte';
	import { api } from './api.ts';
	import { missions } from './core.ts';
	import { saved } from './saved.svelte.ts';
	import type { Invite } from './types/Invite.ts';
	/** Another talk with someone you've talked to. The seat is yours until you turn it down or a week has passed. */
	let { seat }: { seat: Invite } = $props();
	let asking = $state(false), busy = $state(false), oops = $state('');
	let pick = $state<HTMLDivElement>();
	const mission = $derived(missions.find((m) => m.id === seat.mission_id));

	async function answer(path: string, body?: unknown) {
		if (busy) return;
		busy = true;
		oops = '';
		try { await api('POST', `/calls/${seat.code}/${path}`, body); await saved.check(); }
		catch (e) { oops = (e as Error).message; }
		busy = false;
	}
	/** The buttons change places with each other, so keep the keyboard on them. */
	async function ask(yes: boolean) {
		asking = yes;
		oops = '';
		await tick();
		pick?.querySelector<HTMLButtonElement>('button:last-child')?.focus();
	}
</script>

<section aria-label="{seat.host} saved you a seat">
	{#if asking}
		<div><b>Block {seat.host}?</b><p>You won’t be seated together again. They won’t be told.</p></div>
		<!-- A second tap in the same place lands on "Go back". -->
		<div class="pick" bind:this={pick}><button class="ghost stop" disabled={busy} onclick={() => answer('report', { reason: '' })}>Block</button><button class="ghost" disabled={busy} onclick={() => ask(false)}>Go back</button></div>
	{:else}
		<div><b>{seat.host} saved you a seat</b><p>{seat.here ? 'They’re here now' : mission?.title}{seat.matched ? ', voice only' : ''}</p></div>
		<div class="pick" bind:this={pick}><a class="cta" href="/booth/{seat.code}" data-haptic="press">Sit down</a><button class="ghost" disabled={busy} onclick={() => answer('end')}>Not now</button><button class="ghost" disabled={busy} onclick={() => ask(true)}>Block</button></div>
	{/if}
	{#if oops}<p class="oops" role="alert">{oops}</p>{/if}
</section>

<style>
	section { display: grid; gap: 12px; padding: 14px; border-radius: 20px; background: var(--deep); text-align: left; animation: rise .28s var(--ease); }
	section > div:first-child { padding-inline: 4px; }
	b { display: block; font-size: 18px; font-weight: 650; line-height: 1.2; letter-spacing: -.02em; overflow-wrap: anywhere; }
	p { margin-top: 3px; font-size: 15px; line-height: 1.35; color: var(--pale); }
	.pick { display: flex; gap: 8px; }
	.pick > * { flex: 1 1 auto; min-height: 46px; padding: 8px 12px; border-radius: 14px; font-size: 16px; }
	.stop { background: var(--stop); color: #fff; }
	@media (hover: hover) { .stop:hover:enabled { background-color: #b92c1c; } }
</style>
