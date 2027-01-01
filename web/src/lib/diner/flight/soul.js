import { ease, mix, random, peak } from './motion'
import { basis, plumes } from './glide'
import { bead } from './silver'

const tau = 2 * Math.PI

function along(path, u) {
  const k = u * (path.length - 1)
  const a = path[Math.floor(k)]
  const b = path[Math.ceil(k)]
  return { x: mix(a.x, b.x, k % 1), y: mix(a.y, b.y, k % 1) }
}

function wake(p, cam, pose) {
  const { path, head } = pose,
    { c, ellipse, light } = p
  const { time: t, shutter } = cam
  c.save()
  c.globalCompositeOperation = 'lighter'
  // A continuous, soft afterimage left in the air. Its direction is never
  // normalised, so even a stationary moment cannot flip the light.
  const n = cam.low ? 6 : 12
  for (let i = 1; i < n; i++) {
    const u = i / n
    const { x, y } = along(path, u)
    c.globalAlpha = (1 - u) ** 1.9 * (1.36 / n)
    const rad = 0.46 + 0.54 * u
    light(x, y, rad, rad, '#ffefacb8', '#ffa45568')
  }
  for (let i = 0; i < (cam.low ? 12 : 26); i++) {
    const u = (t * (0.52 + random(i) * 0.42) + random(i + 131)) % 1
    const at = along(path, u)
    const phase = random(i + 41) * tau
    const size = (0.56 + u * (1.01 + shutter * 1.25)) * random(i * 2)
    const x = at.x + size * Math.cos(phase + u)
    const y = at.y + size * Math.sin(phase + u)
    const r = (0.26 / head.r + 0.036 * random(i + 83)) * (1 - 0.6 * u)
    c.globalAlpha = ease(u, 0, 0.13) * (1 - ease(u, 0.16, 1))
    ellipse(x, y, r, r, i % 3 ? '#ffcb83e8' : '#fff3e6ec')
  }
  c.restore()
}

function pearl(p, pose, flare) {
  const { c, light } = p
  const { yaw, pitch, lightSide } = pose
  const x = 0.075 * yaw,
    y = 0.081 * pitch
  const size = 0.49 + 0.055 * flare
  c.save()
  // The molten centre stretches along the body's fore-and-aft axis.
  c.transform(
    1 + 0.29 * yaw * yaw,
    0.36 * yaw * pitch,
    0.36 * yaw * pitch,
    1 + 0.29 * pitch * pitch,
    0,
    0,
  )
  light(x, y, size * 1.57, size * 1.59, '#ff9139d3', '#ff822e68', 0.35)
  light(x, y, size, size * 0.93, '#fffaf0ff', '#ffe2a1be', 0.437)
  light(-0.23 * yaw, -0.23 * pitch, 0.44, 0.38, '#fff3c784', '#ffc17549')
  light(0.24 * lightSide, -0.23, 0.36, 0.17, '#ffecbf5f', '#ffd98f23')
  c.restore()
}

