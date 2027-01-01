// Measure both animation cadence and actual CPU work. A browser that is
// capped at 30 Hz in low-power mode should not permanently lose sharpness.
export function qualityController() {
  let level = 0,
    next = 0,
    smooth = 0,
    last
  const windowSize = 24,
    samples = []
  const budget = [6080000, 3490000, 1940000]
  function sample(now, cost) {
    const interval = now - last
    last = now
    if (!(interval > 0 && interval < 150) || now < next) return
    samples.push({ interval, cost })
    if (samples.length < windowSize) return
    const times = samples.map((frame) => frame.interval).sort((a, b) => a - b)
    const normal = times[Math.floor(0.2 * windowSize)]
    const busy = samples.filter(
      (frame) => frame.cost > 10.6 || frame.interval > Math.max(22, normal * 1.58),
    ).length
    if (busy >= 7 && level < 2) {
      level++
      next = now + 750
      smooth = 0
    } else if (!busy && level > 0) {
      smooth += windowSize
      if (smooth >= 144) {
        level--
        next = now + 1200
        smooth = 0
      }
    } else smooth = 0
    samples.length = 0
  }
  function ratio(w, h, dpr) {
    return Math.max(
      0.7,
      Math.min(Math.max(dpr, 1.38) * [1, 0.84, 0.68][level], Math.sqrt(budget[level] / (w * h))),
    )
  }
  return {
    sample,
    ratio,
    get level() {
      return level
    },
  }
}
