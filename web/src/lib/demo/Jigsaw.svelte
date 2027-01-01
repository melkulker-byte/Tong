<script>
  import { cue } from '../diner/audio'

  // The plug and socket use the same cut in opposite directions.
  const piece =
    'M32 0H91C112 0 108 -12 100 -28C85 -62 105 -84 136 -84C167 -84 187 -62 172 -28C164 -12 160 0 181 0H233Q266 0 266 33V89C266 105 278 105 294 98C328 83 350 102 350 133C350 164 328 183 294 168C278 161 266 161 266 177V233Q266 266 233 266H179C159 266 161 254 169 237C181 210 163 182 132 182C102 182 83 210 95 237C103 254 105 266 85 266H33Q0 266 0 233V177C0 161 12 161 28 168C62 183 84 164 84 133C84 102 62 83 28 98C12 105 0 105 0 89V33Q0 0 32 0Z'
</script>

<g transform="translate(496 292) rotate(-10) scale(.94) translate(-302 -98)">
  <g class="pair">
    {#each [false, true] as cream}
      <g transform={cream ? 'translate(270 0)' : undefined}>
        <g class={['piece', { cream }]}>
          <path d={piece} transform="translate(0 14)" fill={cream ? '#b98759' : '#88291d'} />
          <path d={piece} fill={cream ? '#ffe2a8' : '#ea5035'} />
          <path
            d="M7 38Q7 8 36 8H83M198 8H232Q258 8 258 35"
            stroke={cream ? '#fff5d8' : '#ff986c'}
            stroke-width="6"
            stroke-linecap="round"
          />
        </g>
      </g>
    {/each}
    <path
      class="snap"
      d="M236 -34L221 -54M268 -42V-77M300 -34L315 -54"
      stroke="#ffcd87"
      stroke-linecap="round"
      stroke-width="9"
      onanimationstart={() => cue('snap')}
    />
  </g>
</g>

<style>
  .piece {
    transform-origin: 133px 133px;
  }
  .pair {
    transform-origin: 268px 133px;
  }
  .snap {
    transform-origin: 268px 0;
  }
  @media (prefers-reduced-motion: no-preference) {
    .piece {
      animation: align 240ms cubic-bezier(0.46, 0.03, 0.77, 0.48);
    }
    .cream {
      animation-name: insert;
    }
    /* At contact the two pieces share a single impulse and never separate. */
    .pair {
      animation: recoil 300ms ease-out 240ms;
    }
    .snap {
      animation: strike 330ms var(--ease) 240ms backwards;
    }
  }
  @keyframes align {
    from {
      transform: translate(-52px, 18px) rotate(-7deg);
    }
    to {
      transform: none;
    }
  }
  @keyframes insert {
    from {
      transform: translate(92px, -34px) rotate(16deg);
    }
    to {
      transform: none;
    }
  }
  @keyframes recoil {
    22% {
      transform: translate(-6px, 6px) rotate(-1.5deg) scale(0.975, 1.02);
    }
    58% {
      transform: translate(2px, -2px) rotate(0.55deg) scale(1.008, 0.995);
    }
  }
  @keyframes strike {
    from {
      opacity: 0;
      transform: scale(0.4);
    }
    41% {
      opacity: 1;
      transform: scale(1.28);
    }
    to {
      opacity: 1;
      transform: scale(1);
    }
  }
</style>
