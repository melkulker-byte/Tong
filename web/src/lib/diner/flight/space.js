import { clamp, ease, random } from './motion'
import { filament, bead } from './silver'
import { petalsAt } from './petals'

const sky = Array.from({ length: 245 }, (_, i) => ({
  x: random(i) * 2 - 1,
  y: random(i + 500) * 1.65 - 1,
  k: random(i + 800),
  d: random(i + 1625),
}))

export function horizon(p, cam, side) {
  const { c, ellipse, spark } = p
  const { w, t, x, y, z, cx, cy, f, seat, arrival: a } = cam
  if (side < 0 ? cx < 0 : cx > w) return
  const phase = t * 0.47 + side * 2.1
  const scale = (f * 9.2) / (3680 - z)
  const handoff = seat?.side === side ? ease(a, 0.3, 1.85) : 0
  const knot = 365 + 44 * Math.sin(phase * 1.17) + 23 * side
  const lift = 18 * Math.sin(phase * 0.7) - 32 * handoff
  c.save()
  c.translate(cx - (x * scale) / 9.2, cy + (scale * (y - 190)) / 9.2)
  c.scale(scale * side, scale)
  c.globalAlpha = 0.365 + handoff * 0.055
  const bend = -55 + lift
  filament(
    p,
    [knot + 470, 85, knot + 125, bend - 226, knot - 16, bend + 53, 82, -26],
    10,
    phase,
    0.9,
  )
  filament(
    p,
    [knot + 331, bend + 8, knot - 128, bend - 112, knot + 86, bend + 113, 82, -26],
    2.3,
    phase + 0.9,
    0.84,
  )
  filament(
    p,
    [knot + 170, -165, knot - 109, bend - 113, knot - 65, bend + 83, 56, -19],
    1.27,
    phase - 0.24,
  )
  filament(
    p,
    [knot + 532, -205, knot + 78, 139 + lift, knot - 85, -123, 138, -4],
    3.6,
    phase - 1,
    0.83,
  )
  filament(
    p,
    [knot + 532, -184, knot + 128, 148 + lift, knot - 57, -118, 85, -3],
    0.71,
    phase - 0.73,
  )
  if (!cam.low) {
    for (let i = 0; i < 42; i++) {
      const dx = 109 + random(i + side * 720) * 550
      const dy = dx * (0.32 * random(i + side * 146) - 0.24) + 9 * Math.sin(i * 3 + phase)
      const r = random(i + side * 79)
      if (r > 0.91) bead(p, dx, dy, 2 + 3.5 * Math.cos(i + phase) ** 2, 0.23 * Math.sin(phase + i))
      else {
        ellipse(dx, dy, 0.25 + r * 0.62, 0.25 + r * 0.62, '#ffe7bb')
        if (r > 0.81) spark(dx, dy, 3.9 + 1.8 * Math.sin(phase * 4 + i))
      }
    }
  }
  c.restore()
}

export function space(p, cam) {
  const { w, h, x, y, z, t, cx, cy, f } = cam
  const { c, rect, light, ellipse, spark } = p
  const skyLine = cy + h * 0.055
  rect(0, 0, w, h, p.v(0, h, '#050606', '#0b0b0a', [0.48, '#14100e'], [0.54, '#100e0d'], '#060506'))
  light(cx, skyLine, w * 0.78, h * 0.51, '#da8d544b', '#9b542826')
  const rate = clamp((z + 4200) / 5200)
  for (let i = 0; i < sky.length; i++) {
    const star = sky[i]
    const spread = 0.66 + rate * 0.84 * (star.d + 0.25)
    const sx = cx + star.x * w * spread - x * 0.1,
      sy = cy + star.y * h * spread + (y - 158) * 0.15
    if (sy > skyLine || sx < 0 || sx > w || sy < 0) continue
    const r = 0.36 + star.k ** 3 * 1.03
    c.globalAlpha = 0.34 + star.k * 0.4 + 0.16 * Math.sin(star.d * 38 + t * 1.4)
    ellipse(sx, sy, r, r, '#fff3de')
    if (i % 10 === 0) {
      light(sx, sy, 18 * r, 18 * r, '#fff6be48', '#ffefb616')
      spark(sx, sy, 10 * r)
    }
  }
  c.globalAlpha = 1
  if (z < -720) {
    // The same distant moon as the illustrated home, beyond the diner.
    const m = Math.min(w * .81, h), u = f / (6540 - z)
    const mx = cx + (.254 * w - .08 * x) * (1 + rate * .32)
    const my = cy - .187 * h - rate * m * .032
    const radius = m * .041 + 46 * u
    c.save()
    c.globalAlpha = 1 - ease(z, -2050, -745)
    light(mx, my, radius * 3.4, radius * 3.4, '#ffca7d44', '#ffc18514')
    ellipse(mx, my, radius, radius, '#f4b571')
    ellipse(mx - .1 * radius, my, .9 * radius, radius, '#ffe4b7')
    c.restore()
    petalsAt(p, cam)
  }
}
