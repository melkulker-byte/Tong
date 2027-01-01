import { ease, tables, first, spacing, aisle, wall, rows } from './motion'
import { guests } from './guests'
import { plate } from './paint'
import { horizon } from './space'
import { groundLight } from './soul'
// The aisle is a stack of illustrated planes. Depth is only used for
// perspective, occlusion and the spacing of the camera stops.
const back = first + spacing * rows + 60,
  ceiling = 341

function room(p, cam) {
  const { c, quad, light, v } = p
  const { cx, cy, z, x, y, f, w } = cam
  const near = Math.max(24, (f * 65) / w, -z)
  const close = f / near,
    far = f / (back - z)
  const y0 = cy + y * far,
    yc = cy + (y - ceiling) * far
  const level = (a, b, s) => [cx + (a - x) * s, cy + (y - b) * s]
  const stripe = (xa, ya, xb, yb, fill) =>
    quad(
      ...level(xa, ya, close),
      ...level(xb, yb, close),
      ...level(xb, yb, far),
      ...level(xa, ya, far),
      fill,
    )
  stripe(-wall, ceiling, wall, ceiling, v(0, cy, '#090807', '#100e0c', '#321612'))
  stripe(-wall, 0, wall, 0, v(y0, cam.h - y0, '#c39672', '#514335', '#161613'))
  // Alternate opaque tiles and open spaces to avoid hairlines between tiles.
  const pitch = 73
  // Batch the checkerboard into one fill. Trim rows below the viewport
  // and clip the invisible columns while the camera is still outside.
  c.beginPath()
  for (let n = 0; n < back / pitch; n++) {
    const d = n * pitch - z
    if (d + pitch <= near) continue
    const a = f / Math.max(near, d),
      b = f / (d + pitch)
    const by = cy + y * b
    if (by > cam.bottom) continue
    const ay = cy + y * a
    for (let k = -5 + (n % 2); k < 6; k += 2) {
      const l = k * pitch - x
      if (cx + (l + pitch) * b < cam.left || cx + l * b > cam.right) continue
      c.moveTo(cx + l * a, ay)
      c.lineTo(cx + (l + pitch) * a, ay)
      c.lineTo(cx + (l + pitch) * b, by)
      c.lineTo(cx + l * b, by)
      c.closePath()
    }
  }
  c.fillStyle = '#0c0b0b'
  c.fill()
  // The pendant reflections stretch down the glazed tiles. The lit streaks
  // converge with the architecture as the camera rises.
  for (const side of [-1, 1]) {
    for (const [a, b, glint] of [
      [126, 162, '#bf2d164e'],
      [98, 123, '#da4a2619'],
      [93, 100, '#ff845620'],
      [68, 85, '#ffb55319'],
    ]) {
      stripe(side * a, 0, side * b, 0, glint)
    }
    for (const [px, d] of [
      [91, 210],
      [96, 513],
      [102, 830],
    ]) {
      const [sx, sy] = level(px * side, 0, f / d)
      light(sx, sy, (22 * f) / d, (156 * f) / d, '#ffdf8f28', '#ffc8870f')
      light(sx, sy, (5 * f) / d, (75 * f) / d, '#ffdd9d25', '#ffce880f')
    }
    for (const [left, right, color] of [
      [143, 176, '#fd421113'],
      [182, 233, '#ff502013'],
      [245, 360, '#ffa4651e'],
    ]) {
      stripe(left * side, 0, right * side, 0, color)
    }
    for (const [a, b, tint] of [
      [0, 87, '#100f0f'],
      [83, 92, '#a6876a'],
      [90, 96, '#392e25'],
      [96, 98, '#ff6f36'],
      [98, 110, '#aa684022'],
      [110, 304, '#f9d39207'],
      [304, ceiling, '#241811'],
    ]) {
      stripe(side * wall, a, side * wall, b, tint)
    }
    c.save()
    c.beginPath()
    c.moveTo(...level(side * wall, 101, close))
    c.lineTo(...level(side * wall, 304, close))
    c.lineTo(...level(side * wall, 304, far))
    c.lineTo(...level(side * wall, 101, far))
    c.closePath()
    c.clip()
    horizon(p, cam, side)
    c.restore()
    stripe(side * wall, 115, side * wall, 162, '#b43d1918')
    stripe(side * wall, 167, side * wall, 172, '#e46b4621')
    stripe(side * wall, 198, side * wall, 218, '#efb0840f')
    stripe(side * wall, 291, side * wall, 302, '#f1a85618')
    stripe(side * wall, 306, side * wall, 311, '#fff1c4')
    stripe(side * wall, 311, side * wall, 317, '#ff4d18')
    stripe(side * wall, 334, side * wall, 337, '#bc7739')
    for (const [l, r, tint] of [
      [105, 142, '#2f1f18'],
      [112, 124, '#fa30172d'],
      [114, 121, '#ac2918'],
      [115, 118, '#ff8954'],
      [129, 131, '#ffcf8f'],
      [280, 293, '#76432a'],
    ]) {
      stripe(side * l, ceiling, side * r, ceiling, tint)
    }
  }
  // Thin specular lines on the glass and ceiling.
  for (const side of [-1, 1]) {
    stripe(203 * side, ceiling, 204 * side, ceiling, '#f9bd774d')
    stripe(86 * side, ceiling, 93 * side, ceiling, '#ff87401a')
    stripe(85 * side, ceiling, 86 * side, ceiling, '#ffb46674')
    stripe(112 * side, ceiling, 152 * side, ceiling, '#ff3b1e1f')
    stripe(409 * side, 305, 413 * side, 305, '#ffb6534d')
  }
  // End wall, service counter and illuminated script.
  c.save()
  c.translate(cx - x * far, y0)
  c.scale(far, far)
  counter(p)
  c.restore()
  light(cx, yc, wall * far * 1.4, ceiling * far, '#ffaa5325', '#fb812210')
}

