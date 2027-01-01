<script>
  import { cue } from '../diner/audio'
</script>

<svg viewBox="-123 -48 246 135" fill="none" aria-hidden="true">
  {#each [false, true] as red}
    {@const body = red ? '#ec5136' : '#fff0c9'}
    {@const trim = red ? '#ffedbc' : '#c34832'}
    <g transform={red ? undefined : 'scale(-1 1)'}>
      <g class="mug">
        <path d="M34 12C68 2 64 47 33 47" stroke={body} stroke-width="9" />
        <path d="M-38 0H38V42Q38 62 21 62H-21Q-38 62-38 42Z" fill={body} />
        <path d="M24 0H38V43Q38 62 21 62H9Q24 59 24 40Z" fill={red ? '#af301c' : '#e5b57f'} />
        <ellipse rx="38" ry="6.8" fill={body} />
        <ellipse rx="33" ry="3.7" fill="#42231a" />
        <path d="M-37 8Q0 18 37 8" stroke={trim} stroke-width="2" />
        <path d="M0 24Q1 34 9 35Q1 36 0 46Q-1 36-9 35Q-1 34 0 24" fill={trim} />
      </g>
    </g>
  {/each}
  <path
    class="spark"
    d="M-15-12L-22-21M0-19V-34M15-12L22-21"
    stroke="#ffcd87"
    stroke-linecap="round"
    stroke-width="5.5"
    onanimationstart={() => cue('clink')}
  />
</svg>

<style>
  svg { display: block; width: 100%; overflow: visible; }
  .mug { transform: translate(41px, 9px) rotate(-13deg); }
  .spark { transform-origin: 0 10px; }

  @media (prefers-reduced-motion: no-preference) {
    /* Both rims meet at 180 ms. The spark and sound share that event. */
    .mug { animation: meet 450ms cubic-bezier(.28,.55,.52,1); }
    .spark { animation: glint 310ms var(--ease) 180ms backwards; }
  }

  @keyframes meet {
    from { transform: translate(54px, 15px) rotate(-3deg); }
    40% { transform: translate(36.5px, 7px) rotate(-16deg); }
    62% { transform: translate(43px, 10px) rotate(-11deg); }
  }

  @keyframes glint {
    from { opacity: 0; transform: scale(.54); }
    42% { opacity: 1; transform: scale(1.13); }
    to { opacity: 1; transform: scale(1); }
  }
</style>
