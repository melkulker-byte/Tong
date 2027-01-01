<script lang="ts">
	import { onMount } from 'svelte';
	import { AudioLines, Square } from '@lucide/svelte';

	let { text }: { text: string } = $props();
	let voice = $state.raw<SpeechSynthesisVoice>();
	let playing = $state(false), utterance: SpeechSynthesisUtterance | undefined;

	function stop() {
		if (utterance) {
			utterance.onend = utterance.onerror = null;
			utterance = undefined;
			speechSynthesis.cancel();
		}
		playing = false;
	}
	function listen() {
		if (playing) return stop();
		if (!voice) return;
		const u = new SpeechSynthesisUtterance(text);
		u.voice = voice;
		u.lang = voice.lang;
		u.rate = .88;
		u.onend = u.onerror = () => { playing = false; utterance = undefined; };
		utterance = u;
		playing = true;
		speechSynthesis.speak(u);
	}
	onMount(() => {
		// Practice includes words from personal calls. Use only an installed
		// Spanish voice and keep the interaction available without a network.
		if (!window.speechSynthesis) return;
		const voices = () => {
			voice = speechSynthesis.getVoices().find((v) => v.localService && /^es(-|_|$)/i.test(v.lang));
		};
		voices();
		speechSynthesis.addEventListener('voiceschanged', voices);
		return () => { stop(); speechSynthesis.removeEventListener('voiceschanged', voices); };
	});
</script>

{#if voice}
	<button class="circle" title={playing ? 'Stop' : 'Listen in Spanish'} aria-label={playing ? 'Stop' : 'Listen in Spanish'} onclick={listen} data-cue="none">
		{#if playing}<Square size={16} fill="currentColor" />{:else}<AudioLines size={21} />{/if}
	</button>
{/if}

<style>
	button { position: absolute; z-index: 4; right: 18px; top: 18px; background-color: #100e0bc4; box-shadow: inset 0 0 0 1px #fff3; }
	button:hover { background-color: #201b17ee; }
	@media (max-width: 839px) {
		:global(.solo) button { top: calc(var(--bar) + 4px); }
	}
	@media (max-width: 839px) and (max-height: 650px) {
		:global(.solo) button { top: auto; bottom: 8px; right: 6px; }
	}
	@media (min-width: 568px) and (max-height: 480px) {
		:global(.solo) button { top: 10px; right: 10px; bottom: auto; }
	}
</style>
