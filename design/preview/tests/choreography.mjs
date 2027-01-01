import test from 'node:test'
import assert from 'node:assert/strict'
import {
  camera,
  chooseTable,
  fullShot,
  fastShot,
  rows,
  soulPoint,
  tables,
} from '../../../web/src/lib/diner/flight/motion.js'
import { glide, plumes } from '../../../web/src/lib/diner/flight/glide.js'
import { qualityController } from '../../../web/src/lib/diner/flight/quality.js'
import { focus, sculpture, vertexSize } from '../../../web/src/lib/diner/flight/ribbons.js'
import { pose } from '../../../web/src/lib/diner/flight/story.js'

const screens = [
  [320, 568],
  [390, 844],
  [768, 1024],
  [844, 390],
  [1440, 900],
  [1920, 700],
  [2560, 1080],
]
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' != ' + b)
test('The door has matching incoming and outgoing velocity', () => {
  const z = (t) => camera(1280, 800, t).z
  const d = 0.00001
  for (const t of [2, 3.3, 4, 5]) {
    assert.ok(Math.abs((z(t + d) - z(t)) / d - (z(t) - z(t - d)) / d) < 0.03)
  }
})

test('Each search selects a visible empty booth and clears the lamp during the chase', () => {
  const seats = new Set()
  for (const [w, h] of screens) {
    for (let t = 5; t < 65; t += 0.25) {
      const booth = chooseTable(w, h, t)
      assert.ok(!booth.occupied && booth.row < rows)
      seats.add(booth.id)
      const first = camera(w, h, t, 0, booth)
      near(first.z, camera(w, h, t).z)
      const head = soulPoint(first)
      const previous = soulPoint(camera(w, h, t))
      near(head.x, previous.x)
      near(head.y, previous.y)
      for (let n = 0; n <= 84; n++) {
        const a = n / 30,
          cam = camera(w, h, t + a, a, booth)
        const { x, y, r } = soulPoint(cam)
        assert.ok(x > 0 && x < w && y > 0 && y < h)
        assert.ok(cam.lx > 0 && cam.lx < w && cam.ly > 0 && cam.ly < h)
        assert.ok(Math.hypot(x - cam.lx, y - cam.ly) - 30 * cam.scale > r * 1.7)
      }
      const end = camera(w, h, t + fullShot.flood, fullShot.flood, booth)
      near(end.tx, w * 0.5)
      near(end.ty, h * 0.485)
    }
  }
  assert.deepEqual(seats, new Set(tables.filter((t) => !t.occupied).map((t) => t.id)))
})

test('Fast and full transitions cover the scene before revealing the lobby', () => {
  for (const shot of [fastShot, fullShot]) {
    const seat = shot === fullShot ? chooseTable(390, 844, 10.6) : null
    const at = (t) => camera(390, 844, (seat ? 10.6 : 1.5) + t, t, seat)
    near(at(shot.flood).flood, 0)
    near(at(shot.cover).flood, 1)
    near(at(shot.cover).resolve, 0)
    near(at(shot.end).resolve, 1)
  }
})

test('Both renderers take the light to the portrait and clear all strokes at rest', () => {
  const mesh = sculpture()
  for (const [w, h] of screens) {
    const portrait = { x: w * 0.28, y: h * 0.32, r: w > 740 ? 87 : 38.5 }
    for (const seat of [null, ...tables.filter((t) => !t.occupied)]) {
      const shot = seat ? fullShot : fastShot
      const start = seat ? 5 : 1.3
      for (const t of [0.45, 0.81, 1, 1.3, 1.7, 2]) {
        const arrival =
          t <= 1
            ? shot.flood + t * (shot.cover - shot.flood)
            : shot.cover + (t - 1) * (shot.end - shot.cover)
        const cam = camera(w, h, start + arrival, arrival, seat)
        const head = soulPoint(cam)
        const pose = focus(cam, head, portrait)
        assert.equal(pose.aperture > 0, t >= 1.3)
        if (t <= 0.81 || pose.aperture > 0) {
          const target = t <= 0.81 ? head : portrait
          near(pose.pivotX, target.x)
          near(pose.pivotY, target.y)
        }
        for (const low of [true, false]) {
          const n = mesh.build(pose, low)
          assert.ok(n <= mesh.vertices.length && n % vertexSize === 0)
          assert.equal(n === 0, t === 2)
          assert.ok(mesh.vertices.subarray(0, n).every(Number.isFinite))
          let contours = 0
          const size = mesh.build(pose, low, (_, a, b) => {
            assert.equal((b - a) % (2 * vertexSize), 0)
            contours++
          })
          assert.equal(contours === 0, t === 2)
          assert.ok(size <= n)
        }
      }
    }
  }
})

test('The soul banks into depth without flipping at a reversal or a long wait', () => {
  const fps = 30
  for (const [w, h] of screens) {
    let previous
    for (let frame = 0; frame <= fps * 46; frame++) {
      const cam = camera(w, h, frame / fps)
      const attitude = glide(cam)
      const { yaw, pitch, depth } = attitude
      assert.ok(Math.cos(yaw) * Math.cos(pitch) > 0.6 && depth > cam.z)
      if (previous) {
        // Allow a bank of five degrees per 30 Hz frame, including the door.
        const step = Math.hypot(yaw - previous.yaw, pitch - previous.pitch)
        assert.ok(step < Math.PI / 36, `Abrupt bank at ${w}px, ${cam.time}s`)
      }
      previous = attitude
    }
  }
})

