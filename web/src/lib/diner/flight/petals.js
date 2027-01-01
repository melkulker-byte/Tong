import { ease, passage, random } from './motion'

// Three bent sheets in different planes, each with a split edge. Their
// roots are in the distance and their tips pass the camera first.
// bearing, sweep, inner radius, reach, curl, width, pitch, twist, depth
const petals = [
  [2.86, 1.73, .47, .78, -.012, .31, .68, 4.62, .65],
  [2.63, 1.39, .54, .59, .045, .098, -.28, 4.11, .56],
  [3.12, 1.7, .57, 1.14, .06, .052, .41, 2.65, .41],
  [4.29, 1.91, .62, .98, -.04, .19, -.61, 4.24, .51],
  [4.64, 1.41, .69, .63, .09, .04, .63, 3.14, .36],
  [-.73, 1.96, .55, .65, .064, .39, -.24, 4.34, .76],
  [-.52, 1.63, .58, .74, .174, .106, .2, 4.2, .63],
  [-.45, 1.7, .77, .84, .05, .059, -.5, 3.12, .56],
  [.39, .75, .56, .84, .073, .045, -.2, 3.87, .44],
  [1.91, 1.16, .86, .82, .11, .18, -.66, 4.12, .87],
  [2.49, 1.94, .87, .68, -.12, .31, -.14, 4.48, .8],
  [2.98, 1.18, .62, .53, .01, .066, -.48, 3.63, .78],
]

