<script lang="ts">
	import { goto } from '$app/navigation';
	import Hello from '#lib/Hello.svelte';
	import Icon from '#lib/Icon.svelte';
	import { api } from '#lib/api.ts';
	import { missions } from '#lib/core.ts';
	import { store } from '#lib/store.svelte.ts';
	import type { Invite } from '#lib/types/Invite.ts';
	let busy = $state(''), oops = $state('');

	async function start(mission_id: string) {
		if (busy) return;
		busy = mission_id;
		oops = '';
		try { const { code } = await api<Invite>('POST', '/calls', { mission_id }); await goto(`/booth/${code}`); }
		catch (e) { oops = (e as Error).message; busy = ''; }
	}
</script>

<svelte:head><title>Invite a friend · Tong</title></svelte:head>

<div class={['page', { welcome: !store.me }]}>
	{#if !store.me}
		<Hello title="What’s your first name?" />
	{:else}
		<h1>Pick a conversation</h1>
		<p>You’ll get a link to share once you take your seat.</p>
		{#each missions as m (m.id)}
			<button class="row" data-haptic="step" aria-busy={busy === m.id} disabled={!!busy} onclick={() => start(m.id)}><span><b>{m.title}</b>{m.brief}</span>
				{#if busy === m.id}<span role="status">Opening…</span>{:else}<Icon name="arrow" />{/if}</button>
		{/each}
		{#if oops}<p class="oops" role="alert">{oops}</p>{/if}
	{/if}
</div>
