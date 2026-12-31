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
		busy = mission_id;
		oops = '';
		try { const { code } = await api<Invite>('POST', '/calls', { mission_id }); await goto(`/booth/${code}`); }
		catch (e) { oops = (e as Error).message; busy = ''; }
	}
</script>

<svelte:head><title>Invite a friend · Tong</title></svelte:head>

<div class="page">
	{#if !store.me}
		<Hello title="What should your friend see?" />
	{:else}
		<h1>What will you two sort out?</h1>
		<p>Pick one. You’ll get a link to send to your friend.</p>
		{#each missions as m (m.id)}
			<button class="row" disabled={!!busy} onclick={() => start(m.id)}><span><b>{m.title}</b>{m.brief}</span><Icon name="arrow" /></button>
		{/each}
		{#if oops}<p class="oops" role="alert">{oops}</p>{/if}
	{/if}
</div>
