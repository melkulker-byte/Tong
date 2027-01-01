// Split the preparation into idle turns. Touches and layout can run
// between the sound, set, opening frame and shader compilation.
export function warmDiner(withSound = true) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {}
  let idle,
    timer,
    stopped = false
  function schedule(fn, delay = 24) {
    if (window.requestIdleCallback) idle = requestIdleCallback(fn, { timeout: 1600 })
    else timer = setTimeout(fn, delay)
  }
  schedule(() => {
    import('./flight.js')
      .then(({ prepareHalo, prepareLens, prepareEffects, prepareSet, prepareOpening }) => {
        const jobs = [prepareHalo, prepareOpening, prepareSet, prepareLens]
        if (withSound) jobs.unshift(prepareEffects)
        function next() {
          if (stopped) return
          try {
            jobs.shift()()
          } catch {
            /* Each resource can be built on demand. */
          }
          if (jobs.length) schedule(next)
        }
        next()
      })
      .catch(() => {
        /* The static set remains usable without WebGL. */
      })
  }, 340)
  return () => {
    stopped = true
    if (idle !== undefined) cancelIdleCallback(idle)
    clearTimeout(timer)
  }
}
