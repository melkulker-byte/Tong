<script lang="ts">
	import '../app.css';
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import Icon from '#lib/Icon.svelte';
	import { store, sync } from '#lib/store.svelte.ts';
	import { count } from '#lib/time.ts';
	let { children } = $props();

	const tabs = [['/', 'home', 'Home'], ['/practice', 'practice', 'Practice'], ['/talks', 'talks', 'Talks']] as const;
	const at = $derived(page.url.pathname);
	const calling = $derived(at.startsWith('/booth/'));

	onMount(() => {
		sync();
		const back = () => { if (document.visibilityState === 'visible') sync(); };
		addEventListener('online', sync);
		document.addEventListener('visibilitychange', back);
		return () => { removeEventListener('online', sync); document.removeEventListener('visibilitychange', back); };
	});
</script>

{#if !calling}
	<header>
		<a class="logo" href="/">tong</a>
		<a class="you" href="/you">
			{#if store.me?.streak}<Icon name="flame" />{count(store.me.streak, 'day')}{:else}<Icon name="user" /><span class="vh">You</span>{/if}
		</a>
	</header>
	<nav aria-label="Main">
		{#each tabs as [href, icon, label] (href)}
			<a {href} aria-current={(href === '/' ? at === '/' : at.startsWith(href)) ? 'page' : undefined}><Icon name={icon} />{label}</a>
		{/each}
	</nav>
{/if}
<main>{@render children()}</main>

<style>
	header { position: absolute; z-index: 6; inset: 0 0 auto; display: flex; justify-content: space-between; align-items: center; padding: 14px 16px 14px 22px; }
	.logo { font-size: 27px; font-weight: 800; letter-spacing: -.065em; }
	.you { display: flex; gap: 6px; align-items: center; min-height: 44px; padding: 0 8px; font-weight: 700; }
	.you :global(svg) { color: var(--lamp); }
	nav { position: fixed; z-index: 20; inset: auto 0 0; display: grid; grid-template-columns: repeat(3, 1fr); padding: 6px 14px max(8px, env(safe-area-inset-bottom)); background: var(--night); }
	nav a { display: grid; justify-items: center; align-content: center; gap: 3px; min-height: 56px; font-size: 14px; font-weight: 600; color: #9cc4c0; }
	nav a[aria-current] { color: var(--lamp); }
	@media (min-width: 900px) {
		header { padding: 20px 28px 20px 36px; }
		nav { inset: 18px auto auto 50%; transform: translateX(-50%); display: flex; gap: 2px; padding: 5px; border-radius: 22px; background: rgb(5 38 47 / .88); }
		nav a { min-height: 46px; padding: 0 20px; border-radius: 17px; font-size: 16px; color: var(--pale); }
		nav a:hover { color: #fff; }
		nav a[aria-current] { background: var(--cream); color: var(--night); }
		nav :global(svg) { display: none; }
	}
</style>
