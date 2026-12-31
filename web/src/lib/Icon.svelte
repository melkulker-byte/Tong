<script lang="ts">
	import { paths, type IconName } from './icons.ts';
	let { name }: { name: IconName } = $props();
</script>

<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{@html paths[name]}</svg>

<style>
	svg { display: block; flex: none; width: 24px; height: 24px; }
</style>
