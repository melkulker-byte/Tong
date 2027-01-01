import { lettering } from '../lettering'

const word = new Path2D(lettering)

// Glow is static. Cache it across visits, but stroke the sign's contours
// at the current display resolution as the camera approaches.
let haloCanvas
export function prepareHalo() {
  if (haloCanvas) return haloCanvas
  const halo = document.createElement('canvas')
  halo.width = 1100
  halo.height = 700
  const glow = halo.getContext('2d')
  glow.scale(4, 4)
  glow.translate(36, 32)
  glow.lineJoin = glow.lineCap = 'round'
  glow.lineWidth = 10
  glow.strokeStyle = '#ff5a27'
  glow.shadowColor = '#ff3512'
  glow.shadowBlur = 62
  glow.stroke(word)
  glow.shadowColor = '#ff8529'
  glow.shadowBlur = 20
  glow.stroke(word)
  haloCanvas = halo
  return halo
}

// Reuse the painted set at normal viewing distances. Hero close-ups can
// still call the source illustration directly for pixel-sharp edges.
export function plate(draw, x, y, w, h, scale = 2) {
  let canvas
  return (p) => {
    if (!canvas) {
      canvas = document.createElement('canvas')
      canvas.width = Math.ceil(w * scale)
      canvas.height = Math.ceil(h * scale)
      const ctx = canvas.getContext('2d')
      ctx.scale(canvas.width / w, canvas.height / h)
      ctx.translate(-x, -y)
      draw(paint(ctx))
    }
    if (p) p.c.drawImage(canvas, x, y, w, h)
  }
}

const paths = new Map()
export function paint(c) {
  const lights = new Map()
  const gradients = (g, stops) => {
    stops.forEach((s, i) =>
      Array.isArray(s) ? g.addColorStop(s[0], s[1]) : g.addColorStop(i / (stops.length - 1), s),
    )
    return g
  }
  const linear = (x, y, x2, y2, ...colors) =>
    gradients(c.createLinearGradient(x, y, x2, y2), colors)
  const h = (x, w, ...colors) => linear(x, 0, x + w, 0, ...colors)
  const v = (y, d, ...colors) => linear(0, y, 0, y + d, ...colors)
  function rect(x, y, w, h, fill, r = 0) {
    c.fillStyle = fill
    if (!r) {
      c.fillRect(x, y, w, h)
      return
    }
    c.beginPath()
    c.roundRect(x, y, w, h, r)
    c.fill()
  }
  function ellipse(x, y, rx, ry, fill) {
    c.fillStyle = fill
    c.beginPath()
    c.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI)
    c.fill()
  }
  function path(pts, fill, stroke, width = 1) {
    let p = pts
    if (typeof pts === 'string') {
      p = paths.get(pts)
      if (!p) {
        p = new Path2D(pts)
        if (paths.size < 96) paths.set(pts, p)
      }
    }
    if (fill) {
      c.fillStyle = fill
      c.fill(p)
    }
    if (stroke) {
      c.strokeStyle = stroke
      c.lineWidth = width
      c.stroke(p)
    }
  }
  function line(x1, y1, x2, y2, color, width) {
    c.beginPath()
    c.moveTo(x1, y1)
    c.lineTo(x2, y2)
    c.strokeStyle = color
    c.lineWidth = width
    c.stroke()
  }
  function quad(x1, y1, x2, y2, x3, y3, x4, y4, fill) {
    c.beginPath()
    c.moveTo(x1, y1)
    c.lineTo(x2, y2)
    c.lineTo(x3, y3)
    c.lineTo(x4, y4)
    c.closePath()
    c.fillStyle = fill
    c.fill()
  }
  // Elliptical light falloff is independent of the crisp shape it surrounds.
  function light(x, y, rx, ry, inner, mid, falloff = 0.42) {
    if (rx <= 0 || ry <= 0) return
    c.save()
    c.translate(x, y)
    c.scale(rx, ry)
    const key = inner + mid + falloff
    let g = lights.get(key)
    if (!g) {
      g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
      g.addColorStop(0, inner)
      g.addColorStop(falloff, mid)
      const low = Math.round(parseInt(mid.slice(-2), 16) * 0.27)
        .toString(16)
        .padStart(2, '0')
      g.addColorStop(falloff + (1 - falloff) * 0.53, mid.slice(0, 7) + low)
      g.addColorStop(1, mid.slice(0, 7) + '00')
      lights.set(key, g)
    }
    rect(-1, -1, 2, 2, g)
    c.restore()
  }
  function spark(x, y, r, color = '#fff9eb') {
    c.save()
    c.translate(x, y)
    c.scale(r, r)
    path('M0 -1Q.03 -.03 .75 0Q.03 .03 0 1Q-.03 .03 -.75 0Q-.03 -.03 0 -1Z', color)
    c.restore()
  }
  function chrome(x, w) {
    return h(x, w, '#504844', '#fff2df', '#847972', '#322b28', '#b3a390', '#fff0dc', '#847468')
  }
  const halo = prepareHalo()
  function sign(x, y, k) {
    c.save()
    c.translate(x, y)
    c.rotate(-0.11)
    c.scale(k, k)
    c.translate(-102, -56)
    c.lineCap = c.lineJoin = 'round'
    c.drawImage(halo, -36, -32, 275, 175)
    path(word, null, '#ff9b57', 8.1)
    path(word, null, '#fffee0', 5.7)
    c.restore()
  }
  function bulb(x, y, r, amount = 0) {
    light(x, y, r * 3.6, r * 3.6, '#ffbb6380', '#ff9e3b31')
    light(x, y, r * 1.85, r * 1.85, '#ffde7dd9', '#fffcb26a', 0.54)
    ellipse(x, y, r, r, v(y - r, 2 * r, '#fffef1', '#fffada', '#ffdf9b'))
    if (amount > 0) {
      c.save()
      c.globalAlpha *= amount
      light(x, y, 6 * r, 5 * r, '#fff1ad9a', '#ffa23b46')
      ellipse(x, y, r, r, '#ffffec')
      c.restore()
    }
  }
  return { c, h, v, linear, rect, ellipse, path, line, quad, light, spark, chrome, sign, bulb }
}
