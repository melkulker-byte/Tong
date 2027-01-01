import { portraitLock, random } from './motion.js'

// Small, non-looping sounds for the cuts. All start in silence so a mix can
// jump to the current film time without replaying a missed impact.
const hz = 32000
let sounds
export function prepareAccents() {
  if (sounds || !window.AudioBuffer) return sounds
  let seed = 1843
  const noise = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2147483648 - 1
  }
  const make = (seconds) =>
    new AudioBuffer({
      length: Math.ceil(seconds * hz),
      sampleRate: hz,
      numberOfChannels: 1,
    })
  // Each tiny contact has its own pitch excursion, attack and decay. A
  // sliding surface bends slightly. A struck foil falls in pitch.
  function fleck(pcm, at, gain, from, to, life, grit) {
    const start = Math.round(at * hz)
    const count = Math.min(pcm.length - start, Math.ceil(7 * life * hz))
    const decay = Math.exp(-1 / (hz * life))
    const glide = Math.exp(-1 / (hz * life * 0.58))
    let phase = 0,
      env = gain,
      delta = from - to,
      dust = 0
    for (let j = 0; j < count; j++) {
      phase += (Math.PI * 2 * (to + delta)) / hz
      dust += 0.58 * (noise() - dust)
      pcm[start + j] += env * Math.min(1, j / 20) * (Math.sin(phase) + grit * dust)
      env *= decay
      delta *= glide
    }
  }
  const snap = make(0.51)
  const body = snap.getChannelData(0)
  fleck(body, 0.071, 0.159, 158, 55, 0.082, 0.145)
  fleck(body, 0.075, 0.085, 89, 41, 0.073, 0.12)
  fleck(body, 0.081, 0.067, 563, 427, 0.013, 1.57)
  fleck(body, 0.092, 0.042, 2504, 2168, 0.014, 1.54)
  fleck(body, 0.108, 0.025, 3231, 3195, 0.034, 0.32)
  fleck(body, 0.084, 0.022, 1147, 1120, 0.054, 0.11)
  fleck(body, 0.089, 0.014, 6311, 5081, 0.017, 0.45)
  const edge = make(0.36)
  const skin = edge.getChannelData(0)
  // A short zip of catching and slipping surfaces. The intervals close
  // toward contact. Beyond it the last few flakes scatter apart.
  for (let i = 0; i < 34; i++) {
    const k = i / 33,
      d = random(i + 31)
    const at = 0.141 * (2 * k - k * k) + 0.004 * d
    const pitch = 1240 + 1690 * k * k + 3195 * d
    fleck(skin, at, 0.009 + 0.024 * k, pitch * 0.972, pitch, 0.002 + 0.005 * random(i + 50), 1.36)
  }
  for (let i = 0; i < 9; i++) {
    const p = 1860 + random(i + 311) * 4900
    fleck(skin, 0.15 + i * i * 0.0021, 0.022 - i * 0.0017, p, p * 0.86, 0.006, 0.53)
  }
  const drops = make(0.43)
  const glass = drops.getChannelData(0)
  // Very short, inharmonic reflections, like grains dragging over a
  // steel edge. The body fades first, the dust hangs in the air longer.
  for (let i = 0; i < 37; i++) {
    const u = i / 36,
      d = random(32 + i)
    const p = 1280 + 930 * (1 - u) ** 2 + 3580 * d
    const velocity = (0.012 + 0.02 * d) * (1 - 0.61 * u)
    fleck(glass, 0.006 + 0.245 * u * u + 0.018 * d, velocity, p * 1.022, p, 0.003 + 0.008 * d, 0.81)
  }
  fleck(glass, 0.033, 0.022, 730, 704, 0.009, 1.1)
  fleck(glass, 0.054, 0.017, 1195, 1186, 0.035, 0.22)
  fleck(glass, 0.078, 0.013, 3125, 3128, 0.052, 0.047)
  fleck(glass, 0.116, 0.009, 4862, 4810, 0.06, 0.06)
  // A few short room returns keep the ticks spatial at phone volume.
  for (const pcm of [skin, body, glass]) {
    for (let i = 0; i < pcm.length - 1451; i++) {
      const sample = pcm[i]
      pcm[i + 471] += sample * 0.127
      pcm[i + 893] -= sample * 0.076
      pcm[i + 1451] += sample * 0.063
    }
  }
  sounds = { snap, edge, drops }
  return sounds
}

// Advance with the renderer. Each cue fires once, even when a hidden tab
// resumes, and an already-started sound belongs to the cancellable mix.
export function accents(source) {
  const buffers = prepareAccents()
  let previous = -1
  return function update({ arrival, seat, shot }) {
    if (!buffers || arrival < 0) return
    const side = seat?.side ?? 1
    const cut = shot.cover - shot.flood
    function play(name, at, gain, pan, rate) {
      if (previous >= at || arrival < at) return
      const buffer = buffers[name]
      const offset = (arrival - at) * rate
      if (offset < buffer.duration - 0.04)
        source(buffer, gain, side * pan, rate, offset, buffer.duration - offset)
    }
    if (seat) {
      play('edge', shot.launch - 0.146, 0.54, -0.35, 1.03)
      play('snap', shot.launch - 0.064, 0.55, 0.14, 1.18)
      play('drops', 2.236, 0.2, 0.36, 1.23)
    }
    // The split edges lead the flash. A low, short pressure wave arrives
    // beneath it. Reflections scatter into the opposite side of the room.
    const light = shot.flood + 0.815 * cut
    const weight = seat ? 1 : 0.72
    play('edge', shot.flood + 0.18 * cut, 0.39, 0.52, 0.91)
    play('edge', light - 0.126, 0.74 * weight, -0.3, 1.26)
    play('snap', light - 0.087, 0.79 * weight, 0.08, 0.87)
    play('drops', light + 0.026, 0.44 * weight, 0.44, 0.85)
    const landing = shot.cover + portraitLock * (shot.end - shot.cover)
    play('drops', landing - 0.035, 0.31 * weight, -0.41, 1.06)
    previous = arrival
  }
}
