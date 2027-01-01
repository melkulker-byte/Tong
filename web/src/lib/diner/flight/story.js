import { ease, peak, random } from './motion.js'

// Block the closest actions for the first pass down the aisle. At table 4
// a cup comes up, then a laugh opposite, a reply at 6 and a sip at 7.
const entranceBeat = { 4: 4.84, 6: 8.6, 7: 6.48, 9: 14.63 }

export function pose(id, index, t) {
  // Partners share a story beat, but a listener responds just *after* their
  // partner speaks. Different clocks, rests and handedness break repetition.
  const seed = id * 13 + index
  const tempo = 0.78 + random(11 + id) * 0.46
  const offset = 0.69 * Math.sin(t * 0.37 + id) + 0.35 * Math.sin(0.17 * t + id * 3)
  const start = entranceBeat[id] ?? random(37 + id) * 15
  const u = (tempo * t + start + offset + 15) % 15
  const beat = (u + index * 7.5) % 15
  const talk = ease(beat, 0.1, 0.56) * (1 - ease(beat, 4.25, 5.4))
  const laugh = peak(beat, 11.4, 12.3, 13.86)
  const sip = peak(beat, 6.12, 7.68, 9.03) * (id % 3 === index ? 1 : 0)
  const gesture = peak(beat, 0.51, 1.36, 2.91) + 0.7 * peak(beat, 3.31, 3.91, 5.18)
  const theta = t * (2.62 + random(seed + 3) * 0.56) + seed
  const breath = 1.05 * Math.sin(theta * 0.77) + 0.46 * Math.sin(theta * 1.07)
  const nod =
    Math.sin(theta * 2.17) * (0.15 + 0.92 * peak(beat, 8, 9.52, 10.81)) +
    0.22 * Math.sin(theta * 0.45)
  const glance = peak(beat, 5.44, 6.16, 7.54) + 0.52 * sip
  const lean = 7.3 * peak(beat, 8.8, 10.06, 11.79) + 3.5 * talk - 7.5 * laugh + 3.7 * sip
  const syllable = theta * 3.21 + 0.94 * Math.sin(theta * 1.4)
  const mouth = Math.max(
    laugh * (0.73 + 0.27 * Math.sin(theta * 5.1)),
    talk * Math.abs(0.81 * Math.sin(syllable) + 0.39 * Math.sin(theta * 5.71)),
  )
  return {
    lean,
    gesture,
    talk,
    laugh,
    sip,
    nod,
    mouth,
    glance,
    blink: Math.sin(t * (1.27 + 0.25 * random(seed)) + seed) > 0.994,
    x: lean + 2 * Math.sin(theta * 0.72),
    y: -65 + breath + nod + 2.6 * laugh * Math.cos(theta * 5.5) + 3 * sip,
    tilt:
      0.034 * Math.cos(theta * 0.73) +
      0.07 * nod +
      0.013 * lean -
      0.26 * laugh -
      0.23 * sip +
      0.19 * glance,
    theta,
  }
}
