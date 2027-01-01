<script>
  import { onMount } from 'svelte'
  import {
    profile,
    page,
    popup,
    target,
    lesson,
    focus,
    go,
    toast,
    practice,
    save,
    score,
  } from './store'
  import { moments, people, time } from './data'
  import { bell, speak } from '../diner/audio'
  import { haptic } from '../diner/haptics'
  import {
    ArrowRight,
    ChevronRight,
    MicOff,
    Mic,
    Volume2,
    Square,
    Shield,
    RotateCcw,
    Send,
  } from '@lucide/svelte'
  import Art from './Art.svelte'
  import Collection from './Collection.svelte'
  const exercises = [
    ['Second Chance', 'Replay a tricky hotel conversation', 0],
    ['Weak Spots', 'Revisit your saved phrases', $profile.saved[0] ?? 3],
    ['Say It Another Way', 'Ask for help without saying ayuda', 5],
    ['Curveball', 'Your friend changes the time · 20 sec', 6],
    ['Warm-up', 'Three quick questions before a call', 2],
    ['Boss Battle', 'Make a case in writing · 90 sec', 0],
  ]
  const placement = $page === 'Placement',
    duel = $page === 'Duel'
  const sequence = placement
    ? [4, 1, 6]
    : $lesson === 'Weak Spots'
      ? [...$profile.saved]
      : $lesson === 'Warm-up'
        ? [2, 4, 3]
        : [$focus]
  let index = $state(0),
    pick = $state(''),
    complete = $state(false),
    tally = 0,
    text = $state(''),
    gap = $state(false),
    reveal = $state(false)
  let left = $state($lesson === 'Curveball' ? 20 : $lesson === 'Boss Battle' ? 90 : 0)
  let recording = $state(false),
    length = $state(0),
    done = $state(false),
    playing = $state(false),
    answer = $state(''),
    correct = $state(false),
    round = $state($profile.puzzle >= 980 ? 3 : 0)
  let filter = $state('Your turn'),
    timer
  const challenges = [
    [
      '¿Quedamos a las ocho?',
      'Your train leaves at eight. Suggest an earlier time.',
      'antes',
      '¿Podemos quedar antes, a las siete?',
      'Offer a time before eight.',
      6,
    ],
    [
      '¿Reservamos el hotel de lujo?',
      'Explain that the hotel costs too much.',
      'presupuesto',
      'Se sale de mi presupuesto.',
      'Say how the price compares with your budget.',
      0,
    ],
    [
      'Estoy en la estación. ¿Y tú?',
      'Tell a friend how you’re getting there.',
      'autobús',
      'Voy en autobús.',
      'Use en for transport.',
      4,
    ],
    [
      'Solo puedo quedar a las ocho. ¿Te sirve?',
      'Your train leaves at eight. Explain the condition for meeting and suggest a backup.',
      'a menos que',
      'No puedo a menos que cambie de tren. ¿Qué tal mañana?',
      'Name a condition and propose another time.',
      7,
    ],
  ]
  const clips = [
    null,
    [
      '¿Qué hacemos este fin de semana?',
      'Make a weekend plan.',
      'Podemos ir a la playa el sábado.',
    ],
    ['¿Vamos al cine esta noche?', 'Pick a film and time.', '¿Vemos una comedia a las siete?'],
    ['¿Qué quieres cenar?', 'Suggest a place to eat.', 'Vamos al café del centro.'],
  ]
  let task = $derived(challenges[round])
  let clip = $derived(clips[$target])
  let id = $derived(sequence[index] ?? 0)
  let m = $derived(moments[id])
  let timed = $derived(!placement && ['Curveball', 'Boss Battle'].includes($lesson))
  let right = $derived(gap ? text.toLowerCase().trim() === 'sale' : pick === m[1])
  let sent = $derived($profile.duels.includes($target))
  let others = $derived(
    [1, 2, 3].filter(
      (i) => !$profile.blocked.includes(i) && $profile.duels.includes(i) === (filter === 'Sent'),
    ),
  )
  function choose(value) {
    pick = value
    if (placement) {
      if (value === m[1]) tally++
      next()
      return
    }
    reveal = true
    haptic(value === m[1] ? 'success' : 'press')
    if (value !== m[1]) save(id)
  }
  function next() {
    if (placement) {
      if (++index >= 3) {
        $profile.level = ['A1', 'A2', 'B1', 'B2'][tally]
        complete = true
      }
      haptic(complete ? 'success' : 'step')
      return
    }
    if (!gap && $lesson === 'Second Chance' && id === 0) {
      haptic('step')
      gap = true
      pick = ''
      reveal = false
      return
    }
    if ($profile.saved.includes(id)) $profile.saved = $profile.saved.filter((i) => i !== id)
    $profile.done = [...new Set([...$profile.done, id])]
    if (index < sequence.length - 1) {
      haptic('step')
      index++
      pick = ''
      reveal = false
      return
    }
    complete = true
    haptic('success')
    bell()
    score($lesson === 'Boss Battle' ? 50 : 15)
  }
  function startAttempt() {
    haptic('press')
    recording = true
    length = 0
    answer = ''
  }
  function stopAttempt() {
    haptic('step')
    recording = false
    answer = duel ? clip[2] : task[3]
  }
  function play(line) {
    clearTimeout(timer)
    playing = true
    speak(line)
    timer = setTimeout(() => (playing = false), 2600)
  }
  function submit() {
    if (duel) {
      $profile.duels = [...new Set([...$profile.duels, $target])]
      score(10)
    } else {
      const line = answer.toLowerCase()
      const targetWord = line.includes(task[2])
      const suitable = [
        /siete|seis|cinco|cuatro|[1-7]|hora antes/,
        /sale|supera|caro|excede|fuera|mayor|no (tengo|entra|cabe)/,
        /en autobús/,
        /a menos que.*[?¿]/,
      ]
      correct = targetWord && suitable[round].test(line)
      $profile.puzzle += correct ? 12 : -6
      if (!correct) save(task[5])
      else score(15)
    }
    done = true
    haptic(duel || correct ? 'success' : 'press')
    bell()
  }
  onMount(() => {
    const tick = setInterval(() => {
      if ($page === 'Practice' && timed && !complete && !right && left > 0) left--
      if (recording && ++length === 30) stopAttempt()
    }, 1000)
    return () => {
      clearInterval(tick)
      clearTimeout(timer)
      window.speechSynthesis?.cancel()
    }
  })
