<script lang="ts">
	import '../app.css';
	import { onMount } from 'svelte';
	import { fly } from 'svelte/transition';
	import { prefersReducedMotion } from 'svelte/motion';
	import { onNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import Icon from '#lib/Icon.svelte';
	import Looking from '#lib/Looking.svelte';
	import Monogram from '#lib/diner/Monogram.svelte';
	import Sound from '#lib/diner/Sound.svelte';
	import { audible, listenToControls } from '#lib/diner/audio.js';
	import { warmDiner } from '#lib/diner/warm.js';
	import { store, sync } from '#lib/store.svelte.ts';
	import { count } from '#lib/time.ts';
	let { children } = $props();

	const tabs = [['/', 'home', 'Home'], ['/practice', 'practice', 'Practice'], ['/talks', 'talks', 'Talks']] as const;
	const at = $derived(page.url.pathname);
	const calling = $derived(at.startsWith('/booth/') || at === '/partner');
	const demo = $derived(at === '/demo');
	const index = $derived(tabs.findIndex(([href]) => href === '/' ? at === '/' || at === '/invite' : at.startsWith(href)));
	const tab = $derived(tabs[index]?.[0] === at ? tabs[index] : null);

	// Only the tab contents travel. The header and links stay live, even
	// when the user changes direction halfway through the previous move.
	const enterMs = 230;
	let direction = 1, departureY = 0;
	let lastFrame = 0, measureUntil = 0, simplifyUntil = 0;

	// Sample only while switching, across reversals. If a frame costs four
	// beats at 60 Hz, let the highlight carry the rest of this burst alone.
	function measureFrame() {
		const now = performance.now();
		if (!document.hidden && now - lastFrame > 66) simplifyUntil = now + 2000;
		if (now < measureUntil && now >= simplifyUntil) {
			lastFrame = now;
			requestAnimationFrame(measureFrame);
		} else lastFrame = 0;
	}

	onNavigate(({ to }) => {
		direction = Math.sign(tabs.findIndex(([href]) => href === to?.url.pathname) - index);
		departureY = window.scrollY;
	});
	function switchTab(node: HTMLElement) {
		if (document.hidden || prefersReducedMotion.current) return { duration: 0 };
		const now = performance.now();
		if (now < simplifyUntil) {
			simplifyUntil = now + 2000;
			return { duration: 0 };
		}
		measureUntil = now + enterMs;
		if (!lastFrame) {
			lastFrame = now;
			requestAnimationFrame(measureFrame);
		}
		// The router resets scroll for the incoming page. Keep the departing
		// list anchored to the row that was visible before navigation.
		if (node.inert) node.style.top = `${-departureY}px`;
		return fly(node, {
			x: direction * (node.inert ? -10 : 16),
			duration: node.inert ? 160 : enterMs
		});
	}

	// Wait for Home to settle before compiling the film's shaders. The
	// layout can cancel this as soon as we leave, even during Home's exit.
	$effect(() => {
		if (at !== '/') return;
		let cancel: (() => void) | undefined;
		const timer = setTimeout(() => { cancel = warmDiner($audible); }, 360);
		return () => { clearTimeout(timer); cancel?.(); };
	});

	onMount(() => {
		if ('Capacitor' in window) void import('#lib/nativeHaptics.ts').catch(() => {});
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

<!-- A reversed transition can reuse the previous panel without remounting
     its head. Keep the title and SvelteKit announcement with the live tab. -->
<svelte:head>
	{#if tab}<title>{tab[0] === '/' ? 'Tong · Speak Spanish' : `${tab[2]} · Tong`}</title>{/if}
</svelte:head>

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
	<nav aria-label="Main" data-sveltekit-preload-code="eager" style:--at={Math.max(0, index)} class={{ away: index === -1 }}>
		{#each tabs as [href, icon, label], i (href)}
			<a {href} aria-current={index === i ? 'page' : undefined}><Icon name={icon} />{label}</a>
		{/each}
	</nav>
{/if}
<Looking {at} />
{#if demo}
	{@render children()}
{:else}
	<main class={['product', { tabbed: !!tab }]}>
		{#if tab}
			{#key at}
				<div class="tab-panel" transition:switchTab>{@render children()}</div>
			{/key}
		{:else}
			{@render children()}
		{/if}
	</main>
{/if}

<style>
	/* A translated panel must not widen the mobile layout viewport and
	   push the fixed tab bar below the screen. Clip before reaching body. */
	.tabbed { overflow-x: clip; }
	.tab-panel:global([inert]) { position: fixed; inset: 0; overflow: clip; pointer-events: none; }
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
		nav::before { content: ''; position: absolute; inset: 4px auto 4px 4px; width: calc((100% - 8px) / 3); transform: translateX(calc(100% * var(--at))); border-radius: 15px; background: var(--cream); transition: transform .27s var(--ease), opacity .2s; }
		nav.away::before { opacity: 0; }
		/* Keep the letters legible on both sides of the moving highlight. */
		nav a, nav a[aria-current] { min-height: 42px; font-size: 16px; border-radius: 15px; font-weight: 590; color: var(--cream); mix-blend-mode: difference; }
		nav a:hover { color: #fff; }
		@media (forced-colors: active) {
			nav a, nav a[aria-current] { mix-blend-mode: normal; }
			nav a[aria-current] { text-decoration: underline; }
		}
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
