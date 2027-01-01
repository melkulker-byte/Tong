<script lang="ts">
	import { Pause, Play, SkipForward } from '@lucide/svelte';
	import Flight from './diner/Flight.svelte';
	import Sound from './diner/Sound.svelte';
	import SendLink from './SendLink.svelte';
	import type { Invite } from './types/Invite.ts';

	let { invite, title, matched, partner, finish, reconnecting }: {
		invite: Invite; title: string; matched: boolean; partner?: string;
		finish: () => void; reconnecting: boolean;
	} = $props();

	let ready = $state(false), paused = $state(false), phase = $state('approach');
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
			{#if matched}{partner ?? 'Your friend'} is here{:else if reconnecting}Reconnecting{:else if invite.mine && !invite.saved_for}Save them a seat{:else}Waiting for {invite.mine ? invite.saved_for : invite.host}{/if}
		</h2>
		{#if !matched && invite.mine && !invite.matched && !invite.guest}
			<SendLink code={invite.code} />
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
	.invite :global(.cta) { width: min(100%,238px); min-height: 54px; }
	.arriving .invite { bottom: 18%; animation: rise .26s var(--ease); }
	.vignette, .invite, .top span { transition: opacity .19s ease; }
	.out .vignette, .out .invite, .out .top span { opacity: 0; }
	@media (max-height: 730px) {
		.invite { bottom: calc(max(16px,env(safe-area-inset-bottom)) + 84px); gap: 10px; }
		.invite :global(.cta) { min-height: 48px; }
	}
	@media (max-height: 500px) and (min-width: 540px) {
		.top { top: 8px; }
		.invite, .arriving .invite { inset: auto auto max(15px,env(safe-area-inset-bottom)) 16px; max-width: 42%; gap: 9px; justify-items: start; text-align: left; }
		.invite h2 { font-size: 23px; }
		.invite :global(.cta) { width: auto; padding-inline: 17px; }
	}
</style>
