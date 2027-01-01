import { clamp, ease, passage, peak, random, soulPoint } from './motion.js'

// Fine, irregular reflections of the same material as the bell. Wrap the
// tails across the loop point. Two read heads run at different speeds so
// the particles separate in stereo without a phasey mono fold-down.
// The grain has no energy above 6.8 kHz. Bake both air textures at idle
// without opening the audio device or requiring a playback gesture.
let flecks, noise
export function prepareAir() {
  if (flecks || !window.AudioBuffer) return
  const hz = 32000
  const make = () => new AudioBuffer({ numberOfChannels: 1, length: hz * 2, sampleRate: hz })
  const grain = make()
  const data = grain.getChannelData(0)
  for (let i = 1; i <= 826; i++) {
    const at = Math.floor(data.length * random(i))
    const size = random(i + 415)
    const length = Math.round(hz * (0.004 + 0.011 * size))
    const rate = (2 * Math.PI * (2420 + 4380 * random(i + 211))) / hz
    const gain = (0.019 + 0.063 * random(i + 602)) * (1 - 0.46 * size)
    // Let each highlight last a few milliseconds. No individual tone
    // should be audible above the silk as the reflections pass by.
    // Advance a sinusoid by recurrence. Computing a trig function for
    // every sample of every reflection used to stall the first frame.
    const step = 2 * Math.cos(rate)
    let older = -Math.sin(rate),
      current = 0
    for (let j = 0; j < length; j++) {
      const t = j / length
      const arch = t * (1 - t)
      const env = 16 * arch * arch
      data[(at + j) % data.length] += gain * env * current
      const next = step * current - older
      older = current
      current = next
    }
  }
  noise = make()
  const wind = noise.getChannelData(0)
  let seed = 31
  for (let i = 0; i < wind.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    wind[i] = seed / 2147483648 - 1
  }
  flecks = grain
}

