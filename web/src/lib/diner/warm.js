// Let the browser finish layout before compiling the two small shaders.
export function warmDiner(withSound = true) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {}
  let idle, timer, stopped = false
  function warm() {
    import('./flight.js').then(({ prepareHalo, prepareLens, prepareEffects }) => {
      if (stopped) return
      if (withSound) prepareEffects()
      prepareHalo()
      prepareLens()
    }).catch(() => { /* The static set remains usable without WebGL. */ })
  }
  if (window.requestIdleCallback) idle = requestIdleCallback(warm, { timeout: 1600 })
  else timer = setTimeout(warm, 340)
  return () => {
    stopped = true
    if (idle !== undefined) cancelIdleCallback(idle)
    clearTimeout(timer)
  }
}
