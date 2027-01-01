<script lang="ts">
	import Cups from '#lib/diner/Cups.svelte';
	import HapticToggle from '#lib/diner/HapticToggle.svelte';
	import Icon from '#lib/Icon.svelte';
	import PrivacyLink from '#lib/PrivacyLink.svelte';
	import { deleteMe, store } from '#lib/store.svelte.ts';
	import { count } from '#lib/time.ts';
	const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
	const today = (new Date().getDay() + 6) % 7;
	const minutes = $derived(Math.round((store.me?.spoken_ms ?? 0) / 60_000));
	const used = $derived(store.moments.filter((m) => m.closed_at).length);
	let asking = $state(false), oops = $state(''), gone = $state(false), busy = $state(false);
	async function bye() {
		if (busy) return;
		busy = true;
		oops = '';
		try { await deleteMe(); gone = true; } catch (e) { oops = (e as Error).message; }
		asking = busy = false;
	}
</script>

<svelte:head><title>You · Tong</title></svelte:head>

<div class={['page', { welcome: !store.me }]}>
	{#if store.me}
		<h1>{store.me.name}</h1>
		<ul class="week" aria-label="Practice and calls this week">
			{#each store.me.week as on, i (i)}
				<li class={{ on }} aria-current={today === i ? 'date' : undefined}>
					<span aria-hidden="true">{days[i]?.slice(0, 3)}</span>
					<i aria-hidden="true">{#if on}<Icon name="check" />{/if}</i>
					<span class="vh">{days[i]} {on ? 'active' : 'no activity'}</span>
				</li>
			{/each}
		</ul>
		<div class="row"><span><b>{store.me.streak ? count(store.me.streak, 'day') + ' in a row' : 'This week'}</b>{count(minutes, 'minute')} spoken{store.me.streak ? ' this week' : ''}</span></div>
		<a class="row" href="/practice"><span><b>{count(store.moments.length, 'moment')} saved</b>{used ? `${used} used in a call` : 'Practice on your own'}</span><Icon name="arrow" /></a>
		<HapticToggle />
		<p>You’re signed in on this device only. Clearing your browser’s data signs you out for good.</p>
		{#if asking}
			<p class="oops">This deletes your name, moments and recaps for good. Your words also disappear from your friends’ recaps.</p>
			<button class="cta danger" disabled={busy} onclick={bye}>{busy ? 'Deleting…' : 'Delete everything'}</button><button class="ghost" disabled={busy} onclick={() => (asking = false)}>Keep it</button>
		{:else}<button class="ghost remove" onclick={() => (asking = true)}>Delete my data</button>{/if}
	{:else}
		<Cups />
		<h1>{gone ? 'It’s all deleted' : 'No name needed yet'}</h1>
		<p>Practice is saved on this device. We’ll ask for your name when you call someone.</p>
		<a class="cta" href="/practice">Practice</a>
		<HapticToggle />
	{/if}
	<p class="fine"><PrivacyLink /></p>
	{#if oops}<p class="oops" role="alert">{oops}</p>{/if}
</div>

<style>
	.week { display: flex; justify-content: space-between; gap: 5px; margin: 6px 10px 0; }
	.week li { display: grid; justify-items: center; gap: 9px; font-size: 15px; color: var(--muted); }
	.week i {
		display: grid; place-items: center; width: clamp(30px, 8.1vw, 42px); aspect-ratio: 1;
		background: var(--deep); border-radius: 50%; box-shadow: inset 0 0 0 1px #ffe1bc0a;
	}
	.week i :global(svg) { width: 54%; height: 54%; stroke-width: 2.6; }
	.week [aria-current] { color: var(--cream); }
	.week [aria-current] i { outline: 1.5px solid var(--lamp); outline-offset: 2px; }
	.week .on i { background: var(--lamp); color: var(--night); }
	.page > p { font-size: 16px; }
	.page:not(.welcome) > p { padding: 4px 12px; }
	.page:not(.welcome) > .fine { margin-left: -4px; padding: 0; }
	.danger, .danger:hover:enabled { background-color: var(--stop); color: #fff; }
	.remove { justify-self: start; font-size: 16px; color: #ffb8a6; font-weight: 540; min-height: 44px; padding-inline: 12px; background: transparent; }
	@media (max-width: 360px) {
		.week { margin-inline: 2px; }
		.week li { font-size: 13px; }
	}
</style>
