<script>
  import { Mic, MicOff, Video, VideoOff, ArrowRight, Shield } from '@lucide/svelte'
  import { page, target, profile, popup, go, rated, arriving, reveal } from './store'
  import { ease } from '../diner/flight/motion'
  import Art from './Art.svelte'
  let { mission, peer, goal } = $props()

  // Leave the portrait in place for the iris. Lettering only appears
  // once the moving rim has passed it, even if the film dropped a frame.
  const progress = $derived($page === 'Queue' ? 0 : $arriving ? $reveal : 1)
  const identity = $derived(ease(progress, 0.74, 0.99))
  const briefing = $derived(ease(progress, 0.47, 0.89))
  function join() {
    $profile.won = false
    $profile.timedOut = false
    go('Call')
  }
</script>

<section class="split lobby">
  <div class="match">
    <div class="portrait" data-arrival>
      <div class="orbit"></div>
      <div class="orbit second"></div>
      <Art face={$target} size={174} />
    </div>
    <div class="column identity" style:opacity={identity} style:translate={identity < 1 ? `0 ${(1 - identity) * 6}px` : undefined}>
      <h2>{peer}</h2>
      <span class="small">Spanish · {$profile.level} · {$profile.interest}</span>
      <div class="row"><i class="led"></i>Ready to join</div>
    </div>
  </div>
  <div class="stack briefing" style:opacity={briefing}>
    <div class="mono">Booth 09 <span>/</span> {$rated ? 'Ranked · 03:00' : 'Talk'}</div>
    <h1>{mission}</h1>
    <p>{goal} Only you see this.</p>
    <div class="row gear">
      <button
        class="pill"
        aria-pressed={$profile.mic}
        onclick={() => ($profile.mic = !$profile.mic)}
      >
        {#if $profile.mic}<Mic size={18} /> Mic on{:else}<MicOff size={18} /> Mic off{/if}
      </button>
      <button
        class="pill"
        aria-pressed={$profile.video}
        onclick={() => ($profile.video = !$profile.video)}
      >
        {#if $profile.video}<Video size={18} /> Video on{:else}<VideoOff size={18} /> Video off{/if}
      </button>
    </div>
    <div class="consent">
      <label class="row">
        <input type="checkbox" bind:checked={$profile.consent} /> Allow audio for my private recap
      </label>
      <p class="fine">Both players must agree. This preview uses simulated audio and video.</p>
    </div>
    <button class="primary" data-haptic="press" onclick={join}>
      Join {$rated ? 'match' : 'booth'}
      <ArrowRight size={18} />
    </button>
    <button class="small report" onclick={() => ($popup = 'Safety')}>
      <Shield size={15} />Report or block
    </button>
  </div>
</section>

<style>
  .lobby {
    gap: clamp(40px, 7vw, 110px);
  }
  .match {
    display: grid;
    justify-items: center;
    gap: 28px;
  }
  .portrait {
    pointer-events: none;
    isolation: isolate;
    position: relative;
    display: flex;
    justify-content: center;
    align-items: center;
  }
  .portrait:before {
    content: '';
    position: absolute;
    inset: -70%;
    border-radius: 50%;
    z-index: -1;
    background: radial-gradient(#fa865278, transparent 65%);
  }
  .portrait :global(.face) {
    box-shadow:
      0 0 0 4px #171615,
      0 0 0 5px #fae5bb60;
  }
  .orbit {
    position: absolute;
    z-index: -1;
    width: 188%;
    height: 55%;
    border-radius: 50%;
    border: 1px solid #f3dec365;
    transform: rotate(-15deg);
  }
  .orbit.second {
    width: 220%;
    height: 73%;
    opacity: 0.52;
  }
  .orbit:after {
    content: '';
    position: absolute;
    left: 3%;
    top: 27%;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: #ffe6bb;
    box-shadow: 0 0 7px #ffb361b8;
  }
  .identity {
    gap: 6px;
  }
  .identity h2 {
    font-size: 34px;
  }
  .identity .small,
  .report,
  .briefing p {
    color: var(--soft);
  }
  .identity .row {
    font-size: 14px;
    gap: 10px;
    margin-top: 6px;
  }
  .briefing h1 {
    font-size: clamp(34px, 3.25vw, 48px);
    text-wrap: balance;
    line-height: 1.07;
  }
  .briefing h1 + p {
    font-size: 16px;
    margin-top: -7px;
  }
  .gear {
    padding: 5px 0 4px;
  }
  .gear button {
    flex: 1;
    min-height: 46px;
  }
  .gear .pill[aria-pressed='true'] {
    background-color: #ffffff12;
    color: white;
    border-color: #fff4;
  }
  .gear .pill[aria-pressed='false'] {
    color: #ff9e87;
    border-color: #ff7b5344;
  }
  .consent {
    border-top: 1px solid var(--line);
    padding: 20px 0 4px;
  }
  .consent .row {
    cursor: pointer;
    gap: 10px;
  }
  input {
    accent-color: var(--accent);
  }
  .consent p {
    margin: 6px 0 0 30px;
  }
  .briefing .primary {
    min-height: 52px;
    font-size: 16px;
  }
  .report {
    align-self: center;
    min-height: 44px;
    margin-top: -10px;
  }
  .report:hover {
    color: white;
  }
  @media (max-width: 740px), (max-aspect-ratio: 4/5) {
    .match {
      display: flex;
      gap: 20px;
      justify-content: flex-start;
      border-bottom: 1px solid var(--line);
      padding-bottom: 23px;
    }
    .portrait :global(.face) {
      width: 77px !important;
    }
    .portrait {
      margin-left: 6px;
    }
    .orbit {
      width: 123%;
      height: 108%;
      border-color: #ffe5bf6b;
    }
    .orbit:after {
      top: 25%;
      left: 4%;
      width: 4px;
      height: 4px;
    }
    .orbit.second {
      display: none;
    }
    .identity {
      align-items: flex-start;
      gap: 3px;
    }
    .identity h2 {
      font-size: 25px;
    }
    .identity .row {
      margin: 0;
      font-size: 13px;
    }
    .lobby {
      gap: 24px;
      max-width: 480px;
      margin: auto;
    }
    .briefing h1 {
      font-size: clamp(29px, 7.4vw, 34px);
    }
    .briefing {
      gap: 15px;
    }
    .briefing h1 + p {
      font-size: 15px;
    }
    .consent {
      padding-top: 17px;
    }
  }
  @media (max-height: 750px) {
    :global(.world .stage.prejoin) { padding-block: 6px max(10px, env(safe-area-inset-bottom)); }
    :global(.world .stage.prejoin .back) { margin-bottom: 12px; }
    .lobby { gap: 14px; }
    .match { gap: 15px; padding-bottom: 14px; }
    .portrait :global(.face) { width: 63px !important; }
    .identity h2 { font-size: 21px; }
    .briefing { gap: 12px; }
    .briefing h1 { font-size: clamp(23px, 7vw, 31px); text-wrap: pretty; }
    .gear { padding: 0; }
    .consent { padding-top: 11px; }
    .consent .row { font-size: 14px; }
    .consent p { margin-top: 4px; }
    .briefing .primary { min-height: 48px; }
  }
  @media (max-height: 605px) and (max-width: 520px) {
    .lobby { gap: 9px; }
    .match { padding-bottom: 10px; }
    .identity { gap: 0; }
    .identity .small { font-size: 13px; }
    .briefing { gap: 9px; }
    .briefing h1 + p { margin-top: -3px; }
    .briefing .mono, .consent p { font-size: 13px; }
    .report { margin-top: -6px; }
  }
  @media (max-height: 510px) and (min-width: 521px) {
    :global(.world .stage.prejoin) {
      max-width: 850px;
      padding: 6px 0;
      margin-inline: auto;
      width: min(calc(100% - 2 * var(--g)), 850px);
    }
    :global(.world .stage.prejoin .back) {
      position: absolute;
      top: 6px;
    }
    .lobby {
      display: grid;
      grid-template-columns: minmax(212px,0.9fr) 1.1fr;
      grid-template-rows: 45px auto auto auto;
      align-items: center;
      gap: 7px 18px;
      max-width: none;
    }
    .match {
      display: flex;
      grid-area: 2 / 1;
      padding: 0;
      border: none;
      justify-content: flex-start;
    }
    .portrait :global(.face) { width: 50px !important; }
    .portrait .orbit { width: 119%; height: 112%; }
    .portrait .orbit.second, .briefing .mono { display: none; }
    .identity { align-items: start; gap: 0; }
    .identity .small, .identity .row { font-size: 13px; }
    .briefing { display: contents; }
    .briefing h1 { grid-area: 1 / 2; font-size: 21px; }
    .briefing h1 + p { grid-area: 2 / 2; margin: 0; font-size: 15px; }
    .briefing .gear { grid-area: 3 / 1; gap: 6px; }
    .gear .pill { padding: 6px 8px; font-size: 13px; }
    .consent { grid-area: 3 / 2; padding: 8px 0; }
    .consent .row { font-size: 13px; flex-wrap: nowrap; }
    .consent p { font-size: 13px; line-height: 1.28; }
    .briefing .primary { grid-area: 4 / 2; }
    .report { grid-area: 4 / 1; margin: 0; }
  }
</style>
