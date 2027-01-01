export const clamp = (n) => Math.max(0, Math.min(1, n))
export const ease = (n, a = 0, b = 1) => {
  const u = clamp((n - a) / (b - a))
  return u * u * (3 - 2 * u)
}
export const mix = (a, b, t) => a + (b - a) * t
export const random = (n) => (((Math.sin(n * 123.439 + 81) * 723.1) % 1) + 1) % 1
export const peak = (x, a, b, c) => ease(x, a, b) * (1 - ease(x, b, c))

// The passing sails and their sound both follow distance to the doors.
export const passage = (z) => (4190 + z) / 4190

// Timestamps are relative to the match event. At full cover the lobby becomes
// visible behind the glass, then the iris opens on the portrait.
export const fullShot = { announce: 0.88, launch: 1.04, flood: 2.62, cover: 3.35, end: 4.2 }
export const fastShot = { announce: 0, launch: 0.12, flood: 0.48, cover: 1.12, end: 1.82 }
export const stillShot = { announce: 0, cover: 1.2, end: 1.2 }
// Fraction of the return at which the light reaches the portrait.
export const portraitLock = 0.285
export const first = 144,
  spacing = 312,
  aisle = 116,
  wall = 422
// Vacancies are set before the doors open. A table never loses its guests.
const openings = [0, 1, 0, 0, -1, 0, 1]
export const rows = openings.length
export const tables = openings.flatMap((empty, row) =>
  [-1, 1].map((side) => ({
    row,
    side,
    occupied: empty !== side,
    z: first + spacing * (row + 0.5),
    id: row * 2 + (side + 1) / 2,
  })),
)
const openingsByDepth = tables.filter((t) => !t.occupied)

const approach = [
  [0, -4190, 205],
  [2, -2220, 1320],
  [3.3, -735, 765],
  [4, -295, 412],
  [5, 0, 193],
]
function position(t) {
  if (t >= 5) {
    const s = t - 5
    return 416 * (1 - Math.exp((-193 * s) / 416)) + 718 * Math.sin(0.149 * s) ** 2
  }
  // Cubic Hermite interpolation keeps velocity continuous through the doorway.
  const i = Math.max(
    1,
    approach.findIndex(([at]) => t < at),
  )
  const [start, z0, v0] = approach[i - 1],
    [end, z1, v1] = approach[i]
  const d = end - start,
    u = (t - start) / d
  return mix(z0, z1, ease(u)) + d * u * (1 - u) * ((1 - u) * v0 - u * v1)
}
function aisleCamera(w, h, t) {
  const z = position(t),
    entrance = ease(t, 2.7, 5),
    s = Math.max(t - 5, 0)
  const f = mix(Math.min(w * 1.11, h * 1.075), Math.min(w * 0.693, h * 0.684), entrance)
  const sway = Math.sin(0.79 * s) * ease(s, 0, 1.12)
  const x = (1 - entrance) * Math.sin(t * 1.45 - 0.7) * 107 + 49 * sway
  const y =
    154 +
    39 * ease(t, 3.88, 5.68) +
    (1 - entrance) * Math.sin(1.36 * t) * 31 +
    7 * Math.cos(t * 1.65)
  const cx = w * (0.5 + 0.047 * sway)
  const cy = h * (0.445 + 0.009 * Math.cos(0.72 * t) - entrance * 0.042)
  return { x, y, z, f, w, h, cx, cy }
}
export function chooseTable(w, h, t) {
  const { z, x, cx, f } = aisleCamera(w, h, t)
  let best,
    score = Infinity
  for (const booth of openingsByDepth) {
    const d = booth.z - z
    if (d < 350) continue
    const dx = (cx + ((booth.side * 246 - x) * f) / d) / w
    const cost =
      Math.abs(Math.abs(dx - 0.5) - 0.255) +
      Math.max(0, Math.abs(dx - 0.5) - 0.34) * 5 +
      (x * booth.side < 0 ? 0.09 : 0) +
      0.00016 * d
    if (cost < score) {
      best = booth
      score = cost
    }
  }
  return best
}

function turn(cam, seat, a) {
  // The camera has a slightly longer shutter and takes off after the soul.
  const lift = peak(a, 0.12, 1.53, 2.53),
    anticipate = ease(a, 0, 0.93)
  const pan = ease(a, 1.04, 2.33),
    u = clamp((a - 1.15) / 1.38)
  const fly = u * u * u * (4 - 3 * u)
  const { w, h } = cam
  cam.x = mix(cam.x + seat.side * 10 * anticipate, -seat.side * 14, fly)
  cam.y = mix(cam.y, 169, fly) + 26 * lift
  cam.z = mix(cam.z, seat.z - 170, fly)
  cam.f =
    mix(cam.f * (1 + 0.035 * anticipate), Math.min(0.735 * w, 0.568 * h), fly) * (1 - 0.085 * lift)
  const scale = cam.f / (seat.z - cam.z)
  const shift = (232 * seat.side - cam.x) * scale
  cam.cx = mix(cam.cx, w * 0.5 - shift, pan)
  cam.cy = mix(cam.cy, h * 0.485 - (cam.y - 124) * scale, pan)
  cam.tx = cam.cx + shift
  cam.ty = cam.cy + (cam.y - 124) * scale
  cam.lx = cam.cx + (246 * seat.side - cam.x) * scale
  cam.ly = cam.cy + (cam.y - 232) * scale
  cam.scale = scale
  cam.shutter = peak(a, 1.13, 1.85, 2.47)
  cam.roll = seat.side * (0.055 * cam.shutter - 0.012 * peak(a, 2, 2.42, 2.73))
}

