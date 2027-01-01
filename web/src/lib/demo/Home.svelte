<script>
  import { ArrowRight, ChevronDown, SlidersHorizontal } from '@lucide/svelte'
  import { profile, mode, popup, go, queue } from './store'
  import { modes } from './data'
  import { cue, unlock } from '../diner/audio.js'
  import { haptic } from '../diner/haptics'
  import Night from '../diner/Night.svelte'
  import Landmark from '../diner/Landmark.svelte'
  import Diner from '../diner/Diner.svelte'
  import ModeArt from './ModeArt.svelte'

  let origin, buttons = $state([])
  const current = $derived(modes[$mode])
  const titles = ['There’s a seat free', 'Take a moment', 'Find the words', 'Your turn', 'Three minutes']
  const detail = $derived([
    'Demo',
    $profile.saved.length + ' saved',
    $profile.puzzle + ' Elo',
    3 - new Set([...$profile.duels, ...$profile.blocked]).size + ' waiting',
    $profile.elo + ' Elo',
  ])
  function start() {
    if ($mode === 0 || $mode === 4) queue($mode === 4)
    else go(['', 'Solo', 'Puzzle', 'Duels'][$mode])
  }
  function step(dir) {
    // A swipe or arrow key may be the first gesture, before any clicks.
    unlock()
    $mode = ($mode + dir + modes.length) % modes.length
    haptic('step')
    cue('step')
  }
  function swipe(e) {
    if (!origin) return
    const {clientX,clientY} = e.changedTouches[0]
    const dx = clientX - origin.clientX, dy = clientY - origin.clientY
    origin = null
    if (Math.abs(dx) > Math.max(Math.abs(dy) * 1.4, 55)) step(dx < 0 ? 1 : -1)
  }
  function keyboard(e) {
    if ($popup || e.altKey || e.metaKey || e.ctrlKey) return
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault()
      step(e.key === 'ArrowRight' ? 1 : -1)
      if (e.target.closest('.dock')) buttons[$mode].focus({ preventScroll: true })
    }
  }
</script>

<svelte:window onkeydown={keyboard} />
<svelte:head><title>Tong · {current[0]} demo</title></svelte:head>

<Night />
<main class="landing" ontouchstart={(e) => (origin = e.changedTouches[0])} ontouchend={swipe}>
  <div class="copy" aria-live="polite" aria-atomic="true">
    {#key $mode}
      <div class="reveal">
        <h1>{titles[$mode]}</h1>
        <p>{current[1]}</p>
      </div>
    {/key}
  </div>
  <Landmark>
    {#key $mode}
      <div class="reveal">{#if !$mode}<Diner />{:else}<ModeArt mode={$mode} />{/if}</div>
    {/key}
  </Landmark>
  <div class="join">
    <div class="actions">
      <button class="primary start" onclick={start}>{current[2]}<ArrowRight size={20} /></button>
      <button class="round prefs" aria-label="Preferences" title="Preferences" onclick={() => ($popup = 'Preferences')}>
        <SlidersHorizontal size={20} />
      </button>
    </div>
    <div class="level">
      <button onclick={() => ($popup = 'Language')}>Spanish {$profile.level}<ChevronDown size={15} /></button>
      <span>{detail[$mode]}</span>
    </div>
  </div>
</main>
<footer>
  <div class="dock" style:--index={$mode} role="group" aria-label="Play mode">
    {#each modes as m, i}
      <button aria-pressed={$mode === i} bind:this={buttons[i]} onclick={() => ($mode = i)}>
        {m[0]}
      </button>
    {/each}
  </div>
</footer>

<style>
  .landing { display: grid; grid-template-rows: auto minmax(0,1fr) auto; position: relative; padding: clamp(16px,3.5svh,56px) 0 0; touch-action: pan-y pinch-zoom; }
  .copy, .join { position: relative; z-index: 1; text-align: center; }
  .copy { padding-inline: 20px; }
  h1 { font-size: clamp(49px, min(5.75vw,8.1svh), 84px); letter-spacing: -.042em; }
  .copy p { color: var(--pale); max-width: 50ch; font-size: clamp(17px,1.45vw,21px); margin: 10px auto 0; line-height: 1.3; text-wrap: balance; }
  .join { display: grid; justify-items: center; }
  .actions { display: flex; gap: 10px; justify-content: center; }
  .actions .start { min-width: 215px; height: 56px; font-size: 18px; padding: 0 28px; }
  .actions .prefs { border-radius: 17px; width: 56px; height: 56px; background: #2d2925; box-shadow: none; }
  .level { display: flex; align-items: center; font-size: 15px; color: var(--pale); padding: 5px 0; }
  .level button { min-height: 44px; gap: 4px; padding: 0 10px; }
  .level span { border-left: 1px solid var(--line); line-height: 1; padding: 0 10px; }
  footer { position: relative; padding: clamp(6px,2svh,26px) 14px max(3.5svh,env(safe-area-inset-bottom)); }
  .dock { display: grid; grid-template-columns: repeat(5,1fr); position: relative; width: min(100%,494px); border-radius: 20px; background: #26231f; margin: auto; padding: 4px; }
  .dock::before { content:''; position: absolute; inset: 4px auto 4px 4px; width: calc((100% - 8px) / 5); background: var(--cream); transform: translateX(calc(100% * var(--index))); transition: transform .38s var(--ease); border-radius: 16px; }
  .dock button { position: relative; min-height: 46px; font-size: 16px; color: var(--pale); }
  .dock button[aria-pressed=true] { color: var(--night); font-weight: 640; }
  @media (hover: hover) {
    .level button:hover, .dock button[aria-pressed=false]:hover { color: white; }
    .actions .prefs:hover { background: #3b362f; }
  }
  @media (max-width: 740px), (max-aspect-ratio:4/5) {
    .landing { padding-top: clamp(24px,6svh,74px); }
    h1 { font-size: clamp(34px, 10.3vw, 54px); }
    .copy p { max-width: 32ch; font-size: clamp(16px,4.25vw,19px); }
    .dock button { font-size: clamp(13px,3.85vw,16px); }
    footer { padding-inline: 12px; }
  }
  @media (max-height: 680px) {
    .landing { padding-top: 10px; }
    .join .actions button { height: 48px; }
    .join .actions .prefs { width: 48px; }
    .level { padding: 0; }
    footer { padding-block: 2px max(9px,env(safe-area-inset-bottom)); }
  }
  @media (max-height: 470px) and (min-width: 568px) {
    .landing { grid-template-columns: 1fr 1fr; grid-template-rows: auto auto; align-content: center; gap: 8px; padding-right: 18px; }
    .copy,.join { grid-column: 2; padding: 0; }
    h1 { font-size: 33px; }
    .copy p { display: none; }
    .landing :global(.frame) { grid-area: 1 / 1 / 3 / 2; }
  }
</style>