test('Foil positions survive a result, a quality change and a frame skip', () => {
  for (const [w, h] of screens) {
    for (const start of [1.25, 3.83, 5.04, 10.6, 17.3, 35.6]) {
      const seat = start < 5 ? undefined : chooseTable(w, h, start)
      const before = glide(camera(w, h, start)),
        after = glide(camera(w, h, start, 0, seat))
      near(before.yaw, after.yaw)
      near(before.pitch, after.pitch)
      for (const dt of [0, 0.42, 1.21, 1.87, 2.55]) {
        if (!seat && dt > fastShot.flood) continue
        const cam = camera(w, h, start + dt, dt, seat)
        const full = plumes(cam, glide(cam))
        const low = { ...cam, low: true }
        const reduced = plumes(low, glide(low))
        for (const { offset, points } of reduced) {
          const other = full.find((leaf) => leaf.offset === offset).points
          // Both tessellations sample the exact same spine at sixths.
          for (let i = 0; i <= 6; i++) {
            const a = points[((points.length - 1) * i) / 6],
              b = other[((other.length - 1) * i) / 6]
            for (const key of ['x', 'y', 'z', 'r']) near(a[key], b[key])
          }
          near(points[0].r, 0)
          near(points.at(-1).r, 0)
        }
      }
    }
  }
})

test('The listening and speaking puppets respond on staggered clocks', () => {
  const profiles = []
  for (const table of tables.filter((t) => t.occupied)) {
    const beats = []
    let hasLaugh = false,
      hasGesture = false
    for (let t = 0; t < 24; t += 0.1) {
      const a = pose(table.id, 0, t),
        b = pose(table.id, 1, t)
      assert.ok(!a.talk || !b.talk)
      hasLaugh ||= a.laugh > 0.66
      hasGesture ||= b.gesture > 0.86
      beats.push(a.laugh > 0.5 ? '1' : '0')
    }
    assert.ok(hasLaugh && hasGesture)
    profiles.push(beats.join(''))
  }
  assert.equal(new Set(profiles).size, profiles.length)
  // The first aisle pass has two visible coffee lifts with a listener's
  // laugh on the opposite side in between.
  assert.ok(pose(4, 1, 8.26).sip > 0.98)
  assert.ok(pose(5, 1, 8.45).laugh > 0.93)
  assert.ok(pose(7, 1, 10.35).sip > 0.98)
})

test('Quality adapts under load and recovers, including a stable 30 Hz display', () => {
  const renderer = qualityController()
  let time = 0
  const render = (frames, dt, cost) => {
    for (let i = 0; i < frames; i++) renderer.sample((time += dt), cost)
  }
  render(2, 9, 1)
  render(100, 1000 / 30, 2)
  assert.equal(renderer.level, 0)
  const before = renderer.ratio(1440, 900, 2)
  render(150, 1000 / 60, 16)
  assert.equal(renderer.level, 2)
  assert.ok(renderer.ratio(1440, 900, 2) < before)
  render(600, 1000 / 60, 2)
  assert.equal(renderer.level, 0)
  render(640, 1000 / 30, 2)
  assert.equal(renderer.level, 0)
})

test('Repeated raster stalls trigger a bounded fallback, then recover on faster hardware', () => {
  for (const interval of [48, 90, 225]) {
    const q = qualityController()
    let now = 0
    for (let i = 0; i < 30; i++) q.sample((now += interval), 1.1)
    assert.equal(q.level, 4)
    const ratio = q.ratio(3840, 2160, 2)
    assert.ok(ratio * ratio * 3840 * 2160 < 315000)
    for (let i = 0; i < 720; i++) q.sample((now += 16.67), 1.1)
    assert.equal(q.level, 0)
  }
  const q = qualityController(true)
  assert.ok(q.ratio(1440, 900, 2) < 1)
  for (let i = 0; i < 850; i++) q.sample(i * 16.67, 2)
  assert.equal(q.level, 0)
})

test('Doorway and match leave room for sudden load without blocking downgrades', () => {
  const q = qualityController(true)
  let t = 0
  for (let i = 0; i < 300; i++) q.sample((t += 16.67), 2, false)
  assert.equal(q.level, 3)
  for (let i = 0; i < 10; i++) q.sample((t += 50), 2, false)
  assert.equal(q.level, 4)
  for (let i = 0; i < 200; i++) q.sample((t += 16.67), 2, true)
  assert.equal(q.level, 4)
  for (let i = 0; i < 200; i++) q.sample((t += 16.67), 2, true)
  assert.equal(q.level, 3)
})

test('An inexpensive software draw can still miss display frames during the turn', () => {
  const q = qualityController(true)
  let t = 0
  for (let i = 0; i < 60; i++) q.sample((t += 16.67), 1.2, false)
  assert.equal(q.level, 3)
  // Every sixth frame misses a refresh even though the script takes 1.2 ms.
  for (let i = 0; i < 24; i++) q.sample((t += i % 6 ? 16.67 : 33.33), 1.2, false)
  assert.equal(q.level, 4)
})