const counter = plate(
  (p) => {
    const { rect, h, v, light, sign, ellipse } = p
    rect(-wall, -ceiling, 2 * wall, ceiling, v(-ceiling, ceiling, '#160f0d', '#4c2116', '#1c1110'))
    light(0, -208, 326, 220, '#e8551a83', '#f4592221')
    sign(0, -221, 1.54)
    rect(-wall, -117, wall * 2, 117, v(-117, 117, '#3b221a', '#181513', '#503f30'))
    for (const a of [-117, -102, -84, -62, -40])
      rect(
        -wall,
        a,
        2 * wall,
        6,
        h(-wall, 2 * wall, '#987964', '#ffe6b5', '#856651', '#eecc9e', '#75553d'),
      )
    rect(-wall, -114, wall * 2, 5, '#ff6a26')
    for (let i = 0; i < 6; i++) {
      const px = (i - 2.5) * 111
      rect(px - 5, -66, 10, 63, p.chrome(px - 5, 10))
      ellipse(px, -5, 31, 5, '#68554a')
      rect(px - 36, -80, 72, 21, '#bd3116', 10)
      rect(px - 36, -63, 72, 6, '#af8257', 3)
    }
  },
  -wall - 1,
  -430,
  2 * wall + 2,
  445,
  1.25,
)

function windowPost(p) {
  const { rect, chrome } = p
  rect(414, -307, 15, 221, chrome(414, 15))
  rect(409, -310, 23, 8, '#4a3126', 3)
  rect(409, -101, 23, 8, '#765a46', 3)
}

function vinyl(p) {
  const { rect, ellipse, v, h, path, chrome } = p
  ellipse(259, -4, 155, 13, '#0605049c')
  rect(125, -59, 277, 56, '#140f0d', 7)
  rect(121, -61, 282, 46, v(-61, 46, '#584942', '#241f1c', '#130f0d', '#695247'), 10)
  rect(116, -77, 299, 51, h(116, 299, '#796757', '#cbb6a7', '#64574d', '#342c28'), 14)
  rect(114, -156, 296, 121, h(114, 296, '#ffdca5', '#b97657', '#764123', '#dcaa79'), 22)
  rect(119, -154, 287, 108, '#6f100b', 19)
  for (let i = 0; i < 6; i++) {
    const x = 121 + 47 * i
    rect(x, -151, 45.7, 95, v(-151, 95, '#ef7554', [0.14, '#bf2416'], '#94130d', '#490905'), 11)
    rect(x, -151, 45.7, 95, h(x, 46, '#3005088e', '#ffb27d1f', '#ff644c08', '#2c0004a2'), 11)
    rect(x + 6, -150, 29, 3, h(x, 40, '#ffefa100', '#ffdb9a64', '#ffefa100'), 1.5)
  }
  rect(116, -67, 294, 27, v(-67, 27, '#e34b2a', '#920f07', '#540907'), 13)
  rect(123, -65, 277, 1.8, '#ff9979')
  rect(111, -161, 33, 135, h(111, 33, '#591008', '#ce311a', '#99170f', '#480d09'), 16)
  rect(114, -158, 25, 125, h(114, 25, '#ffcf8000', '#ff471820', '#3002044c'), 12)
  path('M115 -45V-144C115 -161 135 -164 140 -149', null, '#ffce97', 2)
  rect(111, -47, 32, 14, chrome(111, 32), 4)
  rect(112, -46, 30, 1.4, '#fff9c0a3')
}

const bench = plate(vinyl, 100, -164, 320, 176)
const post = plate(windowPost, 408, -311, 25, 228)
const lamp = plate((p) => pendant(p, 0), 52, -345, 388, 400, 1.25)

