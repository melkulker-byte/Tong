<script lang="ts">
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import Hello from '#lib/Hello.svelte';
	import { api } from '#lib/api.ts';
	import { store } from '#lib/store.svelte.ts';
	import type { Invite } from '#lib/types/Invite.ts';
	let busy = $state(false), oops = $state('');
	const known = $derived(!!store.me);

	/** The server picks the conversation, or hands back a link that's still waiting for someone. */
	async function open() {
		if (busy) return;
		busy = true;
		oops = '';
		// Replaced, so the back button goes home instead of opening a booth again.
		try { const { code } = await api<Invite>('POST', '/calls', {}); await goto(`/booth/${code}`, { replace: true }); }
		catch (e) { oops = (e as Error).message; }
		busy = false;
	}
	$effect(() => { if (known) untrack(open); });
</script>

<svelte:head><title>Invite a friend · Tong</title></svelte:head>

<div class={['page', { welcome: !known }]}>
	{#if !known}
		<Hello title="What’s your first name?" />
	{:else if oops}
		<h1>Your booth isn’t open yet</h1>
		<p class="oops" role="alert">{oops}</p>
		<button class="cta" onclick={open}>Try again</button><a class="ghost" href="/practice">Practice on your own</a>
	{:else}
		<h1 role="status">Opening your booth</h1>
	{/if}
</div>