</script>

{#if $page === 'Solo'}
  <Collection title="Solo practice" mode={1} intro="Practice in Spanish at your own pace.">
    {#snippet extra()}<div class="row mono">
        <MicOff size={15} /> Mic off · {$profile.level}
      </div>{/snippet}
    <div class="stack">
      {#each exercises as ex, i}
        <button
          class="line"
          onclick={() => practice(ex[0], ex[2])}
          disabled={i === 1 && !$profile.saved.length}
        >
          <span class="mono num">0{i + 1}</span><span>
            <strong>{ex[0]}</strong><small>
              {i === 1 ? $profile.saved.length + ' ready for review' : ex[1]}
            </small>
          </span>
          <ChevronRight size={19} />
        </button>
      {/each}
    </div>
  </Collection>
{:else if $page === 'Practice' || placement}
  <div class="panel stack">
    <div class="between">
      <span class="mono">{placement ? 'Placement check' : $lesson}</span>
      {#if !complete}<span class="mono">
          {timed ? time(left) : index + 1 + ' / ' + sequence.length}
        </span>{/if}
    </div>
    {#if complete}
      <div class="column center reveal">
        <Art icon={placement ? 1 : 4} size={62} />
        <h1>{placement ? 'Spanish · ' + $profile.level : 'Nicely done.'}</h1>
        <p>
          {placement
            ? 'Your starter path is ready. Change your level anytime.'
            : 'Try it in your next conversation.'}
        </p>
        <button class="primary" onclick={() => go(placement ? 'Solo' : 'Play')}>
          {placement ? 'See starter path' : 'Back to play'}
        </button>
      </div>
    {:else if timed && left === 0 && !right}
      <h2>Time’s up</h2>
      <p>Take another run when you’re ready.</p>
      <button
        class="primary"
        onclick={() => {
          pick = ''
          reveal = false
          left = $lesson === 'Curveball' ? 20 : 90
        }}
      >
        Retry
      </button>
    {:else if !placement && $lesson === 'Boss Battle'}
      <h2>Make your case.</h2>
      <p>
        Your friend wants a €180 hotel. Write a counteroffer in Spanish with a budget and a
        question.
      </p>
      <textarea
        rows="4"
        placeholder="Mi presupuesto…"
        bind:value={text}
        aria-label="Your counteroffer"></textarea>
      <button
        class="primary"
        disabled={!text.trim()}
        onclick={() => {
          if (/presupuesto/i.test(text) && text.includes('?')) next()
          else {
            haptic('press')
            toast('Include presupuesto and ask a question.')
          }
        }}
      >
        Submit argument
      </button>
    {:else if gap}
      <h2>Same idea, new setting.</h2>
      <p>You’re at a market. Complete the phrase for a lamp that’s too expensive.</p>
      <form
        class="stack"
        onsubmit={(e) => {
          e.preventDefault()
          if (right) next()
          else {
            haptic('press')
            save(0)
            toast('Try the third-person form of salir.')
          }
        }}
      >
        <div class="ticket">
          Me encanta la lámpara, pero se <input
            aria-label="Missing word"
            placeholder="…"
            bind:value={text}
          /> de mi presupuesto.
        </div>
        <button class="primary">Check answer</button>
      </form>
    {:else}
      {#key index}<h2>{m[3]}</h2>
        {#if !placement && $lesson === 'Second Chance'}<p class="fine">
            Your first try · {m[0]}
          </p>{/if}
        {#each m[4] as option, i}
          <button class={['option', { selected: pick === option }]} onclick={() => choose(option)}>
            <b>{'ABC'[i]}</b>{option}
          </button>
        {/each}
        {#if reveal}<p class={['feedback', { warn: !right }]} role="status">
            {right ? m[2] : 'Try again. ' + m[2]}
          </p>
          {#if right}<button class="primary" onclick={next}>
              Continue <ArrowRight size={19} />
            </button>{/if}
        {/if}{/key}
    {/if}
  </div>
{:else if $page === 'Duels'}
  <Collection title="Audio duels" mode={3} intro="You have 12 hours to answer each voice note.">
    <div class="tabs">
      {#each ['Your turn', 'Sent', 'Done'] as f}<button
          class="pill"
          aria-pressed={filter === f}
          onclick={() => (filter = f)}
        >
          {f}
        </button>{/each}
    </div>
    {#if filter === 'Done'}
      <div class="line">
        <Art face={3} /><span>
          <strong>Kai · Draw</strong><small>Yesterday · A weekend away · +10 XP</small>
        </span><button
          class="key"
          aria-label="Replay duel"
          onclick={() => play('El sábado voy a la playa. ¿Vienes conmigo?')}
        >
          <Volume2 size={18} />
        </button>
      </div>
    {:else}
      {#each others as i}
        <button
          class="line"
          onclick={() => {
            $target = i
            go('Duel')
          }}
        >
          <Art face={i} /><span>
            <strong>{people[i]}</strong><small>{clips[i][1]}</small>
          </span><small>{filter === 'Sent' ? 'Waiting' : i * 2 + 'h left'}</small><ChevronRight
            size={18}
          />
        </button>
      {:else}<p class="ticket">
          {filter === 'Sent' ? 'Your sent voice notes will appear here.' : 'You’re all caught up.'}
        </p>{/each}
    {/if}
  </Collection>
{:else}
  <div class="panel stack receiver">
    <div class="between">
      <div class="mono">
        {duel ? 'Duel · ' + people[$target] : 'Speaking puzzle · ' + $profile.puzzle + ' Elo'}
      </div>
      {#if duel}<button class="key" aria-label="Safety" onclick={() => ($popup = 'Safety')}>
          <Shield />
        </button>{:else}<Art icon={2} size={40} />{/if}
    </div>
    <div class="transmission column">
      <div class={['signal', { playing }]} aria-hidden="true">
        {#each Array(46) as _, i}
          <i
            style:height={4 + Math.abs(Math.sin(i * 0.53) * Math.cos(i * 0.27)) * 30 + 'px'}
            style:animation-delay={-i * 0.14 + 's'}
          ></i>
        {/each}
      </div>
      <div class="row prompt">
        <button class="key" aria-label="Listen" onclick={() => play(duel ? clip[0] : task[0])}>
          <Volume2 size={20} />
        </button>
        <h3>{duel ? clip[0] : task[0]}</h3>
      </div>
      <p>
        {duel ? clip[1] : task[1]}
        {#if !duel}Use <b>{task[2]}</b>.{/if}
      </p>
    </div>
    {#if done || (duel && sent)}
      {#if duel}
        <h2>Sent to {people[$target]}.</h2>
        <p>{clip[2]}</p>
        <button class="secondary" onclick={() => play(clip[2])}>
          {playing ? 'Playing…' : 'Replay reply'}
        </button>
        <button class="primary" onclick={() => go('Duels')}>Back to duels</button>
      {:else}
        <h2>{correct ? 'Solved · +12 Elo' : 'Try a new angle · −6 Elo'}</h2>
        <p class={['feedback', { warn: !correct }]}>
          {correct
            ? 'You used ' + task[2] + ' in context.'
            : task[4] + ' Example: ' + task[3] + ' Saved to Weak Spots.'}
        </p>
        <button
          class="primary"
          onclick={() => {
            done = false
            answer = ''
            reveal = false
            round = $profile.puzzle >= 980 && round !== 3 ? 3 : (round + 1) % 3
          }}
        >
          Next puzzle <ArrowRight />
        </button>
      {/if}
    {:else if recording}
      <div class="column">
        <div class="wave">
          {#each Array(27) as _, i}<i style:animation-delay={-i * 0.32 + 's'}></i>{/each}
        </div>
        <span class="mono">Simulated recording · {time(length)}</span>
        <button class="primary" onclick={stopAttempt}>
          <Square size={16} fill="currentColor" />Stop
        </button>
      </div>
    {:else if answer || reveal}
      <label>
        Sample transcript<input
          readonly={duel}
          aria-label="Sample transcript"
          bind:value={answer}
          oninput={() => (reveal = true)}
        />
      </label>
      <div class="row">
        <button class="key" aria-label="Listen to reply" onclick={() => play(answer)}>
          <Volume2 />
        </button>
        <button
          class="pill"
          onclick={() => {
            reveal = false
            startAttempt()
          }}
        >
          <RotateCcw size={16} />Retake
        </button>
        <button class="primary" disabled={!answer.trim()} onclick={submit}>
          {duel ? 'Send reply' : 'Check answer'}
          <Send size={16} />
        </button>
      </div>
    {:else}
      <button class="primary" onclick={startAttempt}><Mic size={19} />Record reply</button>
      <p class="fine center">Preview · Simulated voice note, no microphone needed.</p>
    {/if}
  </div>
{/if}

<style>
  .num {
    flex: 0 0 22px !important;
  }
  .option {
    padding: 15px 18px;
    justify-content: flex-start;
    border: 1px solid var(--line);
    text-align: left;
    font-size: 16px;
  }
  .option:hover {
    border-color: #a55d39;
  }
  .option b {
    border-radius: 50%;
    display: grid;
    place-content: center;
    font-size: 13px;
    background: #a77e4630;
    width: 30px;
    height: 30px;
    flex: none;
  }
  .ticket input {
    width: 92px;
    margin: 6px;
  }
  .wave {
    height: 60px;
    display: flex;
    gap: 4px;
    align-items: center;
  }
  .wave i {
    width: 4px;
    background: #d95833;
    height: 50px;
    border-radius: 8px;
    animation: v 0.72s ease-in-out infinite alternate;
  }
  @keyframes v {
    from {
      transform: scaleY(0.12);
    }
    to {
      transform: scaleY(1);
    }
  }
  .row h3 {
    flex: 1;
  }
  label input {
    margin-top: 9px;
  }

  .transmission {
    position: relative;
    isolation: isolate;
    border-radius: 22px;
    overflow: hidden;
    padding: 32px 20px;
    gap: 17px;
    background: radial-gradient(ellipse at 50% -25%, #bd522969, transparent 76%), #211b18;
    box-shadow:
      inset 0 1px #ffe8b63b,
      inset 0 0 0 1px #ffe8b60a;
    color: var(--cream);
    text-align: center;
  }
  .transmission .key {
    color: #fbe4bc;
    border-color: #f7e9cd66;
    background: #ffffff0d;
  }
  .prompt {
    justify-content: center;
    flex-wrap: nowrap;
  }
  .transmission h3 {
    font-size: clamp(23px, 3vw, 33px);
    font-weight: 550;
    letter-spacing: -0.04em;
  }
  .transmission p {
    color: #eddccc;
  }
  .signal {
    display: flex;
    gap: 3px;
    align-items: center;
    height: 40px;
  }
  .signal i {
    background: #ffdbb7;
    box-shadow: 0 0 9px #ff893775;
    width: 2px;
    opacity: 0.75;
    border-radius: 4px;
  }
  .playing i {
    animation: v 0.38s infinite alternate;
  }
  .receiver > .primary {
    align-self: center;
    padding: 16px 30px;
    min-width: 205px;
    margin-top: 8px;
  }
  @media (max-width: 470px) {
    .transmission {
      padding: 24px 13px;
    }
    .signal {
      gap: 2px;
    }
    .transmission .prompt {
      flex-direction: column-reverse;
    }
    .receiver > .primary {
      width: 100%;
    }
  }
</style>
