<script>
  import { onMount, untrack } from 'svelte'
  import { fullShot, fastShot, stillShot } from './flight/motion.js'
  import { soundscape } from './flight/soundscape.js'
  import { bell } from './audio.js'
  import { haptic } from './haptics'
  import Landmark from './Landmark.svelte'

  // Only the caller can signal a match. In a live room audio and video
  // already flow behind this layer, so the final move is shorter and skippable.
  let {
    matched,
    live = false,
    paused = $bindable(false),
    ready = $bindable(false),
    phase = $bindable('approach'),
    cover = () => {},
    reveal = undefined,
    finish,
  } = $props()

  const preference = matchMedia('(prefers-reduced-motion: reduce)')
  const speed = $derived(live ? 2.16 : 1)
  let canvas, failed = $state(false), covered = $state(false)
  let matchedAt, shot, early, frozenTime, duration = 0
  $effect(() => {
    if (matched) untrack(match)
  })

  function match() {
    if (shot) return
    // Once at the match signal, even for a still arrival. Never on a search loop.
    haptic('match')
    early = duration < 5
    shot = !failed && !paused ? (early ? fastShot : fullShot) : stillShot
    matchedAt = performance.now()
    frozenTime = duration
    if (live && (!ready || paused || document.hidden)) finish()
    else if (!live && shot === stillShot) bell()
  }

  onMount(() => {
    let view, frame, dead = false
    const mix = soundscape()
    let prev = performance.now(), needsDraw = true, cam
    let hiddenAt = document.hidden ? prev : null
    paused = preference.matches
    function visibility() {
      if (document.hidden) {
        hiddenAt = performance.now()
        mix.pause()
        if (shot && live) finish()
      } else if (hiddenAt !== null) {
        prev = performance.now()
        if (shot) matchedAt += prev - Math.max(hiddenAt, matchedAt)
        hiddenAt = null
      }
    }
    function change(e) {
      paused = e.matches
      if (paused && shot) {
        if (live) finish()
        else shot = stillShot
      }
    }
    function fallback(e) {
      view?.dispose()
      view = null
      ready = false
      failed = true
      if (shot) shot = stillShot
      console.warn('Static arrival', e)
    }
    document.addEventListener('visibilitychange', visibility)
    preference.addEventListener('change', change)
    const observer = new ResizeObserver(() => (needsDraw = true))
    observer.observe(canvas)
    import('./flight.js').then(({ flight }) => {
      if (dead) return
      view = flight(canvas)
      prev = performance.now()
    }).catch(fallback)

    function render(now) {
      if (dead) return
      if (document.hidden) {
        frame = requestAnimationFrame(render)
        return
      }
      if (!ready) prev = performance.now()
      now = Math.max(prev, now)
      const a = shot ? Math.max(0, (now - matchedAt) * speed / 1000) : -1
      if (shot) {
        if (a >= shot.end) {
          finish()
          return
        }
        if (a >= shot.cover && !covered) {
          covered = true
          cover()
        }
        if (covered && reveal) reveal((a - shot.cover) / (shot.end - shot.cover))
        if (a >= (shot.flood ?? shot.cover) - .21) phase = 'wave'
        else if (a >= shot.announce) phase = 'found'
      } else if (duration >= 5) phase = 'aisle'
      const dt = Math.max(0, Math.min(.08, (now - prev) / 1000))
      prev = now
      if (view && (!paused || needsDraw)) {
        if (!paused) duration = shot ? frozenTime + a : duration + dt
        else if (duration === 0) duration = 2.25
        try {
          cam = view.frame(duration, shot === stillShot ? -1 : a, early, needsDraw, now)
          ready = true
          needsDraw = false
        } catch (e) {
          fallback(e)
        }
      }
      if (paused || failed || (shot && live)) mix.pause()
      else if (cam) mix.update(cam)
      frame = requestAnimationFrame(render)
    }
    frame = requestAnimationFrame(render)
    return () => {
      dead = true
      observer.disconnect()
      document.removeEventListener('visibilitychange', visibility)
      preference.removeEventListener('change', change)
      cancelAnimationFrame(frame)
      mix.stop()
      view?.dispose()
    }
  })
</script>

<div class={['passage', { covered }]} aria-hidden="true">
  {#if failed}<Landmark />{/if}
  <canvas bind:this={canvas} class={{ active: ready }}></canvas>
</div>

<style>
  .passage, canvas { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
  .passage { background: #100e0c; overflow: clip; }
  .covered { background: transparent; }
  canvas, .covered canvas.active { visibility: hidden; }
  canvas.active { visibility: visible; }
</style>
