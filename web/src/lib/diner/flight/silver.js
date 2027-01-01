// Bands of reflected sky, sodium light, red vinyl and dark floor. The bright
// horizon is deliberately razor thin even on the widest pieces of metal.
export function alloy(p, x, y, dx, dy, k = 0) {
  const a = 0.45 + 0.057 * Math.sin(k)
  return p.linear(
    x,
    y,
    x + dx,
    y + dy,
    '#f7f7ea',
    [0.075, '#988f8c'],
    [0.19, '#232423'],
    [0.27, '#78766e'],
    [a - 0.05, '#f6edd9'],
    [a, '#ffffff'],
    [a + 0.019, '#4b423c'],
    [a + 0.065, '#100f11'],
    [a + 0.2, '#281618'],
    [0.78, '#af6448'],
    [0.86, '#f8dbb0'],
    [0.944, '#505052'],
    '#fff6f1',
  )
}

export function bead(p, x, y, r, tilt = 0) {
  const { c, ellipse, path } = p
  c.save()
  c.translate(x, y)
  c.rotate(tilt)
  c.scale(r, r)
  ellipse(0, 0, 1, 1, alloy(p, -0.2, -0.99, 0.32, 2))
  const rim = c.createRadialGradient(-0.12, -0.1, 0.32, 0, 0, 1)
  rim.addColorStop(0, '#00000000')
  rim.addColorStop(0.77, '#13080e96')
  rim.addColorStop(1, '#ede5e09f')
  ellipse(0, 0, 1, 1, rim)
  path(
    'M-.92 -.13Q-.36 .06 .17 -.11Q.64 -.28 .94 -.13Q.59 -.2 .17 -.06Q-.52 .15 -.92 -.13',
    '#fff8e6',
  )
  path('M-.83 -.26Q-.72 -.88 .24 -.91Q-.13 -.88 -.22 -.74Q-.57 -.78 -.83 -.26', '#fffdf5')
  c.restore()
}

// Sweep a tapered profile along a cubic spine. A moving highlight is offset
// across the width of the metal as the spine twists toward the light.
export function filament(p, points, width, phase, alpha = 1, steps = 24) {
  const { c, path, h } = p
  const [x0, y0, x1, y1, x2, y2, x3, y3] = points
  const plus = [],
    minus = [],
    glint = []
  for (let i = 0; i <= steps; i++) {
    const t = i / steps,
      u = 1 - t
    const x = u * u * u * x0 + 3 * t * u * u * x1 + 3 * t * t * u * x2 + t * t * t * x3
    const y = u * u * u * y0 + 3 * t * u * u * y1 + 3 * t * t * u * y2 + t * t * t * y3
    const dx = u * u * (x1 - x0) + 2 * t * u * (x2 - x1) + t * t * (x3 - x2)
    const dy = u * u * (y1 - y0) + 2 * t * u * (y2 - y1) + t * t * (y3 - y2)
    const twist = Math.sin(t * 6 + phase)
    const s =
      (width * Math.pow(Math.sin(Math.PI * t), 0.62) * (1.38 - t) * (0.67 + 0.33 * twist)) /
      Math.max(0.0001, Math.hypot(dx, dy))
    plus.push(x - dy * s, y + dx * s)
    minus.push(x + dy * s, y - dx * s)
    glint.push(x - dy * s * twist * 0.84, y + dx * s * twist * 0.84)
  }
  function strand(a, b) {
    const d = new Path2D()
    d.moveTo(a[0], a[1])
    for (let i = 2; i < a.length; i += 2) d.lineTo(a[i], a[i + 1])
    for (let i = b.length - 2; i >= 0; i -= 2) d.lineTo(b[i], b[i + 1])
    d.closePath()
    return d
  }
  c.save()
  c.globalAlpha *= alpha
  const extent = x3 - x0 || 0.01
  const metal = h(
    x0,
    extent,
    '#ccaa8a',
    '#231c20',
    '#e0d7d0',
    '#fff8ea',
    '#373535',
    '#8a7367',
    '#fcad70',
    '#fffefa',
    '#363432',
    '#dfcfb6',
  )
  const edge = h(
    x0,
    extent,
    '#ffe8bc',
    '#ffffff',
    '#867e7c',
    '#fff3ed',
    '#ffffff',
    '#0d0d11',
    '#fce0da',
    '#fff6d1',
  )
  path(strand(plus, minus), metal)
  path(strand(glint, plus), edge)
  c.restore()
}
