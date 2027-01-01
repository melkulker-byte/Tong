<script>
  import { Volume2, VolumeOff } from '@lucide/svelte'
  import { audible, sound } from './audio.js'
</script>

<button
  type="button"
  class="circle tone"
  aria-label="Toggle sound"
  aria-pressed={$audible}
  title={$audible ? 'Mute sound effects' : 'Enable sound effects'}
  data-cue="none"
  onclick={() => sound(!$audible)}
>
  {#key $audible}
    <span>{#if $audible}<Volume2 size={21} />{:else}<VolumeOff size={21} />{/if}</span>
  {/key}
</button>

<style>
  .tone { background-color: transparent; }
  .tone span { display: flex; animation: settle .23s var(--ease); }
  @keyframes settle { from { opacity: .5; transform: scale(.72); } }
  @media (hover: hover) { .tone:hover { background: #fff4df15; } }
</style>
