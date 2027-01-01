import { camera, soulPoint, ease, peak, mix, first, spacing } from './motion.js'

// Direction is a pair of small turns INTO the picture. The soul always has a
// forward component, even when its projection stops or doubles back. A wide
// time window smooths the shoulders without delaying the tip of the light.
function attitude(cam) {
  const { w, h, t, seat, arrival: a } = cam
  const from = soulPoint(camera(w, h, t - 0.31)),
    to = soulPoint(camera(w, h, t + 0.215))
  const vx = (to.x - from.x) / Math.min(w, h * 1.88)
  const vy = (to.y - from.y) / h
  const entry = peak(t, 2.27, 3.93, 5.01)
  const look = ease(a, 0, seat ? 0.69 : 0.4)
  const lean = 0.775 * Math.tanh(5.79 * vx) * (1 - 0.47 * entry)
  const lift = -0.267 + 0.196 * Math.tanh(9 * vy)
  const reach = seat ? seat.side * (0.95 + 0.13 * cam.shutter - 0.77 * ease(a, 1.64, 2.74)) : 0
  return {
    yaw: mix(lean, reach, look),
    pitch: mix(lift, -0.18 - 0.16 * peak(a, 0.87, 1.48, 2.49), look),
  }
}

// The near and far versions share the same continuous curve. Store its
// fixed coefficients once to keep the per-frame work in the moving parts.
function samples(n) {
  return Array.from({ length: n + 1 }, (_, i) => {
    const u = i / n,
      v = u * u
    return {
      u,
      v,
      tip: v * (2 - u),
      shoulder: 1 - (1 + u * 5.25) * Math.exp(-u * 5.25),
      bulge: 0.088 + 7.03 * u * Math.exp(-3.52 * u),
      width:
        i === n ? 0 : Math.sin(u * Math.PI) ** 0.91 * (0.29 + 1.01 * (1 - ease(u, 0.23, 0.62))),
    }
  })
}
const full = samples(48),
  light = samples(30)

export function glide(cam) {
  const { w, h, seat, time, arrival: a } = cam
  const head = soulPoint(cam)
  const { yaw, pitch } = attitude(cam)
  // Samples are positions in time, not a buffer of the last N rendered frames.
  // Keeping the old bends in the wake lets the tips drift past the shoulders.
  const lag = 0.62 + cam.shutter * 0.19
  const path = (cam.low ? light : full).map((section) => {
    const d = section.u * lag
    const p = soulPoint(camera(w, h, time - d, a - d, seat))
    const x = (p.x - head.x) / head.r
    const y = (p.y - head.y) / head.r
    return { section, x, y, trailX: 3.23 * Math.tanh(x / 4.13), trailY: 3.1 * Math.tanh(y / 3.1) }
  })
  const inside = ease(cam.z, -710, -145)
  const scale = head.r / mix(17.6, 14.4, ease(a, 1.45, 2.58))
  const depth = cam.z + cam.f / scale
  const lampPhase = (depth - first - spacing / 2) * ((Math.PI * 2) / spacing)
  const lamp = inside * (0.5 + 0.5 * Math.cos(lampPhase))
  const worldX = cam.x + (head.x - cam.cx) / scale
  const worldY = cam.y - (head.y - cam.cy) / scale
  const lightSide = Math.tanh(worldX / 92)
  return { head, yaw, pitch, path, inside, lamp, lightSide, scale, depth, worldX, worldY }
}

// A curve in local coordinates (u across, v down, d forward). Two axes
// pivot about the core. There is deliberately no spin about the view axis.
export function basis(yaw, pitch) {
  const cy = Math.cos(yaw),
    sy = Math.sin(yaw),
    cp = Math.cos(pitch),
    sp = Math.sin(pitch)
  return {
    right: [cy, 0, sy],
    down: [-sy * sp, cp, cy * sp],
    forward: [sy * cp, sp, -cy * cp],
  }
}

// Start angle, curvature, length, width, radius and delay. The wider blades
// wrap the light. Fine companions slip past them as they leave the shell.
const leaves = [
  [-1.29, 0.93, 1.08, 0.292, 0.81, 0],
  [1.87, 0.98, 0.937, 0.231, 0.755, 1.5],
  [0.33, 1.01, 0.72, 0.18, 0.702, 3.5],
  [-2.81, 1.09, 0.73, 0.09, 0.716, 5.1],
  [-1.55, 1.07, 1.075, 0.037, 1.09, 0.18],
  [1.67, 1.08, 1.088, 0.031, 1.02, 2.3],
  [-0.51, 1.68, 0.96, 0.014, 1.17, 4.21],
  [-2.71, 1.24, 0.97, 0.017, 1.21, 4.4],
  [-0.96, 0.86, 1.08, 0.133, 1.16, 2.9],
  [2.47, 1.05, 0.95, 0.094, 1.48, 3.8],
]

export function plumes(cam, pose) {
  const { head, path, yaw, pitch } = pose
  const { spread: open } = head
  const { right, down, forward } = basis(yaw, pitch)
  const t = cam.time
  const result = []
  for (let j = 0; j < leaves.length; j++) {
    const unfolding = j >= 8
    if ((unfolding && open < 0.012) || (cam.low && (j === 6 || j === 7))) continue
    const [angle, curl, size, width, radius, offset] = leaves[j]
    const points = []
    const flex = 0.165 * Math.sin(t * 1.82 + offset) + 0.08 * Math.cos(t * 2.51 + offset * 1.76)
    const length = size * (3.76 + open * 2.0)
    for (const { section, trailX, trailY } of path) {
      const { u, v, shoulder, tip, bulge } = section
      const wave = t * 2.7 + offset - u * 5.8
      const d = 0.62 - 2.57 * u - (length - 1.95) * v * u
      const theta = angle + curl * (0.685 - 1.41 * shoulder) + flex + 0.4 * tip * Math.sin(wave)
      const radial =
        radius *
        (bulge + tip * (0.58 + 0.26 * Math.cos(wave * 0.71))) *
        (1 + open * (0.018 + 1.34 * tip))
      const across = radial * Math.cos(theta)
      const up = radial * Math.sin(theta)
      const depth = across * right[2] + up * down[2] + d * forward[2]
      // Perspective opens up the near ends of the foils as the camera banks.
      const projection = 1 / (1 - depth * 0.034)
      const weight = v * (1 - open * 0.92) * 0.697
      const x =
        (across * right[0] + up * down[0] + mix(d * forward[0], trailX, weight)) * projection
      const y =
        (up * down[1] + mix(d * forward[1], trailY * 0.51 + 1.52 * tip, weight)) * projection
      const thick =
        section.width * (1 + 0.23 * Math.sin(u * 8.8 + t * 1.65 + offset)) * (unfolding ? open : 1)
      points.push({ x, y, z: depth, r: width * thick * projection })
    }
    const a = angle + 0.61 * curl + flex
    const axis = right.map((v, k) => -Math.sin(a) * v + Math.cos(a) * down[k])
    result.push({ points, offset, axis, fine: width < 0.05 })
  }
  return result
}
