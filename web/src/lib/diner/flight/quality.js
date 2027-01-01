// Observe delivered frames as well as script time. Raster work can be queued
// asynchronously, so a cheap draw call doesn't necessarily mean a fast frame.
const pixels = [4980000, 2880000, 1480000, 480000, 314000]
const density = [1, 0.84, 0.69, 0.58, 0.45]

export function qualityController(software = false) {
  // Without a hardware context, start conservatively and let a fast vector
  // renderer earn full resolution. A busy GPU can also reach these levels.
  let level = software ? 3 : 0
  const minimum = software ? 18 : 16
  let highRefresh = false,
    steady = 0
  let last,
    next = 0,
    count = 0,
    busy = 0,
    smooth = 0,
    stalls = 0,
    fast = 0
  function change(value, now, delay) {
    level = value
    next = now + delay
    count = busy = smooth = stalls = fast = 0
  }
  function sample(now, cost, allowUpgrade = true) {
    const interval = now - last
    last = now
    // Frames earned in a sparse scene are a poor predictor of how much
    // headroom the open doorway or a bank across the whole room will have.
    if (!allowUpgrade) smooth = 0
    if (!(interval > 0 && interval < 1000) || now < next) return
    // Do not normalize a steady 5–20 fps into a new "healthy" refresh rate.
    // One long GC or resize is harmless. Repeated misses need a fast response.
    stalls = interval > 41 ? stalls + 1 : 0
    if (stalls >= 3 && level < pixels.length - 1) {
      change(Math.min(pixels.length - 1, level + (interval >= 75 ? 2 : 1)), now, 160)
      return
    }
    if (interval < 22) fast++
    // A phone can switch its refresh cap mid-flight in low power mode.
    // Require sustained, inexpensive 30 Hz delivery before accepting it.
    steady = interval > 28 && interval < 38 && cost <= 10.6 ? steady + 1 : 0
    if (steady >= 60) highRefresh = false
    if (cost > 10.6 || interval > 40) busy++
    if (++count < 20) return
    // A consistent 30 Hz display and a 60 Hz one dropping frames are different.
    highRefresh ||= fast >= 16
    const missed = (highRefresh || fast >= 4) && fast < minimum
    if (busy >= 5 || missed) {
      if (level < 2 || (level < 4 && (missed || (busy > 14 && fast < minimum)))) {
        change(level + 1, now, 400)
        return
      }
      smooth = 0
    } else if (allowUpgrade && level && busy <= 1 && (fast >= 19 || (steady >= 60 && !software))) {
      smooth += count
      // Avoid an expensive jump in resolution just as the seat lights up.
      const recovery = level <= 2 ? 160 : software ? 360 : 80
      if (smooth >= recovery) {
        change(level - 1, now, 650)
        return
      }
    } else smooth = 0
    count = busy = fast = 0
  }

  return {
    sample,
    ratio(w, h, dpr) {
      return Math.min(Math.max(dpr, 1.38) * density[level], Math.sqrt(pixels[level] / (w * h)))
    },
    get level() {
      return level
    },
  }
}
