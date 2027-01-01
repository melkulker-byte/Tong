<script lang="ts">
	import { hasHaptics, hapticsOn, setHaptics } from './haptics';
	let { demo = false } = $props();
</script>

{#if $hasHaptics}
	<button type="button" class={demo ? 'line' : 'preference'} role="switch" aria-checked={$hapticsOn}
		data-haptic="none" onclick={() => setHaptics(!$hapticsOn)}>
		Haptic feedback<i aria-hidden="true" class={['switch', { on: $hapticsOn }]}></i>
	</button>
{/if}

<style>
	.preference { display: flex; align-items: center; justify-content: space-between; width: 100%; min-height: 52px; padding: 0 12px; font-weight: 545; }
	.preference .switch { width: 44px; height: 26px; padding: 3px; border-radius: 20px; background: #57534f; transition: background .18s; }
	.preference .switch::before { content: ''; display: block; width: 20px; height: 20px; border-radius: 50%; background: var(--cream); transition: transform .22s var(--ease), background .18s; }
	.preference .on { background: var(--lamp); }
	.preference .on::before { transform: translateX(18px); background: var(--ink); }
</style>
