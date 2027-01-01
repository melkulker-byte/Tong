<script>
  import { onMount } from 'svelte'
  import { Pause, Play, X, Check } from '@lucide/svelte'
  import { profile, go, rated, target, arriving, reveal } from './store'
  import { time, people } from './data'
  import { subscribeToMatch } from './matchmaking'
  import Flight from '../diner/Flight.svelte'
  import Sound from '../diner/Sound.svelte'

  let elapsed = $state(0), found = $state(false), phase = $state('approach')
  let ready = $state(false), paused = $state(false), search
  const announced = $derived(phase === 'found' || phase === 'wave')
  const status = $derived(announced ? people[$target] + ' is here'
    : elapsed >= 16 ? 'Widening the search'
    : phase === 'aisle' ? 'Looking for a booth' : 'Finding a partner')

  onMount(() => {
    const start = performance.now()
    const timer = setInterval(() => (elapsed = Math.floor((performance.now() - start) / 1000)), 1000)
    search = subscribeToMatch($profile.search, () => (found = true), () => go('Unavailable'))
    return () => {
      search.cancel()
      clearInterval(timer)
    }
  })
  function finish() {
    if ($arriving) $arriving = false
    else go('Lobby')
  }
</script>

<section class={['cinema', { out: phase === 'wave', landing: $arriving }]}
  inert={$arriving} aria-label="Matchmaking" data-soundstage>
  <Flight matched={found} bind:paused bind:ready bind:phase cover={() => go('Lobby', true)} reveal={reveal.set} {finish} />
  <div class="fade"></div>
  <div class="hud between">
    <div class="mode">{$rated ? 'Ranked' : 'Talk'} <i></i> Demo</div>
    <div class="tools">
      {#if ready}
        <button class="round mini" disabled={found}
          aria-label={paused ? 'Resume animation' : 'Pause animation'}
          title={paused ? 'Resume animation' : 'Pause animation'}
          onclick={() => (paused = !paused)}>
          {#if paused}<Play size={17} fill="currentColor" />{:else}<Pause size={17} fill="currentColor" />{/if}
        </button>
      {/if}
      <Sound cinematic />
    </div>
  </div>
  <div class="status column">
    <div class="elapsed">
      {#if announced}<Check size={16} />Booth 09{:else}<i class="led"></i>{time(elapsed)}{/if}
    </div>
    <h1 aria-live="polite">{#key status}<span class="reveal">{status}</span>{/key}</h1>
    <div class="row">
      <button class="darkbtn" data-haptic="step" data-cue="off" onclick={() => go()}><X size={17}/>Cancel</button>
      {#if !found && ($profile.search === 'Wait' || elapsed > 13)}
        <button class="darkbtn" onclick={() => search.found()}>Simulate match</button>
      {/if}
      {#if !found && elapsed > 14}
        <button class="darkbtn" onclick={() => go('Duels')}>Duels</button>
      {/if}
    </div>
  </div>
</section>

<style>
  .cinema, .fade { position: fixed; inset: 0; }
  .cinema { isolation: isolate; animation: enter .36s ease-out; z-index: 5; }
  .cinema.landing { pointer-events: none; }
  @keyframes enter { from { opacity: .2; } }
  .fade {
    pointer-events: none;
    background: linear-gradient(#100b07a6, transparent 19% 58%, #0e090762 70%, #0b0908f0 98%),
      radial-gradient(ellipse 72% 70% at center, transparent 45%, #05050576);
  }
  .tools, .mode, .elapsed { display: flex; align-items: center; gap: 10px; }
  .mode { font-weight: 575; font-size: 16px; text-shadow: 0 1px 10px #000; }
  .mode i { width: 4px; height: 4px; background: var(--lamp); border-radius: 50%; }
  .tools button, .tools :global(.tone), .status .darkbtn {
    background: #171310a3;
    box-shadow: inset 0 0 0 1px #ffedd733;
    backdrop-filter: blur(10px);
  }
  .tools button:hover, .tools :global(.tone:hover), .status .darkbtn:hover { background: #312923ce; }
  .hud, .status { position: absolute; inset: max(3svh, env(safe-area-inset-top)) var(--g) auto; }
  .status { inset: auto 0 max(6.5svh,env(safe-area-inset-bottom)); text-align: center; gap: 10px; }
  .elapsed { font-size: 16px; font-weight: 550; font-variant-numeric: tabular-nums; color: #f9ebdd; }
  .elapsed .led { animation: breathe 2s ease-in-out infinite; }
  @keyframes breathe { 50% { box-shadow: 0 0 0 5px #ffda9818,0 0 14px #ffce8069; } }
  .status .row { justify-content: center; margin-top: 14px; gap: 10px; }
  .status .darkbtn { padding: 0 22px; min-height: 46px; font-size: 16px; }
  h1 { font-size: clamp(27px,4.6svh,44px); font-weight: 610; line-height: 1.12; letter-spacing: -.027em; }
  h1 span { display: block; }
  /* Keep Cancel tappable through the fade. Visibility removes it from
     keyboard navigation and hit testing exactly when it disappears. */
  .hud, .fade, .status { transition: opacity .32s ease-out, visibility .32s; }
  .out .hud, .out .status, .out .fade { opacity: 0; visibility: hidden; }
  @media (max-width:600px) {
    .hud { top: max(16px,env(safe-area-inset-top)); }
    .tools { gap: 8px; }
    .status { bottom: max(8svh,env(safe-area-inset-bottom)); }
    .status .row { gap: 8px; }
    .status .darkbtn { padding-inline: 15px; min-height: 44px; font-size: 15px; }
    h1 { font-size: clamp(24px,7.65vw,33px); }
    .elapsed { font-size: 15px; }
  }
  @media (max-width: 370px) {
    .status .darkbtn { font-size: 14px; padding-inline: 8px; gap: 4px; }
  }
  @media (max-height:560px) {
    .hud { top: 10px; }
    .status { bottom: 14px; gap: 5px; }
    .status .row { margin-top: 5px; }
    h1 { font-size: 23px; }
  }
</style>
