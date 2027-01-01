<script lang="ts">
	import { person, type Who } from './people.ts';
	let { who, still = false }: { who: Who; still?: boolean } = $props();
	const art = $derived(person(who));
</script>

<div class={{ still }}>{@html art}</div>

<style>
	div { position: absolute; inset: 0; }
	div :global(svg) { display: block; width: 100%; height: 100%; }
	/* A paused SVG animation still keeps paint layers alive in Firefox.
	   Use its first pose until Practice reveals the answer. */
	div :global(.sway) { transform-origin: 400px 600px; transform: rotate(-1deg); }
	div:not(.still) :global(.sway) { animation: sway 7s ease-in-out infinite alternate; }
	div:not(.still) :global(.eyes) { transform-origin: 400px 262px; animation: blink 5.2s infinite; }
	div :global(.mouth) { transform-origin: 400px 334px; transform: scaleY(.14); }
	@keyframes sway { from { transform: rotate(-1deg); } to { transform: rotate(1.2deg) translateY(4px); } }
	@keyframes blink { 0%, 95%, 100% { transform: none; } 97.5% { transform: scaleY(.1); } }
</style>
