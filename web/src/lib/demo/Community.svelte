<script>
  import { profile, page, popup, go, practice, rated, target, queue } from './store'
  import {
    ArrowRight,
    Calendar,
    Check,
    ChevronRight,
    Link,
    Phone,
    Send,
    Settings,
    Volume2,
  } from '@lucide/svelte'
  import { people, moments } from './data'
  import { speak } from '../diner/audio'
  import Art from './Art.svelte'
  import Collection from './Collection.svelte'
  import Clink from './Clink.svelte'
  import FilmReel from './FilmReel.svelte'
  import { onDestroy, tick } from 'svelte'
  let history = $state(false),
    scope = $state('Global'),
    metric = $state('Elo'),
    query = $state(''),
    thinking = $state(false),
    timer,
    thread = $state()
  let ids = $derived(history ? $profile.done : $profile.saved)
  let leaders = $derived(
    [0, 1, 2, 3]
      .filter((i) => !i || scope === 'Global' || $profile.friends.includes(i))
      .map((i) => ({
        id: i,
        n:
          metric === 'Elo'
            ? [$profile.elo, 1310, 1270, 1208][i]
            : [$profile.xp, 1540, 2300, 1350][i],
      }))
      .sort((a, b) => b.n - a.n),
  )
  let topic = $derived($profile.saved[0] ?? 0)
  function chat(q) {
    if (!q.trim() || thinking) return
    const m = moments[topic],
      reply = /warm|next|practice/i.test(q)
        ? 'Let’s try three quick situations. Start with asking when the train leaves. Try “¿A qué hora sale el tren?”'
        : /progress|week|better/i.test(q)
          ? 'You’ve spoken for ' +
            $profile.minutes +
            ' minutes this week. You’ve reviewed ' +
            $profile.done.length +
            ' phrases. Next time, try using “' +
            m[1] +
            '” without a hint.'
          : 'In your latest saved Moment you said “' + m[0] + '” Try “' + m[1] + '” ' + m[2]
    $profile.chat = [...($profile.chat || []), q]
    query = ''
    thinking = true
    timer = setTimeout(async () => {
      $profile.chat = [...$profile.chat, reply]
      thinking = false
      await tick()
      thread.scrollTop = thread.scrollHeight
    }, 630)
  }
  onDestroy(() => {
    clearTimeout(timer)
    if (thinking) $profile.chat = $profile.chat.slice(0, -1)
  })
</script>

