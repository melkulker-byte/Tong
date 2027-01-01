<script>
  import { Volume2, VolumeOff } from '@lucide/svelte'
  import { audible, playback, sound } from './audio.js'

  let { cinematic = false } = $props()
  // Keep the speaker compact while a normal first click wakes the device.
  let stalled = $state(false)
  $effect(() => {
    if ($playback !== 'suspended') {
      stalled = $playback !== 'running' && $playback !== 'idle'
      return
    }
    const timer = setTimeout(() => (stalled = true), 300)
    return () => clearTimeout(timer)
  })
  const needsGesture = $derived($audible && (stalled || (cinematic && $playback === 'idle')))
  const on = $derived($audible && !needsGesture)
</script>

<button
  type="button"
  class={['circle tone', { cinematic, prompt: cinematic && needsGesture }]}
  aria-label={needsGesture ? 'Enable sound' : 'Toggle sound'}
  aria-pressed={on}
  title={on ? 'Mute sound effects' : 'Enable sound effects'}
  data-cue="none"
  onclick={() => sound(!on)}
>
  {#key on}
    <span>{#if on}<Volume2 size={21} />{:else}<VolumeOff size={21} />{/if}</span>
  {/key}
  {#if cinematic}<span class="label" aria-hidden="true">Enable sound</span>{/if}
</button>

<style>
  .tone { background-color: transparent; }
  .tone span:not(.label) { display: flex; animation: settle .23s var(--ease); }
  .tone.cinematic { width: auto; min-width: 44px; gap: 0; padding: 0 11px; border-radius: 24px; }
  .label {
    max-width: 0; opacity: 0; overflow: hidden; white-space: nowrap;
    font-size: 14px; font-weight: 580;
    transition: max-width .29s var(--ease), margin .29s var(--ease), opacity .16s ease;
  }
  .prompt .label { max-width: 7em; margin-inline: 7px 5px; opacity: 1; }
  @media (max-width: 359px) {
    .tone.prompt span:not(.label) { display: none; }
    .prompt .label { margin-inline: 0; }
  }
  @keyframes settle { from { opacity: .5; transform: scale(.72); } }
  @media (hover: hover) { .tone:hover { background: #fff4df15; } }
</style>
