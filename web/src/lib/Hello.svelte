<script lang="ts">
	// Who you are to the other person. Asked only when you're about to talk to someone.
	import { signUp } from './store.svelte.ts';
	let { title = 'What should we call you?', button = 'Continue' }: { title?: string; button?: string } = $props();
	let name = $state(''), adult = $state(false), oops = $state(''), busy = $state(false);

	async function go(e: SubmitEvent) {
		e.preventDefault();
		if (!name.trim()) return void (oops = 'Type a name first.');
		if (!adult) return void (oops = 'Calls are for people 18 and older.');
		busy = true;
		oops = '';
		try { await signUp(name, adult); } catch (err) { oops = (err as Error).message; } finally { busy = false; }
	}
</script>

<form onsubmit={go} oninput={() => (oops = '')}>
	<h1>{title}</h1>
	<div class="field"><label class="vh" for="name">Your name</label><input id="name" bind:value={name} maxlength="24" autocomplete="given-name" placeholder="Your first name" /></div>
	<label class="check"><input type="checkbox" bind:checked={adult} /><b>I’m 18 or older</b></label>
	{#if oops}<p class="oops" role="alert">{oops}</p>{/if}
	<button class="cta" disabled={busy}>{busy ? 'One moment' : button}</button>
</form>

<style>
	form { display: grid; gap: 14px; }
	.field { grid-template-columns: 1fr; }
</style>
