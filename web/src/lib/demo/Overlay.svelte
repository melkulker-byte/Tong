<script>
  import { onMount } from 'svelte'
  import { X, Check, ChevronRight, ArrowRight } from '@lucide/svelte'
  import { profile, popup, go, target, toast, rated } from './store'
  import { people } from './data'
  import { sound, audible } from '../diner/audio'
  import HapticToggle from '../diner/HapticToggle.svelte'
  import Art from './Art.svelte'
  let box = $state(),
    date = $state(''),
    why = $state('Unkind language'),
    verified = $state(false)
  onMount(() => {
    box.showModal()
  })
  const invite = location.protocol === 'file:' ? '' : location.origin + location.pathname + '#invite'
  const close = () => {
    $popup = ''
  }
  function block() {
    $profile.blocked = [...$profile.blocked, $target]
    $profile.friends = $profile.friends.filter((i) => i !== $target)
    go()
    toast('Blocked on this device')
  }
</script>

<dialog
  bind:this={box}
  oncancel={(e) => {
    e.preventDefault()
    close()
  }}
  aria-label={$popup}
>
  <div class="stack">
    <div class="between">
      <h2>{$popup === 'Menu' ? 'Tong' : $popup}</h2>
      <button class="key" aria-label="Close" onclick={close}><X size={20} /></button>
    </div>
    {#if $popup === 'Menu'}
      {#each ['Play', 'Moments', 'Friends', 'Mentor', 'Profile', 'Leaderboard'] as item}
        <button class="line" data-haptic="step" onclick={() => go(item)}>{item}<ChevronRight /></button>
      {/each}
      <button class="line" onclick={() => ($popup = 'Preferences')}>
        Preferences <ChevronRight />
      </button>
    {:else if $popup === 'Preferences'}
      {#each [['mic', 'Microphone'], ['video', 'Video'], ['consent', 'Allow audio for recaps'], ['sound', 'Sound effects']] as item}
        <button
          class="line"
          role="switch"
          aria-checked={item[0] === 'sound' ? $audible : $profile[item[0]]}
          data-cue={item[0] === 'sound' ? 'none' : undefined}
          onclick={() => {
            if (item[0] === 'sound') sound(!$audible)
            else $profile[item[0]] = !$profile[item[0]]
          }}
        >
          {item[1]}<i class={['switch', { on: item[0] === 'sound' ? $audible : $profile[item[0]] }]}></i>
        </button>
      {/each}
      <HapticToggle demo />
      <label>
        Conversation topic<select bind:value={$profile.interest}>
          <option>Travel</option><option>Food</option><option>Music</option>
        </select>
      </label>
      <label>
        Preview matchmaking<select bind:value={$profile.search}>
          <option value="Auto">Standard search</option><option value="Quick">
            Quick match
          </option><option value="Wait">Wait until I simulate a match</option><option value="Empty">
            No partner available
          </option>
        </select>
      </label>
      {#if document.fullscreenEnabled}
        <button class="line" aria-pressed={!!document.fullscreenElement} onclick={async () => {
          try {
            if (document.fullscreenElement) await document.exitFullscreen()
            else await document.documentElement.requestFullscreen()
            close()
          } catch { toast('Full screen isn’t available here.') }
        }}>Full screen<ChevronRight /></button>
      {/if}
      <p class="fine">
        Simulated calls and recordings. The preview never accesses your camera or microphone.
      </p>
      <button class="primary" onclick={close}>Done</button>
    {:else if $popup === 'Language'}
      <div class="row"><i class="flag"></i>Spanish · Choose your level</div>
      {#each ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as level, i}
        <button
          class="line"
          onclick={() => {
            $profile.level = level
            close()
          }}
        >
          {level} · {[
            'Beginner',
            'Elementary',
            'Intermediate',
            'Upper intermediate',
            'Advanced',
            'Proficient',
          ][i]}{#if $profile.level === level}<Check size={19} />{/if}
        </button>
      {/each}
      <button class="secondary" onclick={() => go('Placement')}>Take placement check</button>
    {:else if $popup === 'Safety'}
      <p>Leave at any time. {people[$target]} won’t see your report.</p>
      <select aria-label="Reason" bind:value={why}>
        <option>Unkind language</option><option>Inappropriate video</option><option>Spam</option>
      </select>
      <button
        class="primary"
        onclick={() => {
          go()
          toast('Demo report saved locally')
          $profile.report = why
        }}
      >
        Report and leave
      </button>
      <button class="secondary" onclick={block}>Block {people[$target]}</button>
    {:else if $popup === 'Leave'}
      <p>
        {$rated
          ? 'Leaving before the clock runs out forfeits this match.'
          : 'Your partner will leave the booth too.'}
      </p>
      <button
        class="primary"
        onclick={() => {
          if ($rated) $profile.elo -= 10
          go('Review')
        }}
      >
        {$rated ? 'Forfeit match' : 'End conversation'}
      </button>
      <button class="secondary" onclick={close}>Keep talking</button>
    {:else if $popup === 'Schedule'}
      <p>Plan your next talk with {people[$target]}.</p>
      <input aria-label="Session time" type="datetime-local" bind:value={date} />
      <button
        class="primary"
        disabled={!date || new Date(date) <= new Date()}
        onclick={() => {
          $profile.dates[$target] = date
          close()
          toast('Practice scheduled locally')
        }}
      >
        Schedule practice
      </button>
      {#if $profile.dates[$target]}<button
          class="secondary"
          onclick={() => {
            delete $profile.dates[$target]
            $profile.dates = { ...$profile.dates }
            close()
          }}
        >
          Cancel session
        </button>{/if}
    {:else if $popup === 'Welcome'}
      <p>
        Start speaking Spanish with another learner. Calls are for verified adults. You control your
        camera, mic and audio consent.
      </p>
      <label class="row"><input type="checkbox" bind:checked={verified} />I’m 18 or older</label>
      <button disabled={!verified} class="primary" onclick={() => go('Placement')}>
        Try sample account <ArrowRight />
      </button>
    {:else if $popup === 'Mentor access'}
      <Art icon={5} size={54} />
      <p>
        Keep your coach across sessions. Get warm-ups built from your history and see patterns in
        the phrases you miss.
      </p>
      <button
        class="primary"
        onclick={() => {
          $profile.mentor = true
          close()
          toast('Mentor preview unlocked')
        }}
      >
        Preview membership
      </button>
      <p class="fine">Demo only · No payment</p>
    {:else if $popup === 'Invite'}
      {#if invite}
        <p>Share this demo booth with a friend. Each visitor gets a simulated partner.</p>
        <input readonly value={invite} aria-label="Invite link" />
        <button
          class="primary"
          onclick={async () => {
            try {
              await navigator.clipboard.writeText(invite)
              toast('Link copied')
              close()
            } catch {
              toast('Select the link to copy it')
            }
          }}
        >
          Copy invite link
        </button>
      {:else}
        <p>You can try a booth with a simulated partner here. Open the web demo to share a link.</p>
        <button class="primary" onclick={() => { $rated = false; go('Lobby') }}>
          Open sample booth <ArrowRight size={18}/>
        </button>
      {/if}
    {/if}
  </div>
</dialog>
