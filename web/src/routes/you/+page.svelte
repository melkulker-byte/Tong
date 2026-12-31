<script lang="ts">
	import { deleteMe, store } from '#lib/store.svelte.ts';
	import { count } from '#lib/time.ts';
	let asking = $state(false), oops = $state(''), gone = $state(false);
	async function bye() { try { await deleteMe(); gone = true; } catch (e) { oops = (e as Error).message; } asking = false; }
</script>

<svelte:head><title>You · Tong</title></svelte:head>

<div class="page">
	{#if store.me}
		<h1>{store.me.name}</h1>
		<div class="row"><span><b>{count(store.me.streak, 'day')} in a row</b>{count(Math.round(store.me.spoken_ms / 60_000), 'minute')} spoken this week</span></div>
		<div class="row"><span><b>{count(store.moments.length, 'moment')} saved</b>{store.moments.filter((m) => m.closed_at).length} used in a call</span></div>
		<p>You’re signed in on this device only. Clearing your browser’s data signs you out for good.</p>
		{#if asking}
			<p class="oops">This deletes your name, moments and recaps for good. Your words also disappear from your friends’ recaps.</p>
			<button class="cta" onclick={bye}>Delete everything</button><button class="ghost" onclick={() => (asking = false)}>Keep it</button>
		{:else}<button class="ghost" onclick={() => (asking = true)}>Delete my data</button>{/if}
	{:else}
		<h1>{gone ? 'It’s all deleted' : 'No name needed yet'}</h1>
		<p>Practice is saved on this device. We’ll ask for your name when you call someone.</p>
		<a class="cta" href="/practice">Practice</a>
	{/if}
	{#if oops}<p class="oops" role="alert">{oops}</p>{/if}
</div>