{#if $page === 'Moments'}
  <Collection title="Moments" illustration={FilmReel} intro="The phrases you wanted to say, ready to try again.">
    <div class="tabs">
      <button class="pill" aria-pressed={!history} onclick={() => (history = false)}>
        Weak Spots · {$profile.saved.length}
      </button><button class="pill" aria-pressed={history} onclick={() => (history = true)}>
        Reviewed · {$profile.done.length}
      </button>
    </div>
    {#each ids as id}
      <div class="line">
        <button
          class="key"
          aria-label={'Listen to phrase ' + id}
          onclick={() => speak(moments[id][1])}
        >
          <Volume2 size={18} />
        </button>
        <span><strong>{moments[id][1]}</strong><small>{moments[id][2]}</small></span><button
          class="key"
          aria-label={'Practice phrase ' + id}
          onclick={() => practice('Second Chance', id)}
        >
          <ArrowRight size={18} />
        </button>
      </div>
    {:else}<p class="ticket">
        {history
          ? 'Complete a practice to see your reviewed phrases here.'
          : 'All caught up. Save more moments from your next Talk.'}
      </p>{/each}
    {#if !history && ids.length}<button
        class="primary"
        onclick={() => practice('Weak Spots', ids[0])}
      >
        Review all <ArrowRight size={18} />
      </button>{/if}
  </Collection>
{:else if $page === 'Friends'}
  <Collection
    title="Friends"
    illustration={Clink}
    intro="After a call, you’ll connect if you both choose “Talk again”."
  >
    {#snippet extra()}
      <button class="pill" onclick={() => ($popup = 'Invite')}>
        <Link size={17} /> Invite link
      </button>
    {/snippet}
    {#each $profile.friends as id}
      <div class="line">
        <Art face={id} /><span>
          <strong>{people[id]}</strong><small>
            {$profile.dates[id]
              ? new Date($profile.dates[id]).toLocaleString()
              : 'Spanish · ' + (id === 3 ? 'A2' : 'B1')}
          </small>
        </span>
        <button
          class="key"
          aria-label={'Schedule with ' + people[id]}
          onclick={() => {
            $target = id
            $popup = 'Schedule'
          }}
        >
          <Calendar size={18} />
        </button>
        <button
          class="key"
          aria-label={'Call ' + people[id]}
          onclick={() => {
            $target = id
            $rated = false
            go('Lobby')
          }}
        >
          <Phone size={18} />
        </button>
      </div>
    {:else}<small>No friends yet.</small>{/each}
    <button class="primary" onclick={() => queue()}>
      Meet someone new <ArrowRight size={18} />
    </button>
  </Collection>
{:else if $page === 'Profile'}
  <div class="panel stack">
    <div class="between">
      <div class="row">
        <Art size={64} />
        <div>
          <h2>Alex</h2>
          <small>Spanish · {$profile.level} · Level {1 + Math.floor($profile.xp / 500)}</small>
        </div>
      </div>
      <button class="key" aria-label="Preferences" onclick={() => ($popup = 'Preferences')}>
        <Settings size={19} />
      </button>
    </div>
    <div class="ticket stack">
      <div class="between">
        <h3>{$profile.streak}-day streak</h3>
        <span>{$profile.minutes} min spoken this week</span>
      </div>
      <div class="week">
        {#each ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as d, i}<span>
            {d}<b class={{ lit: i < 6 }}>
              {#if i < 6}<Check size={16} />{/if}
            </b>
          </span>{/each}
      </div>
    </div>
    <div class="stats">
      {#each [['XP', $profile.xp], ['Ranked Elo', $profile.elo], ['Puzzle Elo', $profile.puzzle], ['Assists', $profile.assist]] as stat}<div>
          <small>{stat[0]}</small>
          <h2>{stat[1]}</h2>
        </div>{/each}
    </div>
    {#each ['Leaderboard', 'Language', 'Mentor', 'Try onboarding'] as name}
      <button
        class="line"
        onclick={() => {
          if (name === 'Language' || name === 'Try onboarding')
            $popup = name === 'Language' ? name : 'Welcome'
          else go(name)
        }}
      >
        {name}<ChevronRight size={19} />
      </button>
    {/each}
    {#each $profile.blocked as id}<button
        class="secondary"
        onclick={() => ($profile.blocked = $profile.blocked.filter((b) => b !== id))}
      >
        Unblock {people[id]}
      </button>{/each}
  </div>
{:else if $page === 'Leaderboard'}
  <Collection title="Leaderboard" mode={4} intro="Spanish · Season 01">
    <div class="between">
      <div class="tabs">
        {#each ['Global', 'Friends'] as s}<button
            class="pill"
            aria-pressed={s === scope}
            onclick={() => (scope = s)}
          >
            {s}
          </button>{/each}
      </div>
      <button class="pill" onclick={() => (metric = metric === 'XP' ? 'Elo' : 'XP')}>
        By {metric} ⇄
      </button>
    </div>
    {#each leaders as user, i}
      <div class="line">
        <div class="mono">0{i + 1}</div>
        <Art face={user.id} /><span>
          <strong>{user.id ? people[user.id] : 'You'}</strong>
        </span><strong>{user.n} {metric}</strong>
      </div>
    {/each}
    <button class="primary" onclick={() => queue(true)}>Play ranked</button>
  </Collection>
{:else}
  <div class="panel stack">
    <div class="between">
      <h1>Mentor</h1>
      <button class="pill" onclick={() => ($popup = 'Mentor access')}>
        <Art icon={5} size={18} />{$profile.mentor ? 'Member' : 'Free preview'}
      </button>
    </div>
    <div class="ticket thread stack" bind:this={thread} aria-live="polite">
      <h3>Ready for another try, Alex?</h3>
      <p>
        {moments[topic][3]}
        {$profile.saved.length
          ? 'You saved this one in Moments.'
          : 'Try this sample before your next call.'}
      </p>
      <div class="row">
        <button class="key" aria-label="Listen" onclick={() => speak(moments[topic][1])}>
          <Volume2 size={18} />
        </button><b>{moments[topic][1]}</b>
      </div>
      {#each $profile.chat || [] as line, i}<p class={{ question: i % 2 === 0 }}>{line}</p>{/each}
      {#if thinking}<span>Thinking…</span>{/if}
    </div>
    <div class="row suggestions">
      {#each ['Explain this', 'My progress', 'What’s next?'] as q}<button
          class="pill"
          onclick={() => chat(q)}
        >
          {q}
        </button>{/each}
    </div>
    <form
      class="row"
      onsubmit={(e) => {
        e.preventDefault()
        chat(query)
      }}
    >
      <input placeholder="Ask Mentor…" aria-label="Ask Mentor" bind:value={query} /><button
        class="key"
        disabled={thinking || !query.trim()}
        aria-label="Send"
      >
        <Send size={17} />
      </button>
    </form>
    <button class="primary" onclick={() => practice('Warm-up')}>
      Start a warm-up <ArrowRight size={18} />
    </button>
    <div class="between">
      <p class="fine">Sample replies based on Moments</p>
      {#if $profile.chat?.length}<button
          class="small"
          disabled={thinking}
          onclick={() => ($profile.chat = [])}
        >
          Clear chat
        </button>{/if}
    </div>
  </div>
{/if}

<style>
  .week,
  .stats {
    display: flex;
    justify-content: space-around;
    gap: 8px;
    text-align: center;
  }
  .week span {
    display: grid;
    justify-items: center;
    gap: 6px;
    font-size: 12px;
  }
  .week b {
    width: clamp(24px, 6vw, 36px);
    aspect-ratio: 1;
    border-radius: 50%;
    display: grid;
    place-items: center;
    background: #ffffff12;
  }
  .week .lit {
    color: white;
    background: #e43c24;
  }
  .stats {
    margin: 7px 0;
  }
  .stats h2 {
    margin-top: 6px;
  }
  form input {
    flex: 1;
  }
  .ticket {
    max-height: 36vh;
    overflow-y: auto;
  }
  .thread {
    max-height: clamp(275px, 42svh, 390px);
    line-height: 1.55;
    padding: clamp(18px, 3vw, 28px);
    scrollbar-width: thin;
  }
  .thread b {
    font-weight: 560;
  }
  .suggestions {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 7px;
  }
  .suggestions .pill {
    min-height: 44px;
    padding: 8px 3px;
    font-size: clamp(12px, 3.5vw, 14px);
  }
  .question {
    align-self: flex-end;
    background: #30251c;
    color: #fff3df;
    padding: 10px 16px;
    border-radius: 15px;
    overflow-wrap: anywhere;
  }
  .line {
    flex-wrap: nowrap;
  }
  .ticket b {
    flex: 1;
  }
  @media (max-width: 480px) {
    .stats small {
      font-size: 11px;
    }
    .stats h2 {
      font-size: 22px;
    }
  }
</style>
