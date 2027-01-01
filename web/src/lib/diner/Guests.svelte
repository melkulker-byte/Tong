<script>
  // Faces in the windows are cut from the same warm palette as the
  // passengers in the aisle. One seat stays vacant beneath the big lamp.
  const guests = [
    [163, 397, 0.78, '#ce6036', '#5b2d20', '#eca462', true],
    [235, 399, -0.91, '#553432', '#37211d', '#bd7447', false],
    [346, 399, 0.94, '#d98536', '#442624', '#c27950', false],
    [493, 392, 0.88, '#6c3121', '#482424', '#eca56d', true],
    [581, 390, -0.8, '#b85728', '#482116', '#bb6341', false],
    [777, 378, 0.71, '#c97427', '#70321b', '#eca462', false],
    [854, 377, -0.66, '#894b28', '#38211b', '#db9465', true],
  ]
</script>

<g>
  {#each guests as [x, y, s, shirt, hair, face, long], i}
    <g transform={'translate(' + x + ' ' + y + ') scale(' + s + ' ' + Math.abs(s) + ')'}>
      <g class="guest" style:animation-delay={-i * 6.3 + 's'} style:animation-duration={8 + (i % 4) * 1.9 + 's'}>
        <path fill={hair} d={long ? 'M-22 -41Q-24 -77 1 -77Q24 -76 19 -42L11 -12H-34Z' : 'M-19 -50Q-22 -74 -1 -74Q20 -74 18 -57L9 -33H-10Z'}/>
        <path d="M-9 -47H5V-20H-10Z" fill={face} />
        <path d="M-7 -64Q-2 -73 13 -65L17 -56L21 -50L17 -49Q16 -35 8 -34Q-6 -34 -10 -48Q-15 -56 -7 -64" fill={face} />
        <path d="M-19 -46Q-26 -70 -7 -76Q13 -81 21 -63L9 -61L2 -67L-5 -52L-13 -40Z" fill={hair}/>
        <path d="M-20 -62Q-11 -83 12 -71" stroke="#ffa853" stroke-width="1.7" stroke-linecap="round" />
        <circle cx="12" cy="-54" r="1.6" fill="#2d1914"/>
        <path d="M10 -43q3 3 6 0" stroke="#74311b" stroke-width="1.5" />
        <path d="M-27 53Q-31 -27 -10 -30Q-3 -26 5 -30Q20 -24 20 48Z" fill={shirt}/>
        <path d="M-13 -16L-6 -2L18 -3" stroke="#3e1b11" stroke-opacity=".42" stroke-width="11" stroke-linecap="round"/>
        <path d="M-4 -12L3 -3H28" stroke={shirt} stroke-width="10" stroke-linecap="round"/>
        <ellipse cx="30" cy="-5" rx="8" ry="4" fill={face} />
      </g>
    </g>
  {/each}
</g>

<style>
  .guest { transform-origin: 0 0; animation: lean ease-in-out infinite; }
  @keyframes lean {
    0%, 36%, 100% { transform: rotate(-2deg); }
    49%, 69% { transform: rotate(4deg) translateY(1px); }
    55%, 62% { transform: rotate(5deg) translateY(3px); }
  }
</style>
