import { ease, mix } from './motion'

const tau = Math.PI * 2

// Follow the logarithmic seams of the shader with three swept paths.
// The picture lives in a unit circle measured in screen diagonals.
function fold(c, t, i, lines) {
  const turn = i * tau / 3 + t * 0.78
  const seam = new Path2D(), sheet = new Path2D(), track = new Path2D()
  const steps = 68
  for (let j = 0; j <= 2 * steps; j++) {
    const back = j > steps
    const u = back ? 2 - j / steps : j / steps
    const r = u * u
    const angle = turn - 1.12 * Math.log(0.028 + r)
    const theta = angle - 0.19 * Math.sin(2 * angle + 1.2 * t) - 0.06 * Math.cos(5 * angle - r * 3.7)
    if (!back) {
      seam.lineTo(r * Math.cos(theta), r * Math.sin(theta))
      const a = theta + 0.075 + 0.046 * Math.sin(u * 9.7 + t)
      track.lineTo(r * Math.cos(a), r * Math.sin(a))
    }
    const b = back ? theta + 1.29 + 0.28 * Math.sin(u * 12.3 + 3 * i - t) : theta
    sheet.lineTo(r * Math.cos(b), r * Math.sin(b))
  }
  sheet.closePath()
  const a = turn + 0.43
  const x = Math.cos(a), y = Math.sin(a)
  const g = c.createRadialGradient(0.14 * x - 0.17 * y, 0.14 * y + 0.17 * x, 0,
    -0.25 * x + 0.12 * y, -0.25 * y - 0.12 * x, 0.82)
  const colors = [
    [0, '#6a585aa6'], [0.13, '#f1d8cbc9'], [0.29, '#fffce9d9'], [0.32, '#fff1dfed'],
    [0.34, '#6d5d594a'], [0.39, '#63575ab0'], [0.445, '#ffe3d1c7'], [0.49, '#fffcf7e0'],
    [0.516, '#fff7ecd8'], [0.533, '#e3c3b697'], [0.627, '#69544ea4'], [0.72, '#edd7c698'],
    [0.74, '#fffff6db'], [0.83, '#af958dad'], [1, '#443431a6'],
  ]
  for (const [position, color] of colors) g.addColorStop(position, color)
  c.fillStyle = g
  c.fill(sheet)
  c.lineWidth = 0.0011
  c.strokeStyle = '#fffcf1c4'
  c.stroke(sheet)
  c.save()
  c.translate(.008 * x, .008 * y)
  c.rotate(0.39 + .057 * Math.cos(2.7 * t + i))
  c.scale(1.1, 0.81)
  c.globalAlpha *= 0.55
  c.fill(sheet)
  c.stroke(sheet)
  c.restore()
  c.save()
  c.lineWidth = 0.009
  c.strokeStyle = '#fff1dd59'
  c.stroke(seam)
  c.rotate(-0.025)
  c.lineWidth = 0.0013
  c.strokeStyle = '#ffe6cecc'
  c.stroke(seam)
  if (lines) {
    c.rotate(-0.034)
    c.lineWidth = 0.00086
    c.strokeStyle = '#fff6df8f'
    c.stroke(seam)
    c.setLineDash([0.0038, 0.0095])
    c.lineWidth = 0.0018
    c.strokeStyle = '#fffdf5'
    c.stroke(track)
  }
  c.restore()
}

function outline(t, r, rad, flat, settle, slim) {
  const shape = new Path2D()
  const bloom = 1 - ease(t, 0.71, 0.93)
  for (let i = 0; i < 150; i++) {
    const a = (i * tau) / 150
    const angle = a + Math.log(0.028 + r) * 1.12 - t * 0.78 + 0.22 * Math.sin(2 * a + t)
    const crest = 0.5 + 0.5 * Math.cos(3 * angle)
    const petal = 0.74 + 0.53 * crest * crest + 0.161 * Math.cos(2 * angle - 0.4) + 0.06 * Math.sin(7 * angle)
    const span = mix(r * mix(1, petal, bloom), (slim ? 1.29 : 2.31) * rad, settle)
    shape.lineTo(span * Math.cos(a), span * Math.sin(a) / flat)
  }
  shape.closePath()
  return shape
}