function highlight(p, depth, side, cam) {
  // Only the chrome and piping closest to the soul catch the moving light.
  const pose = cam.pose
  const strength =
    (1 - ease(Math.abs(depth - pose.depth), 0, 195)) *
    (1 - ease(Math.abs(side * 111 - pose.worldX), 22, 215)) *
    (1 - ease(cam.arrival, 0, 1.1))
  if (strength > 0.008) {
    const { c, light } = p
    const y = Math.min(-47, Math.max(-151, -pose.worldY / 0.824))
    c.save()
    c.globalCompositeOperation = 'lighter'
    c.globalAlpha = strength
    light(115, y, 27, 84, '#ffb35371', '#ff852633')
    light(115, y, 3, 49, '#fffddbdc', '#ffea875e')
    light(119, -41, 18, 5, '#fff4bb81', '#ffc46e34')
    c.restore()
  }
}

const pedestal = plate(
  ({ ellipse, rect, chrome, h }) => {
    ellipse(254, -2, 78, 10, '#18131396')
    ellipse(254, -8, 65, 7, '#716761')
    rect(242, -87, 24, 82, chrome(242, 24))
    rect(239, -21, 30, 16, chrome(239, 30), 4)
    ellipse(254, -6, 62, 4, h(192, 124, '#756659', '#ded0bd', '#49403c', '#c6b19a'))
  },
  174,
  -89,
  160,
  99,
)

function table(p, lit, side, index, t, scale, cam) {
  const { arrival } = cam
  const booth = tables[index * 2 + (side + 1) / 2]
  const { rect, h, v, path, line, ellipse, light, chrome } = p
  pedestal(p)
  if (booth.occupied) guests(p, booth.id, t, scale, cam.low)
  rect(121, -93, 278, 20, v(-93, 20, '#edb888', '#f6debd', '#493c34', '#998578', '#49382f'), 7)
  rect(120, -95, 280, 11, '#ffdeb4', 5)
  rect(125, -95, 270, 2, '#fff4da')
  rect(124, -83, 272, 1, '#fff5d176')
  if (lit) {
    p.c.save()
    p.c.globalAlpha *= lit
    light(238, -93, 160, 29, '#fffbb6', '#ff9f2a42')
    p.c.globalAlpha *= ease(arrival, 2.08, 2.59)
    p.c.globalCompositeOperation = 'lighter'
    light(283, -93, 48, 8, '#ffffd3c4', '#ffad4c59')
    light(283, -85, 12, 5, '#fff9c9b3', '#ffbf494a')
    p.c.restore()
  }
  if (booth.occupied) {
    ellipse(250, -95, 24, 2.5, '#48211e8c')
    if (booth.id % 3 === 2) {
      // A fluted soda glass for the pairs without a coffee cup.
      path('M241 -126H261L257 -98H245Z', '#a6c2b3')
      path('M243 -120H259L255 -99H246Z', '#d96522')
      line(253, -103, 246, -132, '#fff5e1', 2.7)
      line(246, -132, 242, -134, '#fff5e1', 2.7)
      ellipse(253, -121, 8, 2, '#ffca76')
      rect(244, -98, 15, 3, '#fff0c6', 1)
    } else {
      rect(242, -113, 15, 18, '#ffeabf', 2)
      path('M241 -114L243 -123L255 -114Z', '#fff2d3')
      rect(241, -100, 18, 6, '#c04b31', 2)
    }
    return
  }
  // Vary the place settings down the aisle.
  if ((index + (side === 1 ? 1 : 0)) % 3 === 0) {
    ellipse(176, -96, 30, 3, '#604336')
    ellipse(176, -98, 31, 4, '#ffedc0')
    p.c.beginPath()
    p.c.arc(192, -111, 8, 0, Math.PI * 2)
    p.c.lineWidth = 4
    p.c.strokeStyle = '#ffe7bb'
    p.c.stroke()
    rect(158, -125, 32, 27, h(158, 32, '#e59961', '#fff9d9', '#d8a16a'), 8)
    ellipse(174, -123, 16, 3, '#ffefc3')
    ellipse(174, -123, 13, 2, '#441e13')
    rect(158, -117, 32, 2, '#ca442f')
  } else {
    const shake = 169
    line(shake + 2, -124, shake + 8, -148, '#d13820', 3)
    line(shake + 8, -148, shake + 16, -153, '#d13820', 3)
    path('M169 -132H197L190 -95H176Z', h(169, 28, '#ffb485', '#ffefd3', '#f1ab84'))
    rect(168, -134, 30, 6, '#fff1d7', 3)
    ellipse(182, -133, 11, 6, '#fff3ce')
    ellipse(181, -140, 4.5, 4.5, '#d62f17')
    line(176, -127, 170, -102, '#fff6de86', 1.5)
  }
  for (let i = 0; i < 2; i++) {
    const x = 320 + 21 * i
    rect(
      x,
      -123,
      16,
      29,
      i ? h(x, 16, '#cc752d', '#ffd974', '#c57018') : h(x, 16, '#95220d', '#e14724', '#902009'),
      4,
    )
    rect(x + 6, -132, 4, 12, i ? '#ffd47e' : '#fe7736', 2)
  }
  rect(314, -102, 49, 9, chrome(314, 49), 3)
  if (lit > 0) {
    const { c } = p
    c.save()
    c.translate(232, -98)
    c.scale(side, 1)
    c.globalAlpha *= lit
    c.translate(0, 7 * (1 - lit))
    light(0, -16, 72, 56, '#ff9a32ab', '#ff9b2622')
    ellipse(0, 2, 48, 2, '#82422698')
    rect(-31, -43, 62, 45, '#321e15', 7)
    rect(-30, -42, 60, 44, v(-42, 42, '#fffbea', '#fbd296', '#47312c', '#ffeabd'), 6)
    rect(-28, -40, 56, 41, '#630e0c', 5)
    rect(-27, -39, 54, 38, v(-39, 38, '#ff7752', [0.16, '#e8471f'], '#bc160c', '#7a0807'), 5)
    rect(-24, -38, 47, 1.1, '#ffba75', 0.55)
    for (const x of [-24, 24]) ellipse(x, -21, 1.04, 1.04, '#ffe3ab')
    const shift = 120 * ease(arrival, 2.12, 2.59)
    c.save()
    c.beginPath()
    c.roundRect(-27, -39, 54, 37, 5)
    c.clip()
    c.translate(-68 + shift, 0)
    path('M-5 2L10 -41H26L10 2Z', '#ffdeb744')
    c.restore()
    c.font = '600 26px "Host Grotesk Variable", sans-serif'
    c.textAlign = 'center'
    c.fillStyle = '#fffce6'
    c.fillText('09', 0, -11)
    rect(-33, -3, 66, 6, chrome(-33, 66), 3)
    const sparkle = Math.sin(Math.PI * ease(arrival, 2.12, 2.6))
    if (sparkle > 0.01) p.spark(-25 + shift * 0.37, -42, sparkle * 9)
    c.restore()
  }
}

