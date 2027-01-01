<script module>
  // The same sky survives a trip between panels. Tiny variations are
  // repeatable, so resizing does not scatter a new set of stars.
  const fraction = (n) => (((Math.sin(n * 73.129 + 11.38) * 508.7) % 1) + 1) % 1
  const stars = Array.from({ length: 122 }, (_, i) => {
    const x = fraction(i), y = fraction(i + 180)
    // Sample the fade at each star once instead of compositing a
    // screen-sized mask whenever a star twinkles or the page slides.
    const radial = Math.min(1, .2 + .8 * Math.hypot((x - .5) / .43, y - .4))
    // On phones dim the stars behind the headline, then brighten them
    // between 41% and 67% of the way down the sky.
    const vertical = y < .2 ? .33 - 1.3 * y : Math.min(1, .07 + .93 * Math.max(0, (y - .41) / .26))
    return { x, y, power: fraction(i + 360), radial, vertical }
  })
</script>

<div class="night" aria-hidden="true">
  <div class="sky">
    {#each stars as { x, y, power, radial, vertical }, i}
      <i class={{ bright: i % 27 === 2 }}
        style:left={x * 100 + '%'} style:top={y * 100 + '%'}
        style:--power={0.18 + power * power * 0.62}
        style:--radial={radial} style:--vertical={vertical}
        style:animation-delay={-x * 10 + 's'}
        style:width={power > .88 ? '2px' : '1px'}></i>
    {/each}
  </div>
  <div class="earth"></div>
</div>

<style>
  .night, .sky, .earth { position: absolute; inset: 0; pointer-events: none; }
  .night {
    overflow: hidden;
    background: radial-gradient(ellipse 70% 44% at 50% 51%, #352419, #221c18 38%, #191613 70%, #110f0e 98%);
  }
  .sky { z-index: 0; bottom: 32%; }
  i {
    --fade: var(--radial);
    opacity: calc(var(--power) * var(--fade));
    position: absolute;
    background: #ffedd1;
    box-shadow: 0 0 4px #ffca8380;
    aspect-ratio: 1;
    border-radius: 50%;
  }
  i.bright {
    /* Group the moving stars above the still ones. Interleaving them
       makes WebKit composite several sky-sized layers on a tab switch. */
    z-index: 1;
    background: #fff8e6;
    width: 3px !important;
    box-shadow: 0 0 8px 1px #ffefcd7a;
    animation: twinkle 7s ease-in-out infinite;
  }
  .bright::before, .bright::after {
    content: '';
    position: absolute; inset: -4px 1px;
    background: linear-gradient(transparent,#fff7de,transparent);
  }
  .bright::after { transform: rotate(90deg) scaleY(.64); }
  @keyframes twinkle {
    0%, 85%, 100% { opacity: calc(.64 * var(--fade)); transform: scale(.8); }
    92% { opacity: var(--fade); transform: scale(1.22); }
  }
  .earth {
    inset: 68% -25% auto;
    height: 87%;
    border-radius: 50%;
    background: radial-gradient(ellipse 40% 35% at 50% 0, #322117b3, transparent 72%), #100f0e;
    box-shadow: 0 -1px 0  #ffc98938, 0 -18px 84px #f887361b;
    mask-image: linear-gradient(90deg, transparent, black 33% 67%, transparent);
  }
  @media (max-width: 700px) {
    .night { background: radial-gradient(ellipse 85% 37% at 50% 43%, #3a261a, #110f0e 87%); }
    .sky { bottom: 40%; }
    i { --fade: var(--vertical); }
    .earth { top: 57%; left: -75%; right: -75%; }
    i:nth-child(2n) { display: none; }
  }
</style>