export function camera(w, h, t, arrival = -1, seat) {
  const shot = seat ? fullShot : fastShot
  // The environment eases to 7% speed while the independent soul keeps moving.
  const a = Math.max(0, arrival)
  const worldTime = t - a + 0.07 * a + 0.93 * 0.26 * (1 - Math.exp(-a / 0.26))
  const cam = aisleCamera(w, h, worldTime)
  Object.assign(cam, {
    t: worldTime,
    time: t,
    arrival,
    seat,
    shot,
    roll: 0,
    shutter: 0,
    dim: ease(arrival, 0, seat ? 0.67 : 0.29) * (1 - 0.47 * ease(a, 1.37, 2.34)),
    flood: clamp((a - shot.flood) / (shot.cover - shot.flood)),
    resolve: clamp((a - shot.cover) / (shot.end - shot.cover)),
  })
  if (seat && arrival >= 0) turn(cam, seat, a)
  return cam
}

export function soulPoint(cam) {
  const { cx, x, z, f, w, h, t, seat, arrival: a, shot } = cam
  const door = ease(t, 2.36, 3.9) * (1 - ease(t, 4.04, 5.84))
  const enter = ease(t, 4.5, 6.5)
  const trailX = 0.49 + 0.15 * Math.sin(1.97 * t - 0.92) + 0.025 * Math.sin(t * 3.24)
  const aisleX =
    0.5 + Math.min(1, h / w) * (0.092 * Math.sin(1.58 * t + 0.65) + 0.022 * Math.sin(2.73 * t))
  const trailY = 0.561 + 0.029 * Math.cos(t * 2.34) + 0.045 * Math.sin(t * 0.98)
  const aisleY = 0.524 + 0.038 * Math.cos(t * 2.39) + 0.024 * Math.sin(t * 1.15)
  // Follow the doorway in perspective, easing the focal distance across the
  // threshold. A hard near-plane clamp would kick the shell sideways here.
  const ahead = ease(t, 3.55, 4.26)
  const gap = 0.5 * (215 - z + Math.hypot(215 + z, 121)) + 362 * ahead
  let sx = mix(w * mix(trailX, aisleX, enter), cx - (x * f) / gap, door)
  let sy = mix(
    h * mix(trailY, aisleY, enter),
    h * (0.462 + 0.035 * ahead - 0.011 * Math.cos((t - 4.12) * 3.8)),
    door,
  )
  const launch = ease(a, seat ? 1.28 : shot.launch, seat ? 2.36 : 0.6)
  const size = Math.min(h * 0.92, w * 1.5)
  // Cross the lens on the opening beat, then pull away toward the doors.
  const close = (1 - ease(t, 0.36, 1.96)) * (1 - ease(a, 0, 0.55))
  let scale = 1.08 - 0.38 * door + close * mix(0.46, 0.89, ease(w / h, 0.65, 1.4))
  scale += enter * (0.068 * Math.sin(t * 1.56) - 0.025)
  if (seat && a >= 0) {
    const { side } = seat
    const notice = ease(a, 0.02, 0.47),
      draw = peak(a, 0.58, 1.07, 1.58)
    const dash = peak(a, 1.01, 1.58, 2.31)
    // Hover in the aisle, recoil, then hook around the nearer edge of the seat.
    sx = mix(sx, w * (0.5 + 0.049 * side), notice) - side * w * 0.042 * draw
    sy = mix(sy, h * 0.493, notice) + size * 0.017 * draw
    const destX = cam.tx + side * 51 * cam.scale
    const destY = cam.ty - (47 + 1.25 * Math.sin(4.8 * a)) * cam.scale
    sx = mix(sx, destX, launch) - side * w * 0.052 * dash
    sy = mix(sy, destY, launch) - size * 0.085 * dash
    scale += 0.48 * notice + 0.24 * draw - 0.32 * dash + 0.11 * launch
  } else if (a >= 0) {
    sx = mix(sx, w * 0.5, launch)
    sy = mix(sy, h * 0.44, launch)
    scale += 0.4 * launch
  }
  const spread = seat
    ? peak(a, 0.51, 1.24, 2.02) + 0.42 * ease(a, 2.03, 2.64)
    : 0.67 * launch + 0.26 * close
  const breathe = 1 + 0.018 * Math.sin(cam.time * 3.2) + 0.011 * Math.sin(cam.time * 4.23)
  const r = Math.max(14, Math.min(34, size * 0.032)) * scale * breathe
  if (seat && a >= 0) {
    // Maintain a pocket of dark glass between the soul and the pendant,
    // including on narrow screens where their projected paths converge.
    const margin = cam.ly + cam.scale * 30 + 1.88 * r - sy
    const distance = Math.abs(cam.lx - sx)
    const bend = 1 - ease(distance, cam.scale * 22 + r, cam.scale * 38 + 4.2 * r)
    sy += 0.5 * (margin + Math.hypot(margin, 0.52 * r)) * bend * ease(a, 0, 0.43)
  }
  return { x: sx, y: sy, r, spread, launch }
}