function pendant(p, lit) {
  const { rect, line, bulb, light, chrome } = p
  line(246, -ceiling, 246, -264, '#1b110e', 3)
  rect(236, -274, 20, 15, chrome(236, 20), 3)
  bulb(246, -232, 30, lit * 0.48)
  light(246, -191, 56, 75, '#ffb15a3c', '#ff903710')
  light(246, -121, 192, 172, '#ffbb632a', '#ff98260f')
}

// Bake stationary art once while the home screen is idle. Each function
// also initializes on demand for a direct entry into matchmaking.
export function prepareSet() {
  for (const draw of [counter, post, bench, lamp, pedestal]) draw()
}

export function interior(p, cam, drawSoul) {
  const { z, x, y, f, cx, cy, w, h, t, seat: stop, arrival } = cam
  const { c, light } = p
  room(p, cam)
  groundLight(p, cam)
  for (let i = rows; i >= 0; i--) {
    const depth = first + spacing * i
    for (const isTable of [true, false]) {
      if (isTable && i === rows) continue
      const plane = depth + (isTable ? spacing / 2 : 0)
      if (drawSoul && plane < cam.pose.depth) {
        drawSoul()
        drawSoul = null
      }
      const d = plane - z
      if (d <= 3) continue
      const s = f / d
      const sx = cx - x * s,
        sy = cy + y * s
      for (const side of [-1, 1]) {
        const visible = sx + side * s * (aisle - 8)
        if (side > 0 ? visible > cam.right : visible < cam.left) continue
        if (side > 0 ? sx + s * 432 < cam.left : sx - s * 432 > cam.right) continue
        c.save()
        c.translate(sx, sy)
        c.scale(side * s, s)
        if (!isTable) {
          if (s > 1.2) windowPost(p)
          else post(p)
          c.scale(1, 0.824)
          if (s > 1.2) vinyl(p)
          else bench(p)
          highlight(p, depth, side, cam)
        } else {
          const lit = stop && stop.row === i && stop.side === side ? ease(arrival, 0, 0.42) : 0
          table(p, lit ? ease(arrival, 1.93, 2.22) : 0, side, i, t, s, cam)
          if (sy - 116 * s >= 0) {
            if (lit || s > 0.95) pendant(p, lit)
            else lamp(p)
          }
          // Highlights on the polished floor.
          if (sy < h) light(247, 19, 41, 106, '#ffbb6b4f', '#ff783516')
        }
        c.restore()
      }
    }
  }
  light(cx, cy, w * 0.38, h * 0.52, '#f38b4020', '#ed742011')
}
