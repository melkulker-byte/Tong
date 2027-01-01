<script>
  import { onMount } from 'svelte'
  import {
    Mic,
    MicOff,
    Video,
    VideoOff,
    PhoneOff,
    Check,
    Shield,
    ArrowRight,
    LifeBuoy,
    Plus,
    Volume2,
  } from '@lucide/svelte'
  import { page, profile, popup, target, rated, go, save, queue, toast, practice } from './store'
  import { moments, people, time } from './data'
  import { bell, speak } from '../diner/audio'
  import Art from './Art.svelte'
  import Lobby from './Lobby.svelte'
  import Diner from '../diner/Diner.svelte'
  const peer = people[$target]
  const missions = {
    Travel: [
      'Choose a weekend hotel.',
      'Your budget is €120 per night.',
      '¿Y si nos quedamos en el Hotel Miramar? Son 180 euros la noche.',
      'A hostel at €95 a night.',
      '¿Qué tal un hostal por 95 euros?',
    ],
    Food: [
      'Pick a place for dinner.',
      'You can spend €20 each.',
      '¿Cenamos en el centro? El menú cuesta 35 euros.',
      'The café at €15 each.',
      '¿Qué tal el café de la esquina? Son 15 euros.',
    ],
    Music: [
      'Plan a night of music.',
      'You have €30 for tickets.',
      '¿Vamos al festival? La entrada cuesta 45 euros.',
      'Jazz tickets at €18 each.',
      '¿Y si vamos al club de jazz? Son 18 euros.',
    ],
  }
  const [mission, goal, first, tip, next] = missions[$profile.interest]
  let hint = $state(0),
    hidden = $state(false),
    step = $state(0),
    seconds = $state(0),
    turn = $state(30),
    mine = $state(true),
    confirm = $state(false)
  let transcript = $state(''),
    resolved = false
  const hints = [
    'Say it’s over budget. Ask for another option.',
    'Se sale de mi…',
    'Se sale de mi presupuesto. ¿Hay otra opción?',
  ]
  let prompt = $derived(step === 0 ? first : step === 1 ? next : '¡Perfecto! Nos vemos allí.')
  let connected = $derived($profile.friends.includes($target))
  function handoff() {
    mine = !mine
    turn = 30
    confirm = false
    if (!mine && $profile.mic) advance()
    bell()
  }
  function advance() {
    if (step === 0) {
      transcript = 'Se sale de mi presupuesto. ¿Hay otra opción?'
      if (!hint) resolved = true
    } else transcript = '¡Vale, me parece bien!'
    step = Math.min(step + 1, 2)
  }
  function rescue() {
    if (hint === hints.length) { hidden = !hidden; return }
    hint++
    save(0)
  }
  function toggle(id) {
    if ($profile.saved.includes(id)) $profile.saved = $profile.saved.filter((v) => v !== id)
    else save(id)
  }
  onMount(() => {
    if ($page === 'Review') {
      const token = setTimeout(() => {
        go('Recap')
        bell()
      }, 1300)
      return () => clearTimeout(token)
    }
    if ($page !== 'Call') return
    const ticker = setInterval(() => {
      if ($page !== 'Call') return
      seconds++
      if ($rated) {
        if (seconds >= 180) {
          $popup = ''
          $profile.won = step === 2
          $profile.elo += $profile.won ? 14 : -10
          $profile.timedOut = true
          go('Review')
        } else if (--turn <= 0 || (!mine && turn <= 23)) handoff()
      }
    }, 1000)
    return () => {
      clearInterval(ticker)
      window.speechSynthesis?.cancel()
      $profile.minutes += Math.floor(seconds / 60)
      $profile.last = { step, seconds, hint, transcript, resolved }
      if (step) {
        $profile.xp += step * 15
        if (resolved) {
          $profile.saved = $profile.saved.filter((i) => i !== 0)
          $profile.done = [...new Set([...$profile.done, 0])]
        }
      }
    }
  })
</script>

