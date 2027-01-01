<script lang="ts">
	import Cups from '#lib/diner/Cups.svelte';
	import Icon from '#lib/Icon.svelte';
	import { store } from '#lib/store.svelte.ts';
	import { ago, clock, count } from '#lib/time.ts';
</script>

<svelte:head><title>Talks · Tong</title></svelte:head>

<div class={['page', { welcome: !store.recaps.length }]}>
	{#if !store.recaps.length}<Cups pair />{/if}
	<h1>{store.recaps.length ? 'Your talks' : 'No talks yet'}</h1>
	{#if !store.recaps.length}<p>After a call, come back here to practice the moments you got stuck on.</p><a class="cta" href="/invite"><Icon name="cam" />Invite a friend</a>{/if}
	{#each store.recaps as r (r.call_id)}
		<a class="row" href="/talks/{r.call_id}">
			<span><b>{r.mission} with {r.partner}</b>{ago(r.started_at)}, {clock(r.length_ms)}{r.status === 'working' ? '. Recap on its way' : r.fixes.length ? `. ${count(r.fixes.length, 'moment')}` : ''}</span><Icon name="arrow" />
		</a>
	{/each}
</div>