// Lightweight alternative for devices that cannot create a hardware GL
// surface. Clipped, reflected copies of the live image follow a moving rim.
export function mercury2d(surface) {
  const c = surface.getContext('2d')
  let reflection
  function mirrored(scene) {
    const tile = document.createElement('canvas')
    const k = Math.min(1, Math.sqrt(330000 / (scene.width * scene.height)))
    const a = Math.round(k * scene.width),
      b = Math.round(k * scene.height)
    tile.width = a * 2
    tile.height = b * 2
    const g = tile.getContext('2d', { alpha: false })
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        g.setTransform(sx, 0, 0, sy, a, b)
        g.drawImage(scene, 0, 0, a, b)
      }
    }
    return { pattern: c.createPattern(tile, 'repeat'), a, b }
  }
  function render(scene, cam, head, target, hold) {
    const { w, h, resolve, flood, shutter } = cam
    const reach = Math.hypot(w, h)
    const k = ease(resolve, 0, 0.54)
    const x = mix(head.x, target.x, k),
      y = mix(head.y, target.y, k)
    c.setTransform(surface.width / w, 0, 0, surface.height / h, 0, 0)
    c.clearRect(0, 0, w, h)
    c.save()
    c.translate(x, y)
    const image = (zoom) => {
      c.save()
      c.scale(zoom, zoom)
      c.drawImage(scene, -x, -y, w, h)
      c.restore()
    }
    if (!resolve) {
      image(1 + hold * 0.03)
      if (shutter > 0.015) {
        for (let i = 1; i <= 4; i++) {
          c.globalAlpha = shutter * 0.16
          image(1 + i * 0.012 * shutter)
        }
        c.globalAlpha = 1
      }
    }
    if (flood > 0) {
      reflection ??= mirrored(scene)
      const t = flood + resolve
      const rad = (target.r ?? 42) / reach
      const slim = target.r < 60
      const side = cam.seat?.side ?? 1
      const opacity = 1 - ease(resolve, 0.72, 0.98)
      const settle = ease(resolve, 0.55, 0.78)
      const flat = mix(1, slim ? 1.035 : 1.81, ease(resolve, 0.48, 0.91))
      const r = 0.95 * ease(flood) * (1 - ease(resolve, 0.24, slim ? 0.88 : 1))
      const shape = outline(t, r, rad, flat, settle, slim)
      c.scale(reach, reach)
      c.rotate(-0.26 * settle)
      c.scale(side, 1)
      c.save()
      c.clip(shape)
      const sky = c.createLinearGradient(0.1, -0.41, -0.1, 0.4)
      const colors = ['#e4c7b9', '#ffe5d6', '#b5a39a', '#fffcee', '#847777', '#efd3bc', '#ffe6d5']
      colors.forEach((s, i) => sky.addColorStop(i / (colors.length - 1), s))
      c.globalAlpha = opacity
      c.fillStyle = sky
      c.fillRect(-1, -1, 2, 2)
      // Keep one live reflection under all three surfaces. A small
      // magnification change reads as refraction, not a second camera.
      const { a, b, pattern } = reflection
      c.save()
      const z = 1.78 + 0.16 * Math.sin(t * 2.52)
      c.rotate(0.23 + 0.37 * t)
      c.scale((z * w) / (a * reach), (z * h) / (b * reach))
      c.globalAlpha = opacity * (0.235 - 0.152 * ease(flood, 0.24, 0.81))
      c.fillStyle = pattern
      c.fillRect(-a * 7, -b * 7, 14 * a, 14 * b)
      c.restore()
      for (let i = 0; i < 3; i++) fold(c, t, i, !cam.low)
      const glint = c.createRadialGradient(0, 0, 0, 0, 0, 0.16)
      glint.addColorStop(0, '#fffdf8')
      glint.addColorStop(0.19, '#fff8eabf')
      glint.addColorStop(1, '#ffe2cc00')
      c.fillStyle = glint
      c.fillRect(-0.24, -0.24, 0.48, 0.48)
      c.restore()
      c.lineWidth = 0.002
      c.globalAlpha = opacity
      c.strokeStyle = '#fff4df'
      c.stroke(shape)
      if (resolve > 0.17) {
        c.setTransform(surface.width / w, 0, 0, surface.height / h, 0, 0)
        c.translate(target.x, target.y)
        c.scale(reach, reach)
        c.rotate(-0.26 * settle)
        const opening = ease(resolve, 0.17, 0.59)
        const rx = rad * mix(opening * (1.64 + 0.34 * opening), slim ? 1.16 : 2.10, settle)
        c.beginPath()
        c.ellipse(0, 0, rx, rx / flat, 0, 0, tau)
        c.stroke()
        c.globalCompositeOperation = 'destination-out'
        c.globalAlpha = 1
        c.fill()
      }
    }
    c.restore()
  }
  return { render, dispose() {} }
}