{#if $page === 'Unavailable'}
  <div class="panel column center empty">
    <div class="quiet"><Diner /></div>
    <h1>No open booth yet</h1>
    <p>Try a voice note or a quiet exercise while you wait.</p>
    <div class="choices">
      <button class="primary" onclick={() => go('Duels')}>Open duels</button>
      <button class="secondary" onclick={() => go('Solo')}>Practice solo</button>
      <button class="pill" onclick={() => queue($rated)}>Search again</button>
    </div>
  </div>
{:else if $page === 'Lobby' || $page === 'Queue'}
  <Lobby {mission} {peer} {goal} />
{:else if $page === 'Call'}
  <div class="between">
    <div class="row">
      <i class="led"></i><span class="mono">
        {$rated ? 'Ranked' : 'Booth 09'} &nbsp; / &nbsp; {time($rated ? 180 - seconds : seconds)}
      </span>
    </div>
    <button class="darkbtn" onclick={() => ($popup = 'Safety')}><Shield size={18} />Safety</button>
  </div>
  <div class="column mission">
    <h2>{mission}</h2>
    <p>{goal}</p>
  </div>
  <div class="windows">
    {#each [$target, 0] as id}
      <div class={['window', { speaking: $rated ? !!id !== mine : id !== 0 }]}>
        {#if $profile.video}<div
            class={['camera', { warm: id === 0 || id === 3 }]}
            style:background-position={(id % 2) * 100 + '% ' + (id >= 2 ? 100 : 0) + '%'}
          ></div>
        {:else}<Art face={id} size={100} />{/if}
        <span>
          {id ? peer : 'You'}
          {#if !id && (!$profile.mic || !mine)}<MicOff size={15} />{/if}
        </span>
      </div>
    {/each}
  </div>
  <div class="column captions" aria-live="polite">
    {#if transcript}<div class="small">You · {transcript}</div>{/if}
    <button onclick={() => speak(prompt)}>{peer} · {prompt}<Volume2 size={18} /></button>
    {#if $rated}<span class="mono">{mine ? 'Your' : peer + '’s'} turn <span aria-hidden="true">· {turn}s</span>{#if turn === 5}<span class="warning">Five seconds left</span>{/if}</span>
    {:else if hint && !hidden}<span class="tip">{hints[hint - 1]}</span>
    {:else if seconds >= 12 && step === 0 && !hint}<span class="tip">
        Tutor · What’s your spending limit?
      </span>
    {:else if step === 2}<span>{tip}</span>{/if}
  </div>
  <div class="row controls">
    <button
      class="round mini"
      aria-label="Microphone"
      aria-pressed={$profile.mic}
      onclick={() => ($profile.mic = !$profile.mic)}
    >
      {#if $profile.mic && mine}<Mic size={20} />{:else}<MicOff size={20} />{/if}
    </button>
    <button
      class="round mini"
      aria-label="Camera"
      aria-pressed={$profile.video}
      onclick={() => ($profile.video = !$profile.video)}
    >
      {#if $profile.video}<Video size={20} />{:else}<VideoOff size={20} />{/if}
    </button>
    {#if $rated}
      {#if confirm}<div class="handoff">
          <button class="darkbtn" onclick={() => (confirm = false)}> Keep turn </button><button
            class="primary"
            onclick={handoff}
          >
            Confirm pass
          </button>
        </div>
      {:else}<button class="darkbtn" disabled={!mine} onclick={() => (confirm = true)}>
          End turn
        </button>{/if}
    {:else}
      {#if step === 0}
        <button class="darkbtn helper" onclick={rescue}>
          <LifeBuoy size={19} />{['Rescue', 'Starter', 'Sentence', hidden ? 'Show' : 'Hide'][hint]}
        </button>
      {:else}
        <button class="darkbtn helper" onclick={() => speak(transcript)} aria-label="Hear my reply">
          <Volume2 size={18} />My reply
        </button>
      {/if}
      <button
        class="darkbtn demo-reply"
        disabled={!$profile.mic || step === 2}
        onclick={() => {
          advance()
          hint = 0
          hidden = false
        }}
      >
        {#if step === 2}<Check size={17} />Agreed{:else}Demo reply{/if}
      </button>
    {/if}
    <button class="primary leave" aria-label="Leave" onclick={() => ($popup = 'Leave')}>
      <PhoneOff size={20} />
    </button>
  </div>
  <div class="center small demo">
    Simulated call · {$profile.consent ? 'Audio recap enabled' : 'Recording off'}
  </div>
{:else if $page === 'Review'}
  <div class="column waiting">
    <div class="orbit"><Art icon={5} size={46} /></div>
    <h2>Closing your booth…</h2>
  </div>
{:else}
  <div class="panel stack">
    <div class="between">
      <div class="mono">Booth 09 · {time($profile.last?.seconds || 0)} · Private</div>
      <div class="row"><Art face={$target} size={32} />{peer}</div>
    </div>
    <h1>
      {$rated
        ? $profile.won
          ? 'Victory · +14 Elo'
          : $profile.timedOut
            ? 'Time up · −10 Elo'
            : 'Forfeit · −10 Elo'
        : 'Your recap'}
    </h1>
    {#if $profile.last?.step}<p>
        You {$profile.last.resolved ? 'gave your budget without a hint' : 'found another option'}. +{$profile
          .last.step * 15} XP
      </p>{/if}
    {#if !$profile.consent}<p>Recording was off. Your saved rescues are still in Moments.</p>
    {:else}
      <p class="fine">Three sample fixes · Listen to a phrase or save it to Weak Spots.</p>
      {#each moments.slice(0, 3) as m, i}
        <div class="line">
          <button class="key" aria-label={'Play correction ' + (i + 1)} onclick={() => speak(m[1])}>
            <Volume2 size={18} />
          </button>
          <span><small>{m[0]}</small><strong>{m[1]}</strong><small>{m[2]}</small></span>
          <button
            class="key"
            aria-label={'Save phrase ' + (i + 1)}
            aria-pressed={$profile.saved.includes(i)}
            onclick={() => toggle(i)}
          >
            {#if $profile.saved.includes(i)}<Check />{:else}<Plus />{/if}
          </button>
        </div>
      {/each}
    {/if}
    <div class="recap-actions">
      <button class="primary" onclick={() => practice('Second Chance')}>Practice now</button>
      <button
        class="secondary"
        onclick={() => {
          if (connected) go('Friends')
          else {
            $profile.friends = [...$profile.friends, $target]
            toast(peer + ' said yes too. You’re connected!')
          }
        }}
      >
        {connected ? 'View friends' : 'Talk again'}
      </button>
      <button class="secondary" onclick={() => go($rated ? 'Leaderboard' : 'Mentor')}>
        {$rated ? 'Leaderboard' : 'Ask Mentor'}
      </button>
    </div>
  </div>
{/if}

<style>
  .choices {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
    justify-content: center;
  }
  .empty p {
    color: var(--soft);
    margin-bottom: 8px;
    text-wrap: balance;
  }
  .quiet {
    width: min(260px, 60vw);
  }
  .window {
    background: radial-gradient(ellipse at bottom, #96462a, #38231a 70%, #211b18);
    color: #fff6e8;
    border-radius: 22px;
    justify-content: center;
    padding: 36px 10px;
  }

  .mission {
    margin: 18px auto;
    gap: 6px;
    text-align: center;
  }
  .windows {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 16px;
  }
  .window {
    position: relative;
    display: grid;
    place-content: center;
    height: min(41vh, 395px);
    overflow: hidden;
    box-shadow: 0 0 0 1px #fff3;
  }
  .window.speaking {
    box-shadow:
      0 0 0 2px #ffe5ae,
      0 0 30px #fdbc7133;
  }
  .camera {
    position: absolute;
    aspect-ratio: 1;
    min-width: 100%;
    min-height: 100%;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
  }
  .window span {
    position: absolute;
    bottom: 14px;
    left: 14px;
    background: #171514b3;
    border-radius: 60px;
    padding: 6px 12px;
    font-size: 13px;
    display: flex;
    align-items: center;
    gap: 5px;
  }
  .captions {
    padding: 20px 0;
    min-height: 136px;
    text-align: center;
    gap: 9px;
    font-size: 18px;
  }
  .captions .small,
  .demo {
    color: #e5dacf;
  }
  .tip {
    font-size: 15px;
    color: #ffcf95;
  }
  .warning { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .controls { justify-content: center; }
  /* Keep Leave out of the previous hint's hit area, even on the final line. */
  .controls .helper { width: 148px; padding-inline: 8px; }
  .controls .demo-reply { width: 148px; padding-inline: 8px; }
  .handoff {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .recap-actions {
    display: grid;
    gap: 10px;
    grid-template-columns: repeat(3, 1fr);
  }
  .recap-actions button {
    padding-inline: 10px;
  }
  @media (max-width: 580px) {
    .recap-actions {
      grid-template-columns: 1fr 1fr;
    }
    .recap-actions .primary {
      grid-column: 1/-1;
    }
    .handoff {
      order: -1;
      flex-basis: 100%;
    }
    .handoff button {
      flex: 1;
      padding-inline: 10px;
      font-size: 14px;
      min-height: 46px;
    }
  }
  .demo {
    margin-top: 14px;
  }
  .controls .leave { background: var(--stop); color: var(--cream); }
  .controls .leave:hover { background: #b92c1c; }
  .leave {
    min-width: 56px;
    padding: 10px 16px;
  }
  .waiting {
    padding-top: 35svh;
  }
  .orbit {
    animation: spin 2s infinite linear;
  }
  @keyframes spin {
    to {
      transform: rotate(180deg);
    }
  }
  @media (max-width: 760px) {
    .window {
      height: 48vw;
      max-height: 280px;
    }
    .windows {
      gap: 9px;
    }
    .controls .darkbtn {
      padding: 10px 13px;
      font-size: 14px;
    }
    .captions {
      font-size: 16px;
    }
    .line {
      flex-wrap: nowrap;
    }
    .window span {
      left: 9px;
      bottom: 9px;
    }
    .mission {
      margin: 28px auto;
    }
  }

  @media (max-width: 760px) {
    .windows {
      position: relative;
      display: block;
    }
    .window:first-child {
      height: clamp(198px, 36svh, 390px);
    }
    .window:nth-child(2) {
      position: absolute;
      right: 11px;
      top: 11px;
      bottom: auto;
      width: 25%;
      height: auto;
      aspect-ratio: 0.86;
      border-radius: 16px;
      border: 2px solid #fffa;
      box-shadow: 0 4px 12px #1b110933;
    }
    .window:nth-child(2) span {
      font-size: 10px;
      padding: 3px 7px;
      bottom: 6px;
      left: 6px;
    }
    .window:nth-child(2) :global(.face) {
      width: 48px !important;
    }
    .controls {
      gap: 8px;
    }
    .controls .darkbtn {
      font-size: 13px;
      min-height: 44px;
    }
    .controls .helper { width: clamp(101px, 28vw, 119px); padding-inline: 6px; gap: 6px; }
    .controls .demo-reply { width: 122px; }
    .controls .mini {
      height: 44px;
      width: 44px;
    }
    .captions {
      min-height: 136px;
    }
    .controls .leave {
      min-width: 48px;
      padding: 10px 12px;
    }
  }
  @media (max-width: 520px) {
    .controls .demo-reply {
      order: -1;
      flex-basis: 100%;
      font-size: 15px;
    }
    .mission {
      margin: 19px auto;
    }
    .captions {
      padding: 17px 0;
    }
  }
  @media (max-height: 750px) {
    .mission { margin: 10px auto 13px; gap: 4px; }
    .mission h2 { font-size: 22px; }
    .mission p { font-size: 14px; }
    .captions { padding: 11px 0; min-height: 112px; gap: 5px; }
    .captions button { font-size: 15px; }
    .demo { margin-top: 8px; font-size: 13px; }
    .controls {
      position: sticky;
      z-index: 1;
      bottom: 0;
      padding-bottom: max(6px, env(safe-area-inset-bottom));
      background: var(--night);
      box-shadow: 0 -9px 10px -6px var(--night);
    }
  }
  @media (max-height: 685px) and (max-width: 520px) {
    :global(.world .stage[data-view='Call']) { padding-bottom: max(22px, env(safe-area-inset-bottom)); }
    .window:first-child { height: clamp(133px, 29svh, 192px); }
    .window:nth-child(2) { width: 22%; }
    .captions .tip, .captions .small { font-size: 14px; }
    .controls .leave, .controls .demo-reply { min-height: 44px; }
  }
  @media (max-height: 510px) and (min-width: 521px) and (max-width: 760px) {
    .windows .window:nth-child(2) { width: 26%; height: auto; aspect-ratio: .86; }
  }
  @media (max-height: 510px) and (min-width: 521px) {
    :global(.world .stage[data-view='Call']) {
      display: grid;
      grid-template-columns: 0.95fr 1.05fr;
      grid-template-rows: auto 1fr auto auto;
      gap: 8px 20px;
      height: 100dvh;
      padding: max(9px, env(safe-area-inset-top)) 0 max(5px, env(safe-area-inset-bottom));
    }
    .mission { margin: auto; }
    .mission h2 { font-size: 20px; }
    .between .darkbtn { padding: 8px; font-size: 14px; min-height: 44px; }
    .windows { display: flex; gap: 8px; min-height: 0; }
    .windows .window { height: 100%; flex: 1; }
    .between .row { flex-wrap: nowrap; gap: 8px; }
    .between .mono { font-size: 13px; white-space: nowrap; }
    .captions { min-height: 0; overflow-y: auto; padding: 0; font-size: 15px; }
    .captions button { flex: none; margin-top: auto; }
    .captions > :last-child { margin-bottom: auto; }
    .controls, .demo { grid-column: 1 / -1; margin: 0; }
    .controls { position: static; gap: 9px; padding: 0; }
    .controls button { min-height: 44px; }
    .controls .mini { width: 44px; height: 44px; }
    .controls .darkbtn, .controls .primary { padding: 8px 14px; font-size: 14px; }
    .controls .helper { width: 118px; padding-inline: 7px; }
    .controls .demo-reply { width: 118px; }
    .handoff { flex-basis: auto; order: initial; }
    .handoff button { white-space: nowrap; }
  }
</style>