// A narrow strip of reflected glass above the dark horizon. Width and
// highlights travel down each foil with a different delay.
function ribbon(p, cam, pose, leaf) {
  const { points, offset, fine } = leaf
  const { lamp, inside, lightSide } = pose
  const { path, linear } = p
  const t = cam.time
  const left = [],
    edge = [],
    mid = [],
    right = []
  const n = points.length - 1
  for (let i = 0; i <= n; i++) {
    const { x, y, r } = points[i]
    const a = points[Math.max(0, i - 1)],
      b = points[Math.min(i + 1, n)]
    const nx = a.y - b.y,
      ny = b.x - a.x
    const d = Math.max(0.0001, Math.hypot(nx, ny))
    const u = i / n
    const roll = Math.sin(u * 9.1 + offset + 0.6 * Math.sin(t * 1.86 + offset) + 0.28 * lightSide)
    const w = (r * (0.68 + 0.3 * roll)) / d
    const ex = w * nx,
      ey = w * ny
    left.push(x - ex, y - ey)
    right.push(x + ex, y + ey)
    if (!fine) {
      edge.push(x - ex * 0.76, y - ey * 0.76)
      mid.push(x + ex * roll * 0.65, y + ey * roll * 0.65)
    }
  }
  function strip(a, b) {
    const shape = new Path2D()
    for (let i = 0; i < a.length; i += 2) shape.lineTo(a[i], a[i + 1])
    for (let i = b.length - 2; i >= 0; i -= 2) shape.lineTo(b[i], b[i + 1])
    shape.closePath()
    return shape
  }
  const from = points[Math.round(n * 0.18)],
    to = points[n]
  const dx = to.x - from.x,
    dy = to.y - from.y
  const k = 1 / Math.min(1, Math.max(0.3, Math.hypot(dx, dy) * 0.65))
  const color = (...stops) => linear(from.x, from.y, from.x + k * dx, from.y + k * dy, ...stops)
  const glint = color('#fffdf9cf', '#fffaf8', '#aca49f', '#fff3d4e6', '#ffcf8c4c')
  if (fine) {
    path(strip(left, right), glint)
    // A pair of mercury drops travel along real bends in the filament.
    if (offset < 3) {
      const u = (0.41 * t + offset) % 1
      const fade = peak(u, 0, 0.31, 0.91)
      if (fade > 0.02) {
        const { x, y } = along(points, u)
        const r = fade * (0.052 + 0.026 * pose.head.spread)
        bead(p, x, y, r)
        p.spark(x - r * 0.29, y - r * 0.54, r * (1 + 1.34 * peak(u, 0.28, 0.395, 0.5)))
      }
    }
    return
  }
  const hot = 0.21 + 0.122 * Math.sin(t * 1.82 + offset) + 0.023 * lamp
  const cool = inside > 0.36 ? '#e6dbd1' : '#e9e1e4'
  const base = color(
    '#c2b89b',
    [hot * 0.52, '#493738'],
    [hot, '#fff8ed'],
    [hot + 0.084, cool],
    [hot + 0.12, '#4a4445'],
    [0.62, '#59352b'],
    [0.69, '#cf8768'],
    [0.81, '#fdf9e9cc'],
    '#ece4d922',
  )
  const shine = color('#ffcb85', '#fffdea', cool, '#3b2621', '#ffddbe', '#faf5de', '#ffffe966')
  path(strip(left, right), base)
  path(strip(mid, right), shine)
  path(strip(left, edge), glint)
}

// Engraved arcs peel out of the two front leaves during a close pass.
// Project them with the same bank and tilt as the foils. The tapered
// ends turn into the wake, so they cannot read as a spinning flat ring.
function etch(p, cam, pose) {
  const { c, linear } = p
  const { head, pitch, yaw, path } = pose
  const a = cam.arrival
  const passing = (1 - ease(cam.t, 0.6, 2.12)) * (1 - ease(a, 0, 0.54))
  const flare = cam.seat ? peak(a, 0.06, 1.09, 1.94) : 0
  const release = ease(a, cam.shot.flood - 0.49, cam.shot.flood + 0.06)
  const intensity = Math.max(passing, flare, release)
  if (intensity < 0.01) return
  const { forward, down, right } = basis(yaw, pitch)
  const width = Math.max(0.014, 0.76 / head.r)
  c.save()
  c.globalAlpha *= intensity
  for (const sign of [1, -1]) {
    const start = sign === 1 ? -1.36 : 1.84
    const sweep = (sign === 1 ? 2.74 : 2.18) + 0.5 * flare
    const arc = new Path2D()
    const edge = new Path2D()
    const first = [], last = []
    const tilt = 0.14 * Math.sin(1.86 * cam.time + sign)
    const steps = cam.low ? 25 : 46
    let marker
    for (let i = 0; i <= steps; i++) {
      const u = i / steps
      const angle = start + sweep * u + tilt
      const swell = Math.sin(u * Math.PI)
      const r = (0.55 + (0.97 + flare * 0.46) * swell + u * u) * (1 + release)
      const x = Math.cos(angle) * r
      const y = Math.sin(angle) * r
      const d = 0.57 - 1.65 * u * u
      const tail = along(path, u * 0.72)
      const perspective = 1 / (1 - 0.034 * (x * right[2] + y * down[2] + d * forward[2]))
      const lag = u * u * 0.33
      const X = (x * right[0] + y * down[0] + d * forward[0] + tail.x * lag) * perspective
      const Y = (y * down[1] + d * forward[1] + tail.y * lag) * perspective
      arc.lineTo(X, Y)
      edge.lineTo(X + x * swell * 0.074, Y + y * swell * 0.073)
      if (i === 0) first.push(X, Y)
      if (i === steps) last.push(X, Y)
      if (i === Math.round(steps * (sign === 1 ? 0.57 : 0.39))) marker = [X, Y]
    }
    c.strokeStyle = linear(...first, ...last, '#fff1ca38', '#fff9e7d0', '#ffce9487', '#ff9a6900')
    c.lineWidth = width
    c.stroke(arc)
    c.setLineDash([width * 1.6, width * 4.9])
    c.stroke(edge)
    c.setLineDash([])
    const s = 0.039 + 0.012 * flare
    c.strokeRect(marker[0] - s, marker[1] - s, 2 * s, 2 * s)
  }
  c.restore()
}

