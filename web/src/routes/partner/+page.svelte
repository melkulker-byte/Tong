<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import Hello from '#lib/Hello.svelte';
	import Icon from '#lib/Icon.svelte';
	import PartnerWait from '#lib/PartnerWait.svelte';
	import { api } from '#lib/api.ts';
	import { noMic } from '#lib/mic.ts';
	import { partner } from '#lib/partner.svelte.ts';
	import { store } from '#lib/store.svelte.ts';

	let ready = $state(false), badLink = $state(''), blocked = $state(''), gone = false;
	const line = $derived(partner.line), known = $derived(!!store.me);

	/** Nobody is offered a partner whose microphone doesn't work, so that comes first. It's off again while you wait. */
	async function look() {
		blocked = '';
		partner.stop();
		try { (await navigator.mediaDevices.getUserMedia({ audio: true })).getTracks().forEach((t) => t.stop()); }
		catch (e) { blocked = noMic(e); return; }
		if (!gone) partner.look();
	}
	function stop() {
		partner.stop();
		void goto('/');
	}
	$effect(() => { if (ready && known) untrack(() => { if (!partner.looking) void look(); }); });

	onMount(() => {
		// A tester's link ends in #code, which browsers never send along with the address. It goes before anyone can read it here.
		const code = location.hash.slice(1);
		void (async () => {
			if (code) {
				await goto('/partner', { replace: true });
				try { await api('POST', '/matching/tester', { code }); } catch (e) { badLink = (e as Error).message; return; }
				return goto('/', { replace: true });
			}
			if (partner.looking || (await partner.check())) ready = true;
			else void goto('/', { replace: true });
		})();
		return () => {
			gone = true;
			if (!partner.looking && partner.line?.t === 'out') partner.stop();
		};
	});
</script>

<svelte:head><title>{line?.t === 'meet' ? `Meet ${line.name}` : 'Find a partner'} · Tong</title></svelte:head>

{#if ready && known && partner.looking}
	<PartnerWait {stop} />
{:else}
	<a class="circle" href="/" aria-label="Go home" title="Go home"><Icon name="close" /></a>
	<div class={['page', { welcome: ready && !known }]}>
		{#if badLink}
			<h1>You’re not in yet</h1><p class="oops" role="alert">{badLink}</p><a class="cta" href="/">Go home</a>
		{:else if ready && !known}
			<Hello title="What’s your first name?" /><p>The person you meet sees it. You talk by voice, in Spanish, with help when you get stuck.</p>
		{:else if blocked}
			<h1>You need a microphone</h1><p class="oops" role="alert">{blocked}</p><button class="cta" onclick={look}>Try again</button><a class="ghost" href="/practice">Practice on your own</a>
		{:else if line?.t === 'out'}
			<h1>You’re no longer in line</h1><p role="alert">{line.why}</p><button class="cta" onclick={look}>Look again</button><a class="ghost" href="/practice">Practice on your own</a>
		{:else if line?.t === 'booth'}<h1 role="status">Your booth is ready</h1>
		{:else if ready}
			<h1>Allow your microphone</h1><p role="status">You talk by voice. The microphone stays off until you sit down with someone.</p>
		{:else}<h1 role="status">One moment</h1>{/if}
	</div>
{/if}

<style>
	.circle { position: absolute; z-index: 8; top: max(14px, env(safe-area-inset-top)); right: max(18px, env(safe-area-inset-right)); }
</style>
