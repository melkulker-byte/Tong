<script>
  import { onDestroy } from 'svelte'
  import { cue } from '../diner/audio'

  let stopMotor
  onDestroy(() => stopMotor?.())
</script>

<svg viewBox="0 0 246 148" fill="none" aria-hidden="true">
  <!-- The start of the leader stays behind the roll, including on the rebound. -->
  <g class="leader">
    <path d="M80 85C133 110 144 47 216 58L232 106C163 91 142 147 80 133Z" fill="#b33423" />
    <path d="M80 82C133 107 144 44 216 55L232 103C163 88 142 144 80 130Z" fill="#ed5237" />
    <path d="M113 91C133 85 138 78 152 74L163 100Q143 109 125 116Z" fill="#71281d" />
    <path d="M159 71Q171 66 186 66L196 91Q183 92 170 97Z" fill="#84291b" />
    <path d="M193 65Q204 64 215 66L223 91Q214 89 203 90Z" fill="#642119" />
    <path
      d="M105 87C146 81 160 53 214 60M112 125C152 120 175 88 225 98"
      stroke="#ffdfa2"
      stroke-width="4.4"
      stroke-dasharray="6.1 6.1"
    />
  </g>

  <g transform="translate(76 70)">
    <circle cx="9" cy="5" r="61" fill="#c34429" />
    <circle cx="6" cy="4" r="60" fill="#8f2c1d" />
    <circle cy="4" r="61" fill="#d79b61" />
    <circle r="61" fill="#ffe6b1" />
    <path d="M-56 -5A56 56 0 0 1 29 -48" stroke="#fff7df" stroke-width="4" stroke-linecap="round" />
    <g class="spool" onanimationstart={() => (stopMotor = cue('reel'))}>
      {#each [0, 72, 144, 216, 288] as angle}
        <g transform={'rotate(' + (angle - 12) + ')'}>
          <circle cy="-34" r="15.8" fill="#ab5b32" />
          <circle cy="-32" r="14.3" fill="#371d16" />
        </g>
      {/each}
    </g>
    <circle r="13.6" fill="#e84d32" />
    <circle r="5" fill="#fff1ca" />
  </g>
  <path
    class="glint"
    d="M166 5Q167 22 182 24Q167 25 166 43Q164 25 150 24Q164 22 166 5"
    fill="#ffcf89"
  />
</svg>

<style>
  svg {
    display: block;
    width: 100%;
    overflow: visible;
  }
  .leader {
    transform-origin: 84px 112px;
  }
  .glint {
    transform-origin: 166px 24px;
  }

  @media (prefers-reduced-motion: no-preference) {
    .spool {
      animation: spin 440ms cubic-bezier(0.28, 0.05, 0.18, 1) 96ms backwards;
    }
    .leader {
      animation: thread 510ms cubic-bezier(0.26, 0.07, 0.22, 1) 96ms backwards;
    }
    .glint {
      animation: flick 255ms var(--ease) 413ms backwards;
    }
  }
  @keyframes spin {
    from {
      transform: rotate(126deg);
    }
    72% {
      transform: rotate(-6deg);
    }
    to {
      transform: rotate(0);
    }
  }
  @keyframes thread {
    from {
      transform: translateX(-25px) rotate(16deg) scaleX(0.48);
    }
    59% {
      transform: rotate(-6deg) scaleX(1.025);
    }
    77% {
      transform: rotate(3deg) scaleX(0.985);
    }
    to {
      transform: none;
    }
  }
  @keyframes flick {
    from {
      opacity: 0;
      transform: scale(0.15) rotate(-28deg);
    }
    48% {
      opacity: 1;
      transform: scale(1.19) rotate(6deg);
    }
    to {
      opacity: 1;
      transform: none;
    }
  }
</style>
