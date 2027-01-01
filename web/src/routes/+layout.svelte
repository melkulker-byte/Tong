<script lang="ts">
	import '../app.css';
	import { onMount } from 'svelte';
	import { onNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import Icon from '#lib/Icon.svelte';
	import Monogram from '#lib/diner/Monogram.svelte';
	import Sound from '#lib/diner/Sound.svelte';
	import { listenToControls } from '#lib/diner/audio.js';
	import { store, sync } from '#lib/store.svelte.ts';
	import { count } from '#lib/time.ts';
	let { children } = $props();

	const tabs = [['/', 'home', 'Home'], ['/practice', 'practice', 'Practice'], ['/talks', 'talks', 'Talks']] as const;
	const at = $derived(page.url.pathname);
	const calling = $derived(at.startsWith('/booth/'));
	const demo = $derived(at === '/demo');
	const index = $derived(tabs.findIndex(([href]) => href === '/' ? at === '/' || at === '/invite' : at.startsWith(href)));

	// The flight owns its own transition. Never freeze a video frame, an
	// incoming permission request, or a live call inside a page snapshot.
	onNavigate(({ from, to, complete }) => {
		if (!document.startViewTransition || !from || !to) return;
		const paths = [from.url.pathname, to.url.pathname];
		if (paths[0] === paths[1] ||
			paths.some((p) => p === '/demo' || p?.startsWith('/booth/')) ||
			document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		return new Promise<void>((resume) => {
			const transition = document.startViewTransition(async () => {
				resume();
				await complete;
			});
			transition.finished.catch(() => {});
		});
	});

	onMount(() => {
		const detach = listenToControls();
		// On iOS the keyboard shrinks the visual viewport while the layout
		// viewport stays tall. Keep the active prompt and reply together.
		const root = document.documentElement;
		const viewport = window.visualViewport;
		let changed = 0;
		const adjust = () => {
			const height = viewport?.height ?? innerHeight;
			const editing = document.activeElement?.matches('input:not([type=checkbox]), textarea');
			const typing = editing && matchMedia('(pointer: coarse)').matches && (innerHeight - height > 110 || height < 540);
			root.toggleAttribute('data-typing', !!typing);
			root.toggleAttribute('data-compact', !!typing && height < 390);
			if (typing) root.style.setProperty('--view', height + 'px');
			else root.style.removeProperty('--view');
		};
		// A tap can blur the field just before its button receives the click.
		// Keep the hit target still until that gesture has finished.
		const focus = () => {
			cancelAnimationFrame(changed);
			changed = requestAnimationFrame(adjust);
		};
		viewport?.addEventListener('resize', adjust);
		document.addEventListener('focusin', focus);
		document.addEventListener('focusout', focus);
		sync();
		const back = () => { if (document.visibilityState === 'visible') sync(); };
		addEventListener('online', sync);
		document.addEventListener('visibilitychange', back);
		return () => {
			detach();
			cancelAnimationFrame(changed);
			viewport?.removeEventListener('resize', adjust);
			document.removeEventListener('focusin', focus);
			document.removeEventListener('focusout', focus);
			removeEventListener('online', sync);
			document.removeEventListener('visibilitychange', back);
		};
	});
</script>

{#if !calling && !demo}
	<header>
		<a class="logo" aria-label="Tong home" href="/"><Monogram /></a>
		<div class="tools">
			<Sound />
			<a class="you" href="/you" aria-label="You" aria-current={at === '/you' ? 'page' : undefined}>
				{#if store.me?.streak}<span><Icon name="flame" />{count(store.me.streak, 'day')}</span>{/if}
				{#if store.me}<i>{store.me.name[0]}</i>{:else}<Icon name="user" />{/if}
			</a>
		</div>
	</header>
	<nav aria-label="Main" style:--at={Math.max(0, index)} class={{ away: index === -1 }}>
		{#each tabs as [href, icon, label], i (href)}
			<a {href} aria-current={index === i ? 'page' : undefined}><Icon name={icon} />{label}</a>
		{/each}
	</nav>
{/if}
{#if demo}
	{@render children()}
{:else}
	<main class="product">{@render children()}</main>
{/if}

<style>
	header { position: absolute; z-index: 6; inset: 0 0 auto; display: flex; justify-content: space-between; align-items: center; height: var(--bar); padding: env(safe-area-inset-top) max(var(--gutter), env(safe-area-inset-right)) 0 max(var(--gutter), env(safe-area-inset-left)); }
	.logo { display: grid; align-items: center; min-width: 44px; min-height: 44px; border-radius: 12px; }
	.tools, .you, .you span { display: flex; gap: 5px; align-items: center; }
	.you { min-height: 44px; justify-content: center; min-width: 44px; border-radius: 24px; gap: 12px; }
	.you span { color: var(--lamp); font-size: 15px; font-weight: 600; }
	.you :global(svg) { width: 22px; height: 22px; }
	.you span :global(svg) { width: 17px; }
	.you i { font-style: normal; border-radius: 50%; background: var(--cream); color: var(--night); display: grid; place-items: center; aspect-ratio: 1; width: 33px; font-size: 17px; font-weight: 660; text-transform: uppercase; }
	.you[aria-current], .you:hover { color: var(--lamp); }
	nav { position: fixed; z-index: 20; inset: auto 0 0; display: grid; grid-template-columns: repeat(3, 1fr); height: var(--tabs); padding: 3px 14px max(4px, env(safe-area-inset-bottom)); background: #121110; box-shadow: 0 -1px #fff1dc0f; }
	nav a { position: relative; display: grid; justify-items: center; align-content: center; gap: 2px; min-height: 48px; font-size: 13px; font-weight: 550; color: var(--muted); transition: color .22s, transform .22s var(--ease); }
	nav a[aria-current] { color: var(--lamp); }
	nav :global(svg) { width: 22px; height: 22px; transition: transform .28s var(--ease); }
	nav a[aria-current] :global(svg) { transform: translateY(-1px); }
	:global(html[data-typing]) nav, :global(html[data-typing]) header { display: none; }
	@media (min-width: 840px), (min-width: 540px) and (max-height: 510px) {
		nav { inset: calc(var(--bar) / 2) auto auto 50%; transform: translate(-50%, -50%); height: 50px; width: 320px; padding: 4px; border-radius: 19px; background: #26231f; box-shadow: inset 0 1px #fff4df0c; }
		nav::before { content: ''; position: absolute; inset: 4px auto 4px 4px; width: calc((100% - 8px) / 3); transform: translateX(calc(100% * var(--at))); border-radius: 15px; background: var(--cream); transition: transform .37s var(--ease), opacity .2s; }
		nav.away::before { opacity: 0; }
		nav a { min-height: 42px; font-size: 16px; border-radius: 15px; color: var(--pale); }
		nav a:hover { color: #fff; }
		nav a[aria-current] { color: var(--night); font-weight: 625; }
		nav :global(svg) { display: none; }
		.tools { gap: 12px; }
	}
	@media (max-width: 350px) { .you span { display: none; } }
	@media (max-width: 839px) and (min-width: 540px) and (max-height: 510px) {
		nav { width: clamp(244px, 42vw, 282px); border-radius: 17px; }
		nav a { font-size: 15px; }
		.tools { gap: 2px; }
		.you span { display: none; }
	}
	@media (max-width: 539px) and (max-height: 540px) {
		nav { height: calc(54px + env(safe-area-inset-bottom)); padding-top: 1px; }
		nav :global(svg) { width: 18px; height: 18px; }
	}
</style>