// The pressure below a pass, two moving edges and the resonances inside
// the shell all follow the same camera as the film.
export function air(source, target) {
  prepareAir()
  if (!flecks) return () => {}
  function layer(offset, rate, q) {
    const track = source(noise, 0, 0, rate, offset)
    if (q) track.shape.type = 'bandpass'
    track.shape.Q.value = q || -2
    let started = false
    return (frequency, gain, pan, response = 0.047) => {
      if (!started) {
        // Tune before opening. Sweeping down from the default 12 kHz
        // filter position would chirp on the first frame.
        track.filter.value = frequency
        track.pan.value = pan
        started = true
      }
      target(track.gain, gain, response)
      target(track.filter, frequency, response)
      target(track.pan, pan, response)
    }
  }
  const folds = [source(flecks, 0, -0.68, 0.87), source(flecks, 0, 0.65, 1.03, 0.612)]
  const pressure = layer(0, 1)
  const near = layer(0.38, 0.71, 1.5)
  const far = layer(1.23, 1.17, 1.1)
  const rails = [layer(0.14, 0.93, 1.8), layer(1.58, 1.36, 2.3)]
  const shell = [layer(0.47, 1.41, 9), layer(0.07, 0.64, 13)]
  const gliss = [layer(0.07, 1.06, 18), layer(0.99, 0.77, 22)]

  return function move(cam) {
    const { t, z, arrival: a, seat, shutter, flood, resolve } = cam
    const side = seat?.side ?? 0
    const room = ease(t, 3.45, 4.95)
    const hush = 1 - ease(a, 0, seat ? 0.56 : 0.22)
    const pan = 2 * clamp(0.5 + (soulPoint(cam).x / cam.w - 0.5) * 1.72) - 1
    // Cross left to right, then slip through the doors. Only the shell
    // remains inside. A breath before the dive resets the sense of scale.
    const close = peak(t, 0, 0.75, 2.18) * hush
    const approach = peak(t, 0.85, 3.21, 4.91) * hush
    const door = peak(z, -606, -416, -218) * hush
    const lip = peak(t, 3.79, 4.76, 5.68) * hush
    const inhale = seat ? peak(a, 0.22, 1.02, 1.23) : 0
    const rush = seat ? shutter : peak(a, 0.07, 0.45, 0.86)
    const contact = seat ? peak(a, 1.93, 2.48, 3.31) : 0
    const sheet = flood + resolve
    const roll = peak(sheet, 0, 0.74, 1.53)
    const tail = peak(sheet, 0.32, 0.84, 1.59)
    const fall = seat ? ease(a, 1.3, 2.38) : ease(a, 0.11, 0.74)
    const path = seat ? side * (1 - fall * 1.78) : pan
    const doppler = 1.35 - 0.61 * ease(t, 0.38, 1.24)
    const sweep = 1.59 - 0.9 * fall
    // Each side clears the lens at a different distance. Re-use the
    // texture at the centre of the iris, then open out to the edges.
    const depth = passage(z)
    const bloom = peak(sheet, 0.47, 1.06, 1.73)
    for (let i = 0; i < folds.length; i++) {
      const pass = i ? peak(depth, 0.078, 0.34, 0.64) : peak(depth, 0, 0.148, 0.45)
      const skim = pass * hush
      const trace = peak(sheet, 0.04 + i * 0.11, 0.45 + i * 0.18, 0.99)
      const fold = folds[i]
      target(fold.filter, 2560 + 3840 * skim + 3200 * trace + 4440 * bloom, 0.045)
      target(fold.gain, 0.037 * skim + 0.021 * inhale + 0.034 * trace + 0.053 * bloom, 0.025)
      const sweepPan = (i ? 1 : -1) * (0.23 + 0.54 * skim + 0.65 * bloom) + 0.29 * path * trace
      target(fold.pan, sweepPan, 0.061)
      const edge = 1 - ease(depth, 0.026 + 0.14 * i, 0.3 + 0.25 * i)
      gliss[i](
        1290 + 407 * i + 336 * edge + 663 * trace + (360 + i * 220) * bloom,
        0.032 * skim + 0.021 * inhale + 0.026 * trace + 0.044 * bloom,
        sweepPan,
        0.054,
      )
    }
    pressure(
      104 + 162 * close + 232 * approach + 151 * rush + 146 * roll,
      0.39 * close +
        0.287 * approach +
        0.26 * lip +
        0.16 * inhale +
        0.445 * rush +
        0.28 * contact +
        0.34 * tail,
      0.22 * (pan - path),
    )
    near(
      330 * doppler + 338 * approach + 585 * inhale + 650 * rush * sweep + 333 * tail,
      0.106 * close +
        0.083 * approach +
        0.08 * lip +
        0.066 * inhale +
        0.124 * rush +
        0.094 * contact +
        0.074 * tail,
      0.72 * pan * hush + path * rush * 0.75,
    )
    far(
      1010 * doppler + 630 * approach + 1200 * inhale + 1120 * rush * sweep + 1320 * roll,
      0.024 * close +
        0.034 * approach +
        0.022 * lip +
        0.019 * inhale +
        0.039 * rush +
        0.019 * contact +
        0.03 * roll,
      -0.35 * Math.cos(t * 1.9) * hush - 0.66 * side * (tail - rush),
      0.086,
    )
    // Two independent bearings, separating as the doors slide open.
    for (let i = 0; i < rails.length; i++) {
      rails[i](
        1380 + 1580 * door + 342 * i + 182 * Math.cos(36 * t + i),
        0.021 * door + 0.014 * lip + 0.013 * roll,
        (i ? 1 : -1) * (0.07 + 0.84 * ease(z, -586, -130)),
        0.021,
      )
    }
    const body = (0.027 * (1 - room) + 0.018 + 0.09 * close + 0.068 * approach) * hush
    const swell =
      (body + 0.11 * inhale + 0.092 * rush + 0.16 * contact + 0.084 * tail) *
      (0.91 + 0.09 * Math.sin(t * 4))
    for (let i = 0; i < shell.length; i++) {
      const pitch =
        342 + 105 * approach + 129 * close * doppler + 570 * inhale + 273 * contact + 392 * roll
      shell[i](
        (pitch + 66 * Math.sin(2.91 * t + i * 0.8)) * (i ? 2.71 : 1),
        swell * (i ? 0.3 : 1),
        pan,
      )
    }
  }
}
