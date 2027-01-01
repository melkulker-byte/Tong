<script lang="ts">
	import Icon from './Icon.svelte';
	import type { Live } from './types/Live.ts';
	import type { Mission } from './types/Mission.ts';

	/** What the two of you have to sort out, and the surprise that comes once you have. */
	let { mission, live, clear, open = $bindable(false), tick }: { mission: Mission; live: Live; /** Nothing more urgent is on screen. */ clear: boolean; open?: boolean; tick: (id: string, done: boolean) => void } = $props();

	let toggle = $state<HTMLButtonElement>(), list = $state<HTMLUListElement>();
	/** Once it's out, it stays out, even if someone unticks a goal and the server takes it back. */
	let shown = $state<string | null>(null), met = $state(false);
	$effect(() => {
		if (!live.twist || shown) return;
		shown = live.twist;
		// Whoever ticked the last goal has the list open. Put it away, so the surprise lands for both.
		if (list?.contains(document.activeElement)) toggle?.focus();
		open = false;
	});
	// A server from before twists sends none, and a newer one may send one this tab has never heard of.
	const twist = $derived(mission.twists.find((t) => t.id === shown));
	const settled = $derived(live.goals.length === mission.goals.length);
	const card = $derived(!!twist && !met && !live.twist_done && clear && !open);
	function gotIt() {
		met = true;
		// The button is about to go, so leave the keyboard somewhere useful.
		toggle?.focus();
	}
</script>

{#snippet row(id: string, label: string, done: boolean, disabled = false)}
	<li><button aria-pressed={done} {disabled} onclick={() => tick(id, !done)}><i>{#if done}<Icon name="check" />{/if}</i>{label}</button></li>
{/snippet}

<button class="goals" bind:this={toggle} aria-expanded={open} onclick={() => (open = !open)}>{!settled ? mission.brief : twist && !card && !live.twist_done ? twist.label : 'All three sorted'} <span>{live.goals.length} of {mission.goals.length}</span></button>
{#if open}
	<ul bind:this={list}>
		{#each mission.goals as g (g.id)}{@render row(g.id, g.label, live.goals.includes(g.id))}{/each}
		<!-- The server only takes this tick while all the goals are done. -->
		{#if twist}{@render row(twist.id, twist.label, live.twist_done, !live.twist)}{/if}
	</ul>
{/if}
<div aria-live="polite">
	{#if twist && card}<div class="twist"><p>One more thing</p><b>{twist.label}</b><button onclick={gotIt}>Got it</button></div>{/if}
</div>

<style>
	.goals { padding: 5px 0 8px; min-height: 44px; text-align: left; font-weight: 550; line-height: 1.3; color: #efe8de; }
	.goals span { font-weight: 700; color: var(--lamp); white-space: nowrap; }
	.goals span::after {
		content: ''; display: inline-block; vertical-align: .18em; margin: 0 3px 0 8px; width: 7px; height: 7px;
		border: solid currentColor; border-width: 0 1.8px 1.8px 0; transform: rotate(45deg); transition: transform .24s var(--ease);
	}
	.goals[aria-expanded=true] span::after { transform: translateY(3px) rotate(225deg); }
	ul { display: grid; max-width: 340px; animation: rise .24s var(--ease); padding: 6px; border-radius: 20px; background: rgb(24 20 17 / .92); }
	li button { display: flex; text-align: left; gap: 12px; align-items: center; width: 100%; min-height: 48px; padding: 6px 16px 6px 10px; border-radius: 14px; font-weight: 650; line-height: 1.25; }
	li button:hover:enabled { background: var(--rise); }
	li i { display: grid; flex: none; place-items: center; width: 28px; height: 28px; border-radius: 9px; background: rgb(255 244 223 / .16); }
	li [aria-pressed='true'] i { background: var(--lamp); color: #2a1406; }
	li :global(svg) { width: 18px; height: 18px; }
	.twist { max-width: 340px; margin-top: 8px; padding: 16px; border-radius: 22px; background: var(--cream); color: var(--ink); text-shadow: none; animation: rise .35s var(--ease); }
	.twist p { font-weight: 650; color: #685a4a; }
	.twist b { display: block; margin: 2px 0 12px; font-size: 22px; line-height: 1.15; letter-spacing: -.025em; text-wrap: balance; }
	.twist button { width: 100%; min-height: 48px; border-radius: 14px; background: var(--night); color: var(--cream); font-weight: 700; }
	.twist :focus-visible { outline-color: var(--night); }
	@media (max-width: 899px) { .goals { max-width: 230px; } }
	@media (max-height: 510px) { li button { min-height: 44px; padding-block: 3px; } }
</style>
