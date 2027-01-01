import { ease, mix } from './motion'
import { focus, sculpture, vertexSize } from './ribbons.js'

// Keep the same projected rails, pivot and timing on hardware without GL.
// Draw the edges directly so subpixel ribbons stay legible on small screens.
export function mercury2d(surface) {
  const c = surface.getContext('2d')
  const mesh = sculpture()
  const step = vertexSize * 2
  let white, weight, stroke

  function draw(data, start, end, material) {
    const middle = start + step * Math.floor((end - start) / step / 2)
    const last = end - step
    const x = data[start],
      y = data[start + 1]
    c.globalAlpha = data[middle + 5]
    c.beginPath()
    if (material < 3) {
      for (let i = start; i < end; i += step) c.lineTo(data[i], data[i + 1])
      if (material === 0) {
        for (let i = end - vertexSize; i > start; i -= step) c.lineTo(data[i], data[i + 1])
        c.closePath()
        const metal = c.createLinearGradient(x, y, data[last], data[last + 1])
        const at = 0.43 + 0.19 * Math.sin(data[start + 4] + data[middle + 8] * 4)
        metal.addColorStop(0, '#ffebd766')
        metal.addColorStop(0.13, '#fffbf6bf')
        metal.addColorStop(at - 0.094, '#95858091')
        metal.addColorStop(at - 0.026, '#342625ed')
        metal.addColorStop(at, '#ffcf9bbf')
        metal.addColorStop(at + 0.056, '#fffefbfe')
        metal.addColorStop(at + 0.123, '#e1dac5a0')
        metal.addColorStop(at + 0.19, '#edccc990')
        metal.addColorStop(0.86, '#482c296d')
        metal.addColorStop(1, '#fff8df6a')
        c.fillStyle = metal
        c.fill()
        c.strokeStyle = '#fffef5be'
        c.lineWidth = weight * 0.8
      } else {
        c.strokeStyle = stroke
        c.lineWidth = weight
        if (material === 2) c.setLineDash([weight * 1.4, weight * 5])
      }
      c.stroke()
      if (material === 2) c.setLineDash([])
    } else {
      const w = data[end - vertexSize] - x,
        h = data[end - vertexSize + 1] - y
      c.strokeStyle = stroke
      c.lineWidth = weight
      if (material === 3) c.strokeRect(x, y, w, h)
      else {
        c.moveTo(x + w * 0.28, y + h * 0.5)
        c.lineTo(x + w * 0.72, y + h * 0.5)
        c.moveTo(x + w * 0.5, y + h * 0.3)
        c.lineTo(x + w * 0.5, y + h * 0.7)
        c.stroke()
      }
    }
  }

  function render(scene, cam, head, target, hold) {
    const { w, h, resolve, flood, shutter } = cam
    const pose = focus(cam, head, target)
    const { pivotX: x, pivotY: y, t, eye, density } = pose
    const diagonal = Math.hypot(w, h)
    c.setTransform(surface.width / w, 0, 0, surface.height / h, 0, 0)
    c.clearRect(0, 0, w, h)
    // The drawing underneath remains visible until the cover. On software
    // renderers copying that image even once per frame can starve the CPU.
    const cheap = cam.quality >= 3
    if (!resolve && flood < 0.9 && (!cheap || flood > 0)) {
      c.save()
      c.translate(x, y)
      const zoom = 1 + hold * 0.028
      c.scale(zoom, zoom)
      if (!cheap) c.drawImage(scene, -x, -y, w, h)
      if (shutter > 0.02 && !cheap) {
        c.globalAlpha = shutter * 0.19
        for (let i = 0; i < 3; i++) {
          c.scale(1 + 0.014 * shutter, 1 + 0.014 * shutter)
          c.drawImage(scene, -x, -y, w, h)
        }
      }
      // Magnify only the portion of the last seat inside the glass.
      if (flood > 0) {
        c.globalAlpha = 1
        c.beginPath()
        c.arc(0, 0, diagonal * (0.006 + 0.72 * flood ** 2.38), 0, Math.PI * 2)
        c.clip()
        const z = 1 + 0.34 * ease(flood, 0, 0.59)
        c.scale(z, z)
        c.rotate(0.075 * pose.side * flood)
        c.drawImage(scene, -x, -y, w, h)
      }
      c.restore()
    }
    if (!flood) return

    white = ease(flood, 0.59, 0.93) * (1 - ease(resolve, 0.05, 0.46))
    const tint = (start, end, amount = white) =>
      'rgb(' + start.map((v, i) => Math.round(mix(v, end[i], amount))).join(',') + ')'
    stroke = tint([255, 234, 201], [104, 73, 56])
    const lift = ease(flood, 0.07, 0.81)
    const fade = 1 - ease(resolve, 0.285, 0.72)
    const iris = pose.aperture
    c.save()
    if (fade > 0) {
      const field = c.createRadialGradient(x, y, 0, x, y, diagonal * 0.72)
      field.addColorStop(0, '#fffcf5')
      field.addColorStop(0.019, tint([255, 239, 206], [255, 255, 255]))
      field.addColorStop(0.1, tint([155, 80, 43], [255, 252, 246]))
      field.addColorStop(0.35, tint([44, 22, 17], [252, 234, 223]))
      field.addColorStop(1, tint([17, 14, 12], [212, 202, 196]))
      c.fillStyle = field
      c.globalAlpha = lift * fade
      c.fillRect(0, 0, w, h)
      // Invert the glint at the same instant as the full-screen shader.
      // One four-point silhouette keeps it crisp even at the lowest tier.
      const negative = ease(t, 0.825, 0.969) * (1 - ease(t, 1.01, 1.17))
      c.save()
      c.translate(x, y)
      c.rotate(-0.28 * pose.side)
      const size = diagonal * (0.026 - 0.009 * negative)
      c.scale(size, size)
      c.globalAlpha = ease(flood, 0, 0.18) * (1 - ease(resolve, 0.21, 0.52))
      c.fillStyle = tint([255, 251, 238], [54, 34, 28], negative)
      c.beginPath()
      c.moveTo(-2, 0)
      c.quadraticCurveTo(0, 0.1, 0, 1)
      c.quadraticCurveTo(0, 0.1, 2, 0)
      c.quadraticCurveTo(0, -0.1, 0, -1)
      c.quadraticCurveTo(0, -0.1, -2, 0)
      c.fill()
      c.restore()
      if (iris > 0) {
        const hole = c.createRadialGradient(
          target.x,
          target.y,
          0,
          target.x,
          target.y,
          (eye + 10) * iris,
        )
        hole.addColorStop(0, '#000')
        hole.addColorStop(0.73, '#000')
        hole.addColorStop(1, '#0000')
        c.globalCompositeOperation = 'destination-out'
        c.fillStyle = hole
        c.globalAlpha = 1
        c.fillRect(target.x - eye - 12, target.y - eye - 12, 2 * eye + 24, 2 * eye + 24)
        c.globalCompositeOperation = 'source-over'
      }
    }
    weight = density * Math.max(1, Math.sqrt(w / surface.width))
    mesh.build(pose, cam.low, draw)
    c.restore()
  }
  return { render, dispose() {} }
}
