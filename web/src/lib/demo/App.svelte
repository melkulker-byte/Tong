<script>
  import { onMount, tick } from 'svelte'
  import { ArrowLeft, LayoutGrid, Menu } from '@lucide/svelte'
  import { page, popup, note, go, rated, arriving, queue, mode } from './store'
  import { audible, listenToControls } from '../diner/audio'
  import Sound from '../diner/Sound.svelte'
  import { warmDiner } from '../diner/warm.js'
  import './style.css'
  import './screens.css'
  import Art from './Art.svelte'
  import Monogram from '../diner/Monogram.svelte'
  import Overlay from './Overlay.svelte'
  import Community from './Community.svelte'
  import Practice from './Practice.svelte'
  import Session from './Session.svelte'
  import Queue from './Queue.svelte'
  import Home from './Home.svelte'

  let { embedded = false, launch = false } = $props()
  const nav = ['Play', 'Moments', 'Friends', 'Mentor']
  const backTo = { Practice: 'Solo', Duel: 'Duels' }
  let home = $derived($page === 'Play')
  // Layout the demo portrait while the curtain is closed. The same inert
  // DOM is revealed in place, so the cover frame does no component mounting.
  let waiting = $derived($page === 'Queue')
  let stage = $derived(waiting ? 'Lobby' : $page)
  let session = $derived(['Lobby', 'Call', 'Recap', 'Unavailable', 'Review'].includes(stage))
  let busy = $derived(['Call', 'Review'].includes($page))
  let inGame = $derived(
    busy || ['Puzzle', 'Duel', 'Lobby', 'Practice', 'Placement'].includes(stage),
  )
  let screen = $state(), world
  function back() {
    if ($popup) $popup = ''
    else if ($page === 'Call') $popup = 'Leave'
    else if ($page !== 'Review') go(backTo[$page])
  }
  function keyboard(e) {
    if (e.key === 'Escape' && !document.fullscreenElement && !$popup) {
      e.preventDefault()
      back()
    }
  }
  let previous
  $effect(() => {
    const view = $page
    if (view !== 'Play' && view !== 'Queue' && !$arriving) tick().then(() => screen?.focus({ preventScroll: true }))
    if (view === 'Play') {
      document.title = 'Tong · Demo'
      if (previous === 'Queue') tick().then(() => world?.querySelector('.start')?.focus({ preventScroll: true }))
    }
    previous = view
  })
  onMount(() => {
    const remove = embedded ? null : listenToControls()
    const cancelWarm = warmDiner($audible)
    function handleInvite() {
      if (location.hash === '#invite' && !busy && !waiting && !$arriving) {
        $rated = false
        go('Lobby')
      }
    }
    window.addEventListener('hashchange', handleInvite)
    if (location.hash === '#invite') handleInvite()
    else if (launch) {
      $mode = 0
      queue()
    }
    return () => {
      window.removeEventListener('hashchange', handleInvite)
      remove?.()
      cancelWarm()
      window.speechSynthesis?.cancel()
      $popup = $note = ''
      $page = 'Play'
      $arriving = false
    }
  })
</script>

<svelte:window onkeydown={keyboard} />
<div bind:this={world} class={['world', { home, busy, waiting }]}>
  {#if !busy}
    <header inert={waiting || $arriving}>
      {#if embedded}
        <a href="/" class="exit" data-cue="off"><ArrowLeft size={18}/>Exit demo</a>
      {:else}
        <button class="logo" onclick={() => go()} aria-label="Tong home"><Monogram /></button>
      {/if}
      {#if !inGame}
        <nav aria-label="Main">
          {#each nav as label}
            <button
              class={{ active: $page === label }}
              onclick={() => go(label)}
              aria-current={$page === label ? 'page' : undefined}
            >
              {label}
            </button>
          {/each}
        </nav>
      {:else}
        <div class="mono center">
          Spanish <span> / </span>
          {stage === 'Lobby' ? 'Booth 09' : stage}
        </div>
      {/if}
      <div class="account">
        <Sound />
        <button class="user" aria-label="Profile" onclick={() => go('Profile')}>
          <Art size={38} />
        </button>
        <button class="menu" aria-label="Menu" onclick={() => ($popup = 'Menu')}>
          <Menu size={22} />
        </button>
      </div>
    </header>
  {/if}
  {#if home}
    <Home />
  {:else}
    {#key stage}
      <main
        inert={waiting || $arriving}
        bind:this={screen}
        tabindex="-1"
        class={['stage', { live: busy, prejoin: stage === 'Lobby' }]}
        data-view={$page}
      >
        {#if !busy && !nav.includes($page)}
          <button class="back" onclick={back}>
            {#if embedded && !backTo[$page]}<LayoutGrid size={16} />All modes
            {:else}<ArrowLeft size={17} />{backTo[$page] ?? 'Play'}{/if}
          </button>
        {/if}
        {#if session}<Session />
        {:else if ['Solo', 'Practice', 'Puzzle', 'Duels', 'Duel', 'Placement'].includes($page)}<Practice
          />
        {:else}<Community />{/if}
      </main>
    {/key}
  {/if}
  {#if waiting || $arriving}<Queue />{/if}
  {#if $popup}<Overlay />{/if}
  {#if $note}<div class="toast" role="status">{$note}</div>{/if}
</div>