function absorb(p, cam) {
  const { c, spark } = p
  const a = cam.arrival
  const charge = peak(a, 0.11, 0.83, 1.86)
  const release = ease(a, cam.shot.flood - 0.24, cam.shot.flood + 0.12)
  if (!charge && !release) return
  c.save()
  c.globalAlpha = 0.8 * charge + release
  for (let i = 0; i < (cam.low ? 5 : 10); i++) {
    const u = random(62 + i),
      g = random(44 + i) * tau + charge * 0.16
    const d = (1.14 + 1.11 * u + (1 - charge) * (2.27 + u)) * (1 + release * 0.61)
    const x = Math.cos(g) * d,
      y = Math.sin(g) * d * 0.71
    const r = 0.018 + 0.057 * u * u
    bead(p, x, y, r, -0.14)
    if (i % 3 === 0) spark(x - 0.3 * r, y - 0.67 * r, 1.61 * r)
  }
  c.restore()
}

export function soul(p, cam, shell) {
  const pose = cam.pose
  const { c, light } = p
  const { head, yaw, pitch } = pose
  const { x, y, r } = head
  const { arrival: a, shutter } = cam
  const flare =
    0.34 * peak(cam.time, 0, 0.67, 1.8) + peak(a, 0, 0.31, 0.87) + 0.42 * shutter + cam.flood * 2
  const leaves = plumes(cam, pose)
  c.save()
  c.translate(x, y)
  c.scale(r, r)
  light(0, 0, 3.46, 3.46, '#ffc55f70', '#ff8a351a')
  wake(p, cam, pose)
  etch(p, cam, pose)
  absorb(p, cam)
  for (const leaf of leaves) if (leaf.fine) ribbon(p, cam, pose, leaf)
  pearl(p, pose, flare)
  if (!shell?.render(c, cam, pose, leaves)) {
    for (const leaf of leaves) if (!leaf.fine) ribbon(p, cam, pose, leaf)
  }
  c.globalCompositeOperation = 'lighter'
  const dx = 0.112 * yaw,
    dy = 0.115 * pitch
  light(dx, dy, 1.38 + flare * 0.57, 1.38 + flare * 0.57, '#ffbf5c69', '#ff86291e', 0.28)
  light(dx, dy, 0.39 + 0.09 * flare, 0.395 + 0.06 * flare, '#fffce3', '#ffcd7373')
  const core = 0.105 + 0.062 * flare
  light(dx, dy, core + 0.2, core + 0.19, '#fffdeb', '#ffdd9f7a')
  light(dx, dy, 0.98 + flare * 2.37, 0.023 + 0.014 * flare, '#fff1dab7', '#ffad5934')
  c.restore()
}

// The reflection belongs to the ground plane. Passing furniture and people
// occlude it, while a quieter light pool sits under the hovering source.
export function groundLight(p, cam) {
  const { head, scale, inside, yaw } = cam.pose
  const { x, y, r } = head
  const floor = cam.cy + cam.y * scale
  const gap = floor - y
  const q = (1 - ease(cam.arrival, 0.87, 1.82)) * ease(gap, -12, 36)
  if (q <= 0 || floor > cam.h + 3 * r) return
  const { c, light } = p
  c.save()
  c.globalCompositeOperation = 'lighter'
  c.globalAlpha = q * (0.48 + 0.52 * inside)
  // The virtual image travels away from the real one when the soul rises.
  const mirror = floor + 0.56 * gap
  light(x, floor, 3.75 * r, 0.91 * r, '#ffc46441', '#ffa0511a')
  light(x, mirror, 2.3 * r, 3.2 * r, '#ff9c4530', '#f381330d')
  light(x, mirror, 0.82 * r, 2.12 * r, '#ffda7938', '#ffae6216')
  light(x, mirror, 0.21 * r, 1.48 * r, '#ffedb64e', '#ffc0561f')
  light(x, mirror, 1.26 * r, 0.1 * r, '#ffeeb643', '#ffe1a022')
  c.translate(x, mirror)
  c.scale(r, r)
  c.transform(1, 0, -yaw * 0.65, 1, 0, 0)
  light(-0.39, 0.16, 0.13, 0.81, '#fff0be40', '#e4d4b012')
  light(0.46, -0.22, 0.12, 0.56, '#f3e5e33c', '#efaf6710')
  c.restore()
}
