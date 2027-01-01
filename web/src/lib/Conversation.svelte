<script lang="ts">
	import { missions } from './core.ts';
	import type { Mission } from './types/Mission.ts';
	/** What you'll talk about. Without `change`, it's only shown. */
	let { mission, intro = '', disabled, change }: { mission: Mission; intro?: string; disabled: boolean; change?: ((id: string) => Promise<void>) | undefined } = $props();
	let open = $state(false), busy = $state(''), toggle = $state<HTMLButtonElement>();

	async function pick(id: string) {
		if (busy) return;
		busy = id;
		await change?.(id);
		busy = '';
		// The list is about to go, so leave the keyboard somewhere useful.
		toggle?.focus();
		open = false;
	}
</script>

<div class="about">
	<div aria-live="polite"><h1>{mission.title}</h1><p>{intro}{mission.brief}</p></div>
	{#if change}<button class="ghost" bind:this={toggle} {disabled} aria-expanded={open} onclick={() => (open = !open)}>Change<span class="vh"> the conversation</span></button>{/if}
</div>
{#if change && open}
	<div class="others" role="group" aria-label="Other conversations">
		{#each missions.filter((m) => m.id !== mission.id) as m (m.id)}
			<button class="row" data-haptic="step" aria-busy={busy === m.id} disabled={disabled || !!busy} onclick={() => pick(m.id)}><span><b>{m.title}</b>{m.brief}</span></button>
		{/each}
	</div>
{/if}

<style>
	.about { display: grid; grid-template-columns: 1fr auto; gap: 14px; align-items: start; }
	h1 { font-size: clamp(36px, 9vw, 54px); }
	p { grid-row: 2; grid-column: 1 / -1; color: var(--pale); }
	/* Lets the brief run under the button. */
	.about > div { display: contents; }
	.ghost { min-height: 44px; padding: 8px 16px; border-radius: 14px; font-size: 16px; }
	.others { animation: rise .24s var(--ease); border-top: 1px solid var(--edge); }
	@media (max-height: 670px) and (max-width: 899px) { h1 { font-size: 32px; } .about { row-gap: 8px; } }
	@media (max-height: 510px) and (min-width: 540px) { h1 { font-size: 27px; } }
</style>
