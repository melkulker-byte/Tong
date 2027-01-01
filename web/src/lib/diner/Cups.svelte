<script>
  import Cup from './Cup.svelte'
  let { pair = false } = $props()
</script>

<svg viewBox="0 0 360 189" aria-hidden="true">
  <ellipse cx="180" cy="149" rx={pair ? 149 : 109} ry="18" fill="#201a15"/>
  {#if pair}
    <g transform="translate(244 85) scale(.91)"><Cup red /></g>
  {/if}
  <g transform={pair ? 'translate(118 101)' : 'translate(178 93) scale(1.1)'}><Cup left={pair}/></g>
</svg>

<style>
  svg { display: block; height: clamp(108px,20svh,181px); max-width: 100%; margin: 0 auto; overflow: visible; }
  :global(html[data-typing]) svg { display: none; }
  @media (max-height: 630px) { svg { height: 89px; } }
  @media (max-height: 490px) { svg { display: none; } }
</style>
