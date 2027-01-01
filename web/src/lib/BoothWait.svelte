<script lang="ts">
	import { onDestroy, tick } from 'svelte';
	import { Pause, Play, SkipForward } from '@lucide/svelte';
	import Flight from './diner/Flight.svelte';
	import Sound from './diner/Sound.svelte';
	import { cue } from './diner/audio.js';
	import { haptic } from './diner/haptics';
	import Icon from './Icon.svelte';
	import type { Invite } from './types/Invite.ts';

	let { invite, title, matched, partner, finish, reconnecting }: {
		invite: Invite; title: string; matched: boolean; partner?: string;
		finish: () => void; reconnecting: boolean;
	} = $props();

	let ready = $state(false), paused = $state(false), phase = $state('approach');
	let shared = $state(''), field = $state<HTMLInputElement>(), pending = $state(false);
	let timer: ReturnType<typeof setTimeout>;
	const link = $derived(`${location.origin}/booth/${invite.code}`);

	async function share() {
		if (pending) return;
		pending = true;
		clearTimeout(timer);
		try {
			if (navigator.share && matchMedia('(pointer: coarse)').matches) {
				await navigator.share({ title: 'Tong', text: `Practice Spanish with me on Tong: ${title}`, url: link });
				shared = 'Shared';
			} else {
				await navigator.clipboard.writeText(link);
				shared = 'Copied';
			}
			cue('check');
			haptic('success');
			timer = setTimeout(() => (shared = ''), 3200);
		} catch (e) {
			if ((e as Error).name !== 'AbortError') {
				shared = 'manual';
				await tick();
				field?.select();
			} else shared = '';
		} finally { pending = false; }
	}
	onDestroy(() => clearTimeout(timer));
</script>

<section class={['wait', { arriving: matched, out: phase === 'wave' }]} aria-label="Waiting for a friend" data-soundstage>
	<Flight live {matched} bind:paused bind:ready bind:phase {finish} />
	<div class="vignette"></div>
	<div class="top">
		<span>{title}</span>
		{#if matched}
			<button class="skip" onclick={finish}>Skip <SkipForward size={16} /></button>
		{:else}
			{#if ready}
				<button class="circle" aria-label={paused ? 'Resume animation' : 'Pause animation'} title={paused ? 'Resume animation' : 'Pause animation'} onclick={() => (paused = !paused)}>
					{#if paused}<Play fill="currentColor" />{:else}<Pause fill="currentColor" />{/if}
				</button>
			{/if}
			<Sound cinematic />
		{/if}
	</div>
	<div class="invite">
		<h2 role="status">
			{#if matched}{partner ?? 'Your friend'} is here{:else if reconnecting}Reconnecting{:else if invite.mine}Save them a seat{:else}Waiting for {invite.host}{/if}
		</h2>
		{#if !matched && invite.mine}
			{#if shared === 'manual'}
				<label>Copy this invite link<input readonly value={link} bind:this={field} onfocus={(e) => e.currentTarget.select()}/></label>
			{:else}
				<button class="cta" disabled={pending} onclick={share} data-cue="unlock">
					<Icon name={shared ? 'check' : 'share'} />
					<span aria-live="polite">{shared || 'Send the link'}</span>
				</button>
			{/if}
		{/if}
	</div>
</section>

<style>
	.wait, .vignette { position: absolute; inset: 0; }
	.wait { isolation: isolate; z-index: 3; animation: fade .34s ease-out; }
	@keyframes fade { from { opacity: 0; } }
	.vignette { background: linear-gradient(#100a06bb, transparent 22% 50%, #110a07a1 72%, #0e0a08fa 100%); pointer-events: none; }
	.top { position: absolute; inset: max(16px,env(safe-area-inset-top)) var(--gutter) auto; display: flex; align-items: center; gap: 8px; }
	.top span { flex: 1; font-size: 17px; font-weight: 600; }
	.top .circle, .top :global(.tone), .skip { background: #161311bc; box-shadow: inset 0 0 0 1px var(--edge); }
	.top .circle :global(svg) { width: 18px; height: 18px; }
	.skip { display: flex; align-items: center; gap: 8px; min-height: 44px; padding-inline: 16px; border-radius: 22px; }
	.invite { position: absolute; inset: auto var(--gutter) calc(max(24px,env(safe-area-inset-bottom)) + 104px); display: grid; justify-items: center; text-align: center; gap: 18px; }
	.invite h2 { font-size: clamp(29px,min(7.8vw,5.2svh),44px); letter-spacing: -.035em; text-shadow: 0 1px 18px #150903; }
	.invite .cta { width: min(100%,238px); min-height: 54px; }
	.invite label { width: min(100%, 390px); font-size: 15px; }
	.invite input { width: 100%; display: block; margin-top: 6px; border-radius: 13px; padding: 14px; font-size: 16px; color: var(--cream); background: #231e1b; border: 1px solid var(--edge); }
	.arriving .invite { bottom: 18%; animation: rise .26s var(--ease); }
	.vignette, .invite, .top span { transition: opacity .19s ease; }
	.out .vignette, .out .invite, .out .top span { opacity: 0; }
	@media (max-height: 730px) {
		.invite { bottom: calc(max(16px,env(safe-area-inset-bottom)) + 84px); gap: 10px; }
		.invite .cta { min-height: 48px; }
	}
	@media (max-height: 500px) and (min-width: 540px) {
		.top { top: 8px; }
		.invite, .arriving .invite { inset: auto auto max(15px,env(safe-area-inset-bottom)) 16px; max-width: 42%; gap: 9px; justify-items: start; text-align: left; }
		.invite h2 { font-size: 23px; }
		.invite .cta { width: auto; padding-inline: 17px; }
	}
</style>
