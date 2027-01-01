// Body, weight, lip and decay of a ceramic key, then time and energy of
// its return. These are impulse responses, not looped UI samples. Render
// each response once per AudioContext at the device sample rate.
const shapes = {
  tap:   [291, 0.153, 1830, 0.043, 0.009, 0.012, 0.18],
  step:  [384, 0.128, 2390, 0.039, 0.008, 0.016, 0.24],
  press: [188, 0.206, 1446, 0.046, 0.009, 0.028, 0.42],
  hint:  [339, 0.132, 1755, 0.041, 0.018, 0.009, 0.11],
  on:    [344, 0.161, 2140, 0.044, 0.012, 0.022, 0.58],
  off:   [245, 0.152, 1654, 0.055, 0.009, 0.016, 0.48],
  clink: [401, 0.084, 1580, 0.051, 0.047, 0.008, 0.73],
  snap:  [227, 0.177, 1050, 0.072, 0.019, 0.019, 0.62],
  reel:  [318, 0.098, 1840, 0.039, 0.012, 0.317, 0.98],
  check: [302, 0.139, 1216, 0.056, 0.041, 0.054, 0.51],
  bell:  [493, 0.080, 1216, 0.071, 0.122, 0.017, 0.22],
}

export function contact(ctx, kind) {
  const [low, weight, edge, shine, ring, delay, returnForce] = shapes[kind] ?? shapes.tap
  const hz = ctx.sampleRate
  const duration = ring * 7 + delay
  const buffer = ctx.createBuffer(1, Math.ceil(duration * hz), hz)
  const pcm = buffer.getChannelData(0)
  let seed = 44928
  const tau = 2 * Math.PI
  const damping = 1 - Math.exp((-tau * 4100) / hz)
  const bed = 1 - Math.exp((-tau * 1150) / hz)
  function strike(start, velocity, pitch, decay = ring) {
    const at = Math.round(start * hz)
    let grain = 0, wood = 0
    const end = kind === 'reel' ? Math.min(pcm.length, at + Math.ceil(hz * Math.max(decay, .006) * 7)) : pcm.length
    for (let i = at; i < end; i++) {
      const t = (i - at) / hz
      const phase = tau * t * pitch
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
      grain += (seed / 2147483648 - 1 - grain) * damping
      wood += (grain - wood) * bed
      const foot = phase * low + 1.3 * (1 - Math.exp(-t / 0.0022))
      const pad = weight * 0.95 * Math.exp(-t / 0.0056) *
        (Math.sin(foot) + 0.53 * Math.sin(foot * 2.31) * Math.exp(-t / 0.0048))
      // A soft contact with the counter followed by two almost coincident
      // modes of the lip. Kill the hard upper partial before the body fades.
      const tick = (1.48 * grain + 1.31 * wood) * weight * Math.exp(-t / 0.0047)
      const rim = phase * edge
      const glint = shine * Math.exp(-t / decay) * (Math.sin(rim) +
        0.31 * Math.sin(1.006 * rim) + 0.44 * Math.sin(2.427 * rim) * Math.exp(-t / 0.0061))
      pcm[i] += (pad + tick + glint) * (1 - Math.exp(-t / 0.00066)) * velocity
    }
  }
  if (kind === 'reel') {
    // Film passing the gate. Each perforation hits the pawl, then its
    // spring returns. The last tooth seats as the glint catches the reel.
    const teeth = [0, .058, .099, .132, .164, .199, .242, delay]
    for (const [i, at] of teeth.entries()) {
      const strength = [.81, .43, .52, .56, .47, .42, .45, returnForce][i]
      strike(at, strength, 1.05 - .04 * i, i === 7 ? ring : .004)
      strike(at + .009, strength * .43, 1.41 - .02 * i, .005)
    }
    // Film brushing the guide between teeth, with a short motor run-down.
    let slow = 0, fast = 0
    for (let i = 0; i < pcm.length; i++) {
      const t = i / hz
      const spin = Math.min(1, t/.092, Math.max(0, (delay-t)/.117))
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
      fast += (seed / 2147483648 - 1 - fast) * bed
      slow += (fast - slow) * bed * .29
      const whir = Math.sin(tau * (238*t + .77*Math.cos(t*20)))
      pcm[i] += spin * (.041*(fast-slow) + .006*whir)
    }
    return buffer
  }
  strike(0, 1, 1)
  strike(delay, returnForce, kind === 'off' ? 0.79 : kind === 'check' ? 1.37 : 1.19)
  return buffer
}
