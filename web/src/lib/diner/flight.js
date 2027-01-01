import { lens, prepareLens as warmLens } from './flight/lens'
export { prepareHalo } from './flight/paint'
export { prepareSet } from './flight/interior'
export { prepareEffects } from './flight/soundscape'

import { paint } from './flight/paint'
import { camera, chooseTable, ease, peak, soulPoint } from './flight/motion'
import { space } from './flight/space'
import { soul } from './flight/soul'
import { glide } from './flight/glide'
import { prepareShell, shellRenderer } from './flight/shell'
import { exterior } from './flight/exterior'
import { interior } from './flight/interior'
import { qualityController } from './flight/quality'

let primed = false,
  playing = 0
// Run the opening draw on a small scratch surface once. This caches the
// silhouettes, exterior guests and actual depth-tested shell before playback.
export function prepareOpening() {
  // A direct link may already be playing by the time idle work runs.
  if (playing) return
  const shell = prepareShell()
  if (primed) return
  primed = true
  const w = Math.max(1, window.innerWidth)
  const h = Math.max(1, window.innerHeight)
  const canvas = document.createElement('canvas')
  const scale = Math.min(1, 640 / Math.max(w, h))
  canvas.width = Math.ceil(w * scale)
  canvas.height = Math.ceil(h * scale)
  const p = paint(canvas.getContext('2d', { alpha: false }))
  p.c.scale(scale, scale)
  const cam = camera(w, h, 0)
  cam.quality = shell ? 0 : 3
  cam.low = !shell
  cam.pose = glide(cam)
  space(p, cam)
  exterior(p, cam)
  soul(p, cam, shell)
}

export function prepareLens() {
  if (!playing) warmLens()
}

function attention(p, cam) {
  if (!cam.dim) return
  const { w, h, dim, lx, ly, scale, seat, arrival } = cam
  const { c, light, rect } = p
  c.save()
  c.globalAlpha *= dim
  if (seat && arrival > 1.15) {
    const q = ease(arrival, 1.15, 2.39)
    const iris = c.createRadialGradient(cam.tx, cam.ty, 0, cam.tx, cam.ty, 238 * scale)
    iris.addColorStop(0, 'rgba(8,7,8,' + (0.55 - 0.55 * q) + ')')
    iris.addColorStop(0.48, 'rgba(8,7,8,' + (0.55 - 0.43 * q) + ')')
    iris.addColorStop(1, '#0807088c')
    rect(0, 0, w, h, iris)
  } else rect(0, 0, w, h, '#0807088c')
  if (seat) {
    const glow = 1 + 0.38 * Math.sin(Math.min(1, arrival / 0.53) * Math.PI)
    c.globalAlpha *= 1 - 0.7 * ease(arrival, 0.6, 1.64)
    c.globalCompositeOperation = 'lighter'
    light(lx, ly, 174 * scale * glow, 170 * scale * glow, '#ffd884fb', '#ff983e47')
    light(lx, ly, 54 * scale, 54 * scale, '#fff8b3ff', '#fff7cb83')
    c.save()
    c.globalAlpha *= peak(arrival, 0, 0.22, 1.01)
    light(lx, ly, 212 * scale * glow, 2.5 * scale, '#ffffd5', '#ffc0687f')
    c.restore()
    c.globalCompositeOperation = 'source-over'
    c.globalAlpha = cam.dim * ease(arrival, 1.54, 2.39)
    light(cam.tx, cam.ty, 164 * scale, 88 * scale, '#ff913025', '#ff824b0d')
  }
  c.restore()
}

export function flight(canvas) {
  primed = true
  const c = canvas.getContext('2d', { alpha: false })
  if (!c) throw Error('Canvas unavailable')
  const p = paint(c)
  const fx = lens(canvas)
  const shell = shellRenderer()
  const quality = qualityController(!shell)
  playing++
  let warmed = false,
    prior,
    previousTime
  let w,
    h,
    seat,
    start,
    previousLevel,
    previousRatio,
    compact = false
  function resize() {
    w = Math.max(1, canvas.clientWidth)
    h = Math.max(1, canvas.clientHeight)
    const ratio = quality.ratio(w, h, devicePixelRatio)
    const density = compact ? Math.min(ratio, Math.sqrt(1420000 / (w * h))) : ratio
    const width = Math.round(w * density),
      height = Math.round(h * density)
    if (canvas.width !== width) canvas.width = width
    if (canvas.height !== height) canvas.height = height
    c.setTransform(width / w, 0, 0, height / h, 0, 0)
    previousLevel = quality.level
    previousRatio = devicePixelRatio
  }
  return {
    frame(t, arrival = -1, early = false, dirty = false, deliveredAt) {
      const now = performance.now()
      if (arrival >= 0 && fx.compact && !compact) {
        compact = true
        dirty = true
      }
      const changed =
        !w || dirty || quality.level !== previousLevel || previousRatio !== devicePixelRatio
      if (changed) resize()
      if (arrival >= 0) {
        start ??= t - arrival
        if (!early) seat ??= chooseTable(w, h, start)
        t = start + arrival
      }
      const cam = camera(w, h, t, arrival, seat)
      cam.low = quality.level > 0
      cam.quality = quality.level
      cam.left = 0
      cam.right = w
      cam.bottom = h
      // The lens retains the last diner reflection as it opens. No need
      // to redraw the full room and depth-tested shell underneath it.
      if (cam.flood >= 0.22 && prior && !changed) {
        fx.frame(cam, soulPoint(cam), quality.level)
        return cam
      }
      // WebKit may copy canvas textures through CPU memory. Submit the
      // last finished painting before starting the next one on those devices.
      const latch = compact && prior && !changed && t - previousTime < 0.067
      if (latch) fx.frame(cam, prior, quality.level)
      cam.pose = glide(cam)
      let painted = false
      function drawSoul() {
        soul(p, cam, shell)
        painted = true
      }
      // Slip through the open doors ahead of the camera. During the search
      // the soul sits among the booths, behind any nearer seat backs.
      const inside = () => interior(p, cam, cam.z >= -405 && arrival < 0 ? drawSoul : null)
      cam.inside = inside
      const point = { ...cam.pose.head }
      c.save()
      if (cam.roll) {
        c.translate(w / 2, h / 2)
        c.rotate(cam.roll)
        const zoom = 1 + Math.abs(cam.roll) * Math.max(w / h, h / w)
        c.scale(zoom, zoom)
        c.translate(-w / 2, -h / 2)
        // Keep the chrome transition centred on the light after the bank.
        const dx = (point.x - w / 2) * zoom,
          dy = (point.y - h / 2) * zoom
        const cos = Math.cos(cam.roll),
          sin = Math.sin(cam.roll)
        point.x = w / 2 + dx * cos - dy * sin
        point.y = h / 2 + dx * sin + dy * cos
      }
      space(p, cam)
      if (cam.z < 0) exterior(p, cam)
      else inside()
      attention(p, cam)
      if (!painted) drawSoul()
      c.restore()
      if (!warmed && t > 0.45 && arrival < 0 && !dirty) {
        warmed = true
        fx.prepare()
      }
      if (!latch) fx.frame(cam, point, quality.level)
      prior = point
      previousTime = t
      // Raster work can delay the callback. Use the display timestamp for
      // missed frames and a separate stopwatch for time spent drawing.
      quality.sample(deliveredAt ?? now, performance.now() - now, cam.z >= 0 && arrival < 0)
      return cam
    },
    dispose() {
      playing--
      fx.dispose()
      shell?.dispose()
    },
  }
}
