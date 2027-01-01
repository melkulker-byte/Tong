<script>
  import Cup from '../diner/Cup.svelte'
  import Jigsaw from './Jigsaw.svelte'
  let { mode, compact = false } = $props()
  const sides = [-1, 1]
</script>

<svg viewBox={compact ? '143 0 714 562' : '0 0 1000 720'} aria-hidden="true" class="prop" fill="none">
  {#if !compact}
    <ellipse cx="495" cy="509" rx={mode === 2 ? 265 : 218} ry="25" fill="#1c1410" opacity=".78"/>
  {/if}
  {#if mode === 1}
    <g transform="translate(487 283) scale(3.88)"><Cup red large /></g>
  {:else if mode === 2}
    <Jigsaw />
  {:else if mode === 3}
    <!-- A pair of vinyl headphones with a phrase between them. -->
    <g transform="rotate(-9 500 290)">
      <path d="M287 356V273C286 9 714 9 713 273V356" stroke="#bd7853" stroke-width="25"/>
      <path d="M287 356V273C286 9 714 9 713 273V356" stroke="#ffe3b4" stroke-width="14"/>
      <path d="M313 181C384 43 616 43 687 181" stroke="#862f24" stroke-width="68" stroke-linecap="round"/>
      <path d="M313 173C384 35 616 35 687 173" stroke="#eb5035" stroke-width="58" stroke-linecap="round"/>
      {#each sides as side}
        <g transform={'translate(500 360) scale('+side+' 1) rotate(-11 181 14)'}>
          <path d="M181 -88Q266 -91 266 -6Q266 92 181 88Z" fill="#b23523"/>
          <rect x="163" y="-99" width="82" height="198" rx="38" fill="#e74d2e"/>
          <rect x="143" y="-107" width="63" height="214" rx="30" fill="#ffe5b5"/>
          <rect x="112" y="-111" width="70" height="222" rx="34" fill="#402d27"/>
          <path d="M126 -52V-77Q128 -100 150 -100" stroke="#7c5340" stroke-width="6" stroke-linecap="round"/>
        </g>
      {/each}
      {#each [19, 33, 53, 26, 42, 14] as h, i}
        <path class="level" d={'M'+(437.5+25*i)+' '+(345-h)+'v'+(2*h)} stroke="#ffd496" stroke-width="11" stroke-linecap="round" style:animation-delay={-i*.28+'s'}/>
      {/each}
    </g>
  {:else}
    <!-- A small league cup cast in warm yellow. -->
    <g transform="translate(500 0)">
      {#each sides as side}
        <path transform={'scale('+side+' 1)'} d="M145 130H215Q248 130 232 180Q213 253 91 265" stroke="#eca553" stroke-width="30" stroke-linecap="round"/>
      {/each}
      <path d="M-23 310H23Q12 396 75 428H-75Q-12 396-23 310" fill="#ef9c44"/>
      <path d="M-154 95Q-147 346 0 346T154 95" fill="#f7b758"/>
      <path d="M47 95H154Q145 344 0 346Q94 296 47 95" fill="#e38334"/>
      <path d="M-134 95H-67Q-79 233-29 309Q-124 270-134 95" fill="#ffcf77"/>
      <rect x="-167" y="76" width="334" height="38" rx="16" fill="#ffda84"/>
      <path d="M0 148Q5 205 57 211Q5 219 0 278Q-5 219-57 211Q-5 205 0 148" fill="#fff6d5"/>
      <rect x="-83" y="416" width="166" height="20" rx="10" fill="#ffce77"/>
      <path d="M-96 436H96L112 489H-112Z" fill="#db462b"/>
      <rect x="-128" y="477" width="256" height="24" rx="11" fill="#a53221"/>
      <rect x="-38" y="446" width="76" height="21" rx="5" fill="#ffd482"/>
    </g>
  {/if}
</svg>

<style>
  .prop { overflow: visible; width: 100%; display: block; }
  .level { transform-origin: 0 345px; animation: pulse 2s ease-in-out infinite; }
  @keyframes pulse { 0%,78%,100% {transform:scaleY(.56)} 36% {transform:scaleY(1.12)} 52% {transform:scaleY(.7)} }
</style>
