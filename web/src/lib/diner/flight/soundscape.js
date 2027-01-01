import roomUrl from '../assets/audio/diner.mp3'
import boothUrl from '../assets/audio/booth.mp3'
import silverUrl from '../assets/audio/silver.mp3'
import foleyUrl from '../assets/audio/foley.mp3'
import { bus } from '../audio'
import { ease, peak, random, tables } from './motion'
import { contact } from '../contact.js'
import { air, prepareAir } from './air.js'
import { pose } from './story'
import { accents, prepareAccents } from './accents.js'

// Fetch local samples off the critical path. Audio playback
// still waits for a gesture. Each decoder takes ownership of its input.
let encoded
export function prepareEffects() {
  prepareAir()
  prepareAccents()
  encoded ??= Promise.all(
    [roomUrl, boothUrl, foleyUrl, silverUrl].map(async (url) => {
      const response = await fetch(url)
      return response.arrayBuffer()
    }),
  ).catch(() => [])
  return encoded
}
const cache = new WeakMap()
function samples(ctx) {
  if (!cache.has(ctx)) {
    const decoded = prepareEffects().then((parts) =>
      Promise.all(parts.map((part) => ctx.decodeAudioData(part.slice(0)))),
    )
    cache.set(
      ctx,
      decoded.catch(() => []),
    )
  }
  return cache.get(ctx)
}