// In addition to the continuous surface, leave a very thin dotted trace
// in its wake. Both are projected from the same rail, so no lines skate.
export function petalsAt(p, cam) {
  const { c, linear, light, spark } = p
  const { cx, cy, w, h, t, x, y, z, low } = cam
  const forward = passage(z)
  const fade = 1 - ease(forward, .49, .81)
  if (!fade) return
  const width = .51 * w, height = Math.min(.52 * h, .82 * w)
  const step = low ? 36 : 70
  const unit = Math.max(.74, Math.min(w / 1130, h / 760))
  c.save()
  c.translate(cx - x * .125, cy + (y - 174) * .21 - h * .035)
  const alpha = c.globalAlpha * fade
  for (let i = 0; i < petals.length; i++) {
    if (low && (i === 4 || i === 9)) continue
    const [bearing, sweep, inner, reach, curl, breadth, pitch, twist, depth] = petals[i]
    const heading = bearing + .095 * Math.sin(.87 * t + i * .7) + .22 * forward
    const tilt = pitch + .49 * Math.sin(1.21 * t - 1.69 + i * .32)
    const rail = [], edge = [], trace = []
    for (let j = 0; j <= step; j++) {
      const u = j / step
      const a = heading + u * sweep
      const sk = Math.sin(a), ck = Math.cos(a)
      const curve = Math.sin(u * Math.PI)
      const rad = inner + reach * u + curl * curve
      // Perspective varies along the strand. Geometry beyond the crop is
      // clamped past the edge, which avoids a singularity at the entrance.
      const focus = 1 / Math.max(.19, 1 - forward * (.48 + depth * (.58 + u * .54)))
      const turn = twist * u + tilt
      const span = curve * breadth
      const qx = (rad * ck + .035 * sk) * focus
      const qy = rad * sk * focus
      const broad = span * Math.cos(turn) * focus
      const shear = span * .43 * Math.sin(turn)
      rail.push([width * qx, height * qy])
      edge.push([width * (qx + broad * ck - shear * sk), height * (qy + broad * sk + shear * ck)])
      if (i % 2 === 0 || breadth > .2) {
        const delta = (.009 + .066 * curve) * focus
        trace.push([width * (qx - delta * ck), height * (qy - delta * sk)])
      }
    }
    const glint = .47 + .16 * Math.sin(i * .84 + t * .92)
    const a = rail[0], b = rail[step]
    const satin = linear(...a, ...b,
      '#ffe4bb00', [.08,'#ffdfc060'], [.16,'#fffbf5d6'], [glint-.12,'#b4aea553'],
      [glint-.045,'#ffe9decc'], [glint,'#fffefaff'], [glint+.034,'#ffe5e1d9'],
      [glint+.043,'#56434c99'], [glint+.09,'#49464968'], [.77,'#f3f0ede8'], [.84,'#fffbe49a'], '#ffb98c00')
    const rim = linear(...a, ...b,'#ffeadd43',[.15,'#f8c299d2'],[.38,'#fffefa'],[.64,'#fff3daac'],'#f8d7c400')
    function stroke(points, color, weight) {
      c.beginPath()
      for (const point of points) c.lineTo(...point)
      c.lineWidth = weight * unit
      c.strokeStyle = color
      c.stroke()
    }
    c.globalAlpha = alpha * (.82 + .12 * Math.sin(t + i))
    c.beginPath()
    for (const point of rail) c.lineTo(...point)
    for (let j = step; j >= 0; j--) c.lineTo(...edge[j])
    c.closePath()
    c.fillStyle = satin
    c.fill()
    stroke(edge, rim, .85)
    stroke(rail, rim, i % 2 === 0 ? 1.52 : .84)
    // Separate the reflected face into clear facets, like a strip of
    // celluloid. Leave the long outer profile unbroken.
    if (breadth > .15 && !low) {
      c.save()
      const u = .28 + .12 * Math.sin(i + .2)
      const start = Math.floor(step * u)
      const along = (n, k, shift = 0) => {
        const [x, y] = rail[n], [ex, ey] = edge[n]
        const dx = ex-x, dy = ey-y
        return [x + k*dx - dy*shift, y + k*dy + dx*shift]
      }
      const strand = (k, gap, n0, n1) => {
        const path = []
        for(let j=n0;j<=n1;j++) path.push(along(j,k,gap))
        return path
      }
      c.globalAlpha *= .6
      stroke(strand(-.17, .22, 3, step-2), rim, .83)
      stroke(strand(1.16,-.04, 0, step-6), rim, .67)
      c.globalCompositeOperation='screen'
      for(let j=0;j<7;j++) {
        const n = start + j
        const d = 3 + Math.floor(10*random(j*101+i))
        const off = .55 + .48*random(i+j*168)
        const shear = .14 * random(i*40+j*65) + .046 * Math.cos(t*.8+i)
        c.beginPath()
        c.moveTo(...along(n,off,shear))
        c.lineTo(...along(n+d,off+.16,shear))
        c.lineTo(...along(n+1,off+.085,shear))
        c.closePath()
        c.fillStyle = j % 2 === 0 ? '#fffdfa80' : '#ffd5a36b'
        c.fill()
      }
      c.restore()
    }
    if (trace.length) {
      if (!low && breadth > .19) {
        c.globalAlpha *= .62
        const spacing = w < h ? .02 : .013
        for (let j=0;j<3;j++) {
          c.save()
          const k = 1 - spacing * j * (j+.5)
          c.scale(k,k)
          c.rotate((j-1)*.021)
          stroke(trace,rim,.85)
          c.restore()
        }
        c.globalAlpha = alpha
      }
      c.setLineDash([1.25 * unit, 5.2 * unit])
      stroke(trace, rim, 1.05)
      c.setLineDash([])
      const q = .27 + .165 * Math.sin(1.3 * t + i * 1.64)
      const n = Math.floor(q * step), u = q * step - n
      const X = trace[n][0] * (1-u) + trace[n+1][0] * u
      const Y = trace[n][1] * (1-u) + trace[n+1][1] * u
      const r = unit * (1.5 + 2.8 * random(i * 313))
      c.strokeStyle = '#ffe5bc'
      c.strokeRect(X-r, Y-r, 2*r, 2*r)
      if (breadth > .22) {
        light(X,Y,26*unit,26*unit,'#fff4d196','#ffb65c35')
        spark(X,Y,12*unit)
      }
    }
  }
  c.restore()
}
