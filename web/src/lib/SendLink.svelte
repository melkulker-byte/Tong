<script lang="ts">
	import { onDestroy, tick } from 'svelte';
	import { cue } from './diner/audio.js';
	import { haptic } from './diner/haptics';
	import Icon from './Icon.svelte';
	let { code, sent = () => {} }: { code: string; sent?: () => void } = $props();
	let shared = $state(''), field = $state<HTMLInputElement>(), pending = $state(false);
	let timer: ReturnType<typeof setTimeout>;
	const link = $derived(`${location.origin}/booth/${code}`);

	async function share() {
		if (pending) return;
		pending = true;
		clearTimeout(timer);
		try {
			if (navigator.share && matchMedia('(pointer: coarse)').matches) {
				// The conversation can still change after this, so the message doesn't name it.
				await navigator.share({ title: 'Tong', text: 'Practice Spanish with me on Tong', url: link });
				shared = 'Shared';
			} else {
				await navigator.clipboard.writeText(link);
				shared = 'Copied';
			}
			cue('check');
			haptic('success');
			timer = setTimeout(() => (shared = ''), 3200);
			sent();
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

{#if shared === 'manual'}
	<label>Copy this invite link<input readonly value={link} bind:this={field} onfocus={(e) => e.currentTarget.select()}/></label>
{:else}
	<button class="cta" disabled={pending} onclick={share} data-cue="unlock">
		<Icon name={shared ? 'check' : 'share'} />
		<span aria-live="polite">{shared || 'Send the link'}</span>
	</button>
{/if}

<style>
	label { width: min(100%, 390px); font-size: 15px; }
	input { width: 100%; display: block; margin-top: 6px; border-radius: 13px; padding: 14px; font-size: 16px; color: var(--cream); background: #231e1b; border: 1px solid var(--edge); }
</style>