function score({ ctx, output }) {
  const master = ctx.createGain()
  const volume = 2.06
  master.gain.value = volume
  let resting = false
  master.connect(output)
  const interior = ctx.createGain()
  interior.connect(master)
  const live = new Set()
  const voices = tables.filter((table) => table.occupied).map((table) => ({ table, prior: null }))
  let room,
    booth,
    foley,
    silver,
    bed,
    distant,
    roomAt,
    flow,
    ended = false
  let last = -1,
    cued = false
  // Once a movement has ended, leave the automation at rest. A long
  // search only needs updates for the booths and light that are moving.
  const targets = new WeakMap()
  function target(param, value, time = 0.054) {
    if (targets.get(param) === value) return
    targets.set(param, value)
    param.setTargetAtTime(value, ctx.currentTime, time)
  }

  function source(buffer, gain = 0, pan = 0, rate = 1, start = 0, duration, destination = master) {
    const s = ctx.createBufferSource(),
      f = ctx.createBiquadFilter()
    const a = ctx.createGain(),
      p = ctx.createStereoPanner()
    s.buffer = buffer
    s.loop = duration === undefined
    s.playbackRate.value = rate
    f.type = 'lowpass'
    f.frequency.value = 12500
    f.Q.value = -3
    a.gain.value = gain
    if (duration) {
      // A small taper keeps cuts taken from the middle of foley clean.
      const now = ctx.currentTime,
        end = now + duration / rate
      a.gain.setValueAtTime(0, now)
      a.gain.linearRampToValueAtTime(gain, now + 0.003)
      a.gain.setValueAtTime(gain, end - 0.03)
      a.gain.linearRampToValueAtTime(0, end)
    }
    p.pan.value = pan
    s.connect(f).connect(p).connect(a).connect(destination)
    s.onended = () => {
      live.delete(s)
      a.disconnect()
    }
    live.add(s)
    s.start(ctx.currentTime, start, duration)
    return { s, filter: f.frequency, gain: a.gain, pan: p.pan, shape: f }
  }
  const tableSource = (buffer, gain, pan, rate, offset, duration) =>
    source(buffer, gain, pan, rate, offset, duration, interior)
  const ready = samples(ctx).then((buffers) => {
    if (ended || !buffers.length) return
    room = buffers[0]
    booth = buffers[1]
    foley = buffers[2]
    silver = buffers[3]
    roomAt = ctx.currentTime
    bed = tableSource(room)
    distant = tableSource(room, 0, -0.19, 0.934, 8.14)
  })
  const moveAir = air(source, target)
  const accent = accents(source)
  const latch = contact(ctx, 'press')
  const rim = contact(ctx, 'tap')
  let threshold = false
  function ring(side, velocity) {
    const now = ctx.currentTime
    const pan = ctx.createStereoPanner()
    pan.pan.value = side * 0.42
    pan.connect(master)
    // The same ceramic contact as the controls, heard across the aisle.
    source(rim, 0.19 * velocity, side * 0.48, 0.79, 0, rim.duration)
    for (const [freq, level, decay] of [
      [611, 0.017, 0.73],
      [1216, 0.041, 2.18],
      [1220.4, 0.013, 1.83],
      [2951, 0.019, 0.69],
      [5046, 0.006, 0.32],
    ]) {
      const o = ctx.createOscillator(),
        g = ctx.createGain()
      o.frequency.setValueAtTime(freq + 13, now)
      o.frequency.exponentialRampToValueAtTime(freq, now + 0.06)
      g.gain.setValueAtTime(0, now)
      g.gain.linearRampToValueAtTime(level * velocity, now + 0.006)
      g.gain.exponentialRampToValueAtTime(0.00001, now + decay)
      o.connect(g).connect(pan)
      o.start(now)
      o.stop(now + decay + 0.02)
    }
  }

  function tableMix(v, cam, level) {
    const { id, side, z } = v.table
    const d = z - cam.z
    // Attenuation is steeper behind the listener. The two closest booths
    // remain distinct in stereo even through the center of the aisle.
    const lateral = side * 196 - cam.x
    const direct =
      (level * ease(d, -365, -45) * (1 - ease(d, 360, 850)) * 52000) /
      (26000 + lateral * lateral + d * d)
    const energy = direct < 0.72 ? direct : 0.72 + 0.14 * Math.tanh((direct - 0.72) / 0.14)
    if (energy < 0.004) {
      if (v.voice) {
        target(v.voice.gain, 0)
        v.voice.s.stop(ctx.currentTime + 0.25)
        v.voice = v.prior = null
      }
      return
    }
    if (!v.voice) {
      const rate = 0.895 + 0.205 * random(25 + id)
      v.voice = tableSource(booth, 0, 0, rate, random(id + 37) * 12.9)
      v.voice.s.loopEnd = 14.88
    }
    const pan = (0.91 * lateral) / Math.hypot(lateral, d * 0.76)
    const a = pose(id, 0, cam.t),
      b = pose(id, 1, cam.t)
    const voice = v.voice
    const talk = Math.max(a.talk, b.talk)
    const laugh = Math.max(a.laugh, b.laugh),
      sip = Math.max(a.sip, b.sip)
    target(voice.gain, energy * (0.38 + 0.61 * talk) * (1 - 0.57 * laugh))
    target(voice.pan, pan)
    target(voice.filter, 1100 + energy * 5800)
    if (v.prior && energy > 0.12 && cam.arrival < 0) {
      const { prior } = v
      if (laugh > 0.16 && prior.laugh <= 0.16) {
        tableSource(
          booth,
          energy * 0.38,
          pan,
          0.93 + random(id) * 0.14,
          id % 2 ? 5.35 : 15.13,
          id % 2 ? 1.17 : 1.67,
        )
      }
      if (sip < 0.11 && prior.sip >= 0.11) {
        tableSource(foley, 0.24 * energy, pan, 1.03, 8.74, 0.44)
      }
      if (talk > 0.82 && prior.talk <= 0.82) {
        const rate = 0.89 + random(id + Math.floor(cam.t / 7)) * 0.22
        if (id % 2) tableSource(foley, 0.091 * energy, pan, rate, 3.52, 0.94)
        else tableSource(foley, 0.115 * energy, pan, rate, id % 4 ? 0.14 : 0.59, 0.53)
      }
    }
    v.prior = { laugh, sip, talk }
  }

  function update(cam) {
    if (ended || !cam) return
    if (resting) {
      resting = false
      target(master.gain, volume, 0.084)
    }
    const now = ctx.currentTime
    if (now - last < 1 / 42) return
    last = now
    const { t, arrival: a, seat, flood, resolve, shot } = cam
    const side = seat?.side ?? 0
    const inside = ease(t, 3.51, 5.14)
    // The room recedes once, including already playing dishes. The lights
    // recover during the turn but the room must not come back with them.
    const hush = 1 - ease(a, 0, seat ? 0.69 : 0.22)
    target(interior.gain, hush, 0.037)
    if (a >= 0 && !cued) {
      if (a < shot.launch) ring(side, seat ? 1 : 0.79)
      cued = true
    }
    if (!threshold && cam.z > -218) {
      threshold = true
      if (cam.z < -120 && a < 0) {
        source(latch, 0.25, -0.56, 0.77, 0, latch.duration)
        source(latch, 0.15, 0.59, 0.65, 0, latch.duration)
      }
    }
    moveAir(cam)
    accent(cam)
    const roll = peak(flood + resolve, 0, 0.72, 1.6)
    if (silver && !flow && a >= shot.flood - 0.36 && a < shot.end - 0.18) {
      const position = Math.max(0, 0.32 + (a - shot.flood + 0.36) * 1.34)
      flow = source(silver, 0.051, side * 0.26, 1.34, position, 3 - position)
    }
    if (flow) {
      target(flow.pan, side * (0.26 - 0.62 * roll), 0.11)
      target(flow.filter, 1150 + 3150 * roll, 0.04)
    }
    if (!bed) return
    // Overlap two perspectives on the room at different speeds. Cross to
    // the back wall on the return walk, before the first loop wraps.
    const returning = ease(now - roomAt, 9.6, 13.1)
    const rear = returning * (0.63 + 0.27 * Math.cos(0.31 * t + 1.7))
    const cutoff = 500 + 4550 * inside * hush
    target(bed.gain, inside * 0.52 * Math.cos(rear * 1.57))
    target(bed.filter, cutoff)
    target(distant.gain, inside * 0.43 * Math.sin(rear * 1.57))
    target(distant.filter, cutoff * 0.64)
    target(distant.pan, 0.27 * Math.sin(t * 0.41))
    for (const v of voices) tableMix(v, cam, inside)
  }

  return {
    ready,
    update,
    pause() {
      if (!resting) {
        resting = true
        target(master.gain, 0, 0.047)
        // A one-shot keeps advancing in a hidden tab. Rebuild it from the
        // current film time when the next visible frame arrives.
        if (flow) {
          target(flow.gain, 0, 0.018)
          flow.s.stop(ctx.currentTime + 0.1)
          flow = null
        }
      }
    },
    stop() {
      if (ended) return
      ended = true
      target(master.gain, 0, 0.036)
      for (const source of live) source.stop(ctx.currentTime + 0.24)
    },
  }
}

export function soundscape() {
  let instance, context
  function start() {
    if (instance && context.state !== 'closed') return instance
    const active = bus()
    if (!active?.ctx.createStereoPanner) return
    context = active.ctx
    instance = score(active)
    return instance
  }
  return {
    get ready() {
      return start()?.ready
    },
    update(cam) {
      start()?.update(cam)
    },
    pause() {
      instance?.pause()
    },
    stop() {
      instance?.stop()
    },
  }
}
