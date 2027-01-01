<script>
  // The same sky survives a trip between panels. Tiny variations are
  // repeatable, so resizing does not scatter a new set of stars.
  const fraction = (n) => (((Math.sin(n * 73.129 + 11.38) * 508.7) % 1) + 1) % 1
  const stars = Array.from({ length: 122 }, (_, i) => [
    fraction(i), fraction(i + 180), fraction(i + 360)
  ])
</script>

<div class="night" aria-hidden="true">
  <div class="sky">
    {#each stars as [x, y, power], i}
      <i class={{ bright: i % 27 === 2 }}
        style:left={x * 100 + '%'} style:top={y * 100 + '%'}
        style:opacity={0.18 + power * power * 0.62}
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
    background:
      radial-gradient(ellipse 70% 44% at 50% 51%, #52331f80 0, #2e241f78 38%, transparent 85%),
      linear-gradient(#110f0e 0%, #181512 52%, #100f0e 89%);
  }
  .sky { mask-image: radial-gradient(ellipse 43% 100% at 50% 40%, #0003, #000); bottom: 32%; }
  i {
    position: absolute;
    background: #ffedd1;
    box-shadow: 0 0 4px #ffca8380;
    aspect-ratio: 1;
    border-radius: 50%;
  }
  i.bright {
    background: #fff8e6;
    opacity: .86;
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
  @keyframes twinkle { 0%, 85%, 100% {opacity: .64; transform: scale(.8);} 92% {opacity: 1; transform: scale(1.22);} }
  .earth {
    inset: 68% -25% auto;
    height: 87%;
    border-radius: 50%;
    background: radial-gradient(ellipse 40% 35% at 50% 0, #322117b3, transparent 72%), #100f0e;
    box-shadow: 0 -1px 0  #ffc98938, 0 -18px 84px #f887361b;
    mask-image: linear-gradient(90deg, transparent, black 33% 67%, transparent);
  }
  @media (max-width: 700px) {
    .night { background: radial-gradient(ellipse 85% 37% at 50% 43%, #3a261a, transparent 87%),#110f0e; }
    .sky { bottom: 40%; mask-image: linear-gradient(#0005, #0001 20%, #0001 41%, #000 67%); }
    .earth { top: 57%; left: -75%; right: -75%; }
    i:nth-child(2n) { display: none; }
  }
</style>
