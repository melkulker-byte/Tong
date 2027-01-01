import { ease } from './motion'
import { guests } from './guests'
import { plate } from './paint'

// These soft pools of light share a plane. Composite them once so the
// doorway doesn't need dozens of overlapping gradients per frame.
function spill({ light, rect, v }) {
  light(0, -198, 866, 514, '#f6983596', '#e8651638')
  light(0, 7, 930, 127, '#ffb35d7c', '#ff591732')
  light(0, 120, 826, 233, '#db7d334c', '#fb883219')
  rect(-589, 6, 1178, 238, v(6, 238, '#33211b87', '#fda35a0d', '#e3703200'))
  for (const i of [-1, 1]) {
    for (const d of [194, 347, 500]) {
      light(i * d, 139, 95, 197, '#ffa43d59', '#ff782221')
      light(i * d, 158, 39, 80, '#fff3c168', '#ffca6d32')
      light(i * (d + 70), 72, 22, 67, '#fae8db2c', '#ffca6d15')
    }
    light(i * 576, 108, 85, 201, '#ffb24329', '#ff6b2120')
    light(i * 257, 235, 445, 33, '#ff422848', '#ff792220')
  }
}
const reflectedLight = plate(spill, -930, -712, 1860, 1072, 0.5)

function reflection(p, t) {
  const { c, ellipse, line, h } = p
  reflectedLight(p)
  c.save()
  for (let i = 0; i < 4; i++) {
    const n = (t * 0.22 + i * 0.25) % 1
    const k = 660 + n * 440
    const y = 16 + n * 132
    c.globalAlpha = (1 - n) * ease(n, 0, 0.18)
    c.lineWidth = 1.65
    c.strokeStyle = h(-k, 2 * k, '#ffe3ad00', '#ffdb9b9d', '#ca873d47', '#f4ba65ab', '#fff7df00')
    c.beginPath()
    c.ellipse(0, 0, k, y, 0, 0, Math.PI * 2)
    c.stroke()
  }
  c.globalAlpha = 1
  line(
    -595,
    4,
    595,
    4,
    h(-595, 1190, '#ff7d2e00', '#faa8678c', '#fee9af', '#fa844977', '#ff7d2e00'),
    2,
  )
  ellipse(0, -4, 589, 9, '#1d0b07')
  c.restore()
}

function wing(p, side, t, scale, low) {
  const { rect, ellipse, light, h, v, path, line, c } = p
  c.save()
  c.beginPath()
  c.rect(118, -320, 476, 238)
  c.clip()
  // Amber glass and banquettes behind a curved window.
  rect(118, -319, 475, 257, v(-319, 257, '#a85534', '#f7ae60', '#ffdb97', '#dd8548'))
  rect(118, -319, 475, 257, h(118, 475, '#91331e48', '#ffb45500', '#ffb45500', '#942c1942'))
  rect(121, -164, 470, 22, '#ffdf97')
  for (let i = 0; i < 42; i++) rect(121 + i * 11, -164 + (i % 2) * 11, 11, 11, '#5c2413')
  for (const x of [194, 347, 500]) {
    line(x, -310, x, -249, '#723c1e', 2)
    rect(x - 5, -261, 10, 11, '#4f2813', 1)
    // Pendant lights repeat the half moons on the home façade.
    light(x, -229, 103, 102, '#fff5bde0', '#ffdf7d65')
    ellipse(x, -227, 12, 11, '#fff9db')
    c.beginPath()
    c.ellipse(x, -232, 33, 23, 0, Math.PI, 2 * Math.PI)
    c.fillStyle = '#db4b2a'
    c.fill()
    rect(x - 33, -233, 66, 4.5, '#fff6c2', 2)
    if (x !== 347 || side < 0) {
      c.save()
      c.translate(x - 131, -60)
      c.scale(0.526, 0.526)
      guests(
        p,
        x === 194 ? (side < 0 ? 0 : 1) : x === 347 ? 2 : side < 0 ? 4 : 6,
        t,
        scale * 0.526,
        low,
      )
      c.restore()
    }
    rect(x - 49, -110, 98, 7, '#ffdfa5', 3)
    rect(x - 4, -103, 8, 38, '#67301e')
    rect(x + 9, -132, 11, 21, '#a73616', 4)
    rect(x + 12, -138, 5, 11, '#b53616')
    path('M' + (x - 12) + ' -111l-3 -19h13l-2 19Z', '#ffebaf')
  }
  for (const x of [124, 259, 410, 561]) {
    rect(x - 23, -139, 60, 75, v(-139, 75, '#ff9865', '#be3018', '#680d08'), 13)
    for (let i = 0; i < 4; i++) line(x - 6 + i * 11, -135, x - 6 + i * 11, -82, '#6f140c65', 1.7)
    rect(x - 23, -139, 15, 78, h(x - 23, 15, '#90250b', '#cb3a19', '#8e1509'), 8)
  }
  rect(
    118,
    -317,
    475,
    255,
    h(118, 475, '#59241533', '#ffc88336', '#fff4ae11', '#fff58f21', '#61281778'),
  )
  for (const x of [121, 271, 425, 591]) {
    rect(x - 5, -311, 12, 232, '#86412d')
    rect(x - 5, -311, 5, 232, '#ffdaa4')
  }
  path('M278 -298H336L287 -93H276Z M420 -289V-92H375Z M522 -290L464 -93H508L557 -290Z', '#fff5bd15')
  c.restore()
  // Two colors of enamel wrap around one rolled corner.
  rect(118, -89, 482, 80, h(118, 482, '#d5976c', '#ffddab', '#ffdaa4', '#d3996b', '#8e5543'), 9)
  rect(118, -91, 482, 10, '#7e3826', 4)
  rect(118, -92, 481, 4, '#ffe8bc', 2)
  rect(118, -58, 482, 15, '#c43825')
  rect(118, -36, 482, 4, '#bf3321')
  rect(118, -14, 478, 6, '#582c21', 3)
}
function door(p, opening, sourceX, sourceY, strength) {
  const { c, rect, h, v, chrome, light, line } = p
  rect(116, -310, 19, 308, '#853d28')
  rect(118, -310, 7, 308, '#f8cc94')
  if (opening * 122 >= 119) return
  c.save()
  c.beginPath()
  c.rect(0, -308, 118, 308)
  c.clip()
  c.translate(opening * 122, 0)
  rect(0, -304, 119, 304, h(0, 119, '#e9a144b8', '#fcbe5772', '#ffd2909a', '#db863dc3'))
  rect(0, -304, 119, 304, v(-304, 304, '#2b160da3', '#f4890d11', '#df73365f'))
  for (const x of [1, 108]) rect(x, -309, 10, 309, '#ffdaa1')
  for (const y of [-301, -111, -17]) {
    rect(0, y, 119, 13, v(y, 13, '#ffe8b7', '#edb677', '#bb6736'))
  }
  rect(6, -100, 104, 84, '#efbf86')
  rect(7, -172, 103, 56, '#c144273d')
  line(1, -294, 1, -17, '#271a0d', 3)
  light(28, -145, 53, 59, '#fdb85c55', '#efa12822')
  rect(14, -169, 19, 65, '#47291d', 9)
  rect(16, -167, 15, 61, chrome(16, 15), 8)
  rect(21, -161, 5, 49, '#503d32', 3)
  // The passing core leaves a small, moving reflection on the glass
  // and a sharper return on the inside metal edge of each door.
  if (strength > 0) {
    c.globalCompositeOperation = 'lighter'
    const dx = sourceX - opening * 122
    c.globalAlpha = strength
    light(dx, sourceY, 66, 58, '#ffdc8676', '#ffb75725')
    c.globalAlpha *= Math.exp(-Math.abs(dx - 5) / 49)
    light(5.6, sourceY, 2.6, 44, '#fffbdca4', '#ffed8b42')
    light(23, sourceY, 9, 16, '#fffed989', '#fff0aa28')
  }
  c.restore()
}

export function exterior(p, cam) {
  const { f, x, y, z, cx, cy, t, w, h } = cam
  const { c, rect, light, line, sign, v, spark } = p
  if (-z <= 2 || -z < Math.min((f * 154) / w, (f * 139) / h)) {
    cam.inside()
    return
  }
  const s = f / -z,
    ox = cx - x * s,
    oy = cy + y * s
  c.save()
  c.translate(ox, oy)
  c.scale(s, s)
  const opening = ease(z, -605, -217)
  if (
    opening === 1 &&
    ox - 118 * s <= 0 &&
    ox + 118 * s >= w &&
    oy - 298 * s < 0 &&
    oy - 12 * s > h
  ) {
    c.restore()
    cam.inside()
    return
  }
  // Keep the sky visible through the far windows. The light on the
  // facade used to flood the open doorway and vanish in one frame when
  // the exterior left the frustum. Only the sliding glass should tint it.
  c.save()
  c.beginPath()
  c.rect(-1100, -712, 2200, 1100)
  c.rect(-118, -310, 236, 310)
  c.clip('evenodd')
  reflection(p, t)
  c.restore()
  for (const side of [-1, 1]) {
    if (side < 0 ? ox - 118 * s < 0 : ox + 118 * s > w) continue
    c.save()
    c.scale(side, 1)
    wing(p, side, t, s, cam.low)
    c.restore()
  }
  c.restore()

  // The doorway is a real opening onto the next plane in the same camera.
  if (z > -1100) {
    c.save()
    c.beginPath()
    c.rect(ox - 118 * s, oy - 310 * s, 236 * s, 310 * s)
    c.clip()
    cam.left = Math.max(0, ox - 118 * s)
    cam.right = Math.min(w, ox + 118 * s)
    cam.bottom = Math.min(h, oy)
    cam.inside()
    c.globalAlpha = 1 - ease(z, -1100, -715)
    rect(
      ox - 118 * s,
      oy - 310 * s,
      236 * s,
      310 * s,
      v(oy - 314 * s, 315 * s, '#311a0f', '#eaa652', '#41170e'),
    )
    c.restore()
  }

  c.save()
  c.translate(ox, oy)
  c.scale(s, s)
  if (z <= -1100) rect(-121, -314, 242, 315, v(-314, 315, '#311a0f', '#eaa652', '#41170e'))
  for (const side of [-1, 1]) {
    c.save()
    c.scale(side, 1)
    const { head } = cam.pose
    door(
      p,
      opening,
      (side * (head.x - ox)) / s,
      (head.y - oy) / s,
      ease(z, -1030, -595) * (1 - ease(z, -480, -263)),
    )
    c.restore()
  }
  rect(-139, -11, 278, 11, v(-11, 11, '#fdd9ab', '#6b5246', '#2c2721'))
  rect(-146, 0, 292, 7, v(0, 7, '#f7d5ad', '#3b2e2a'))
  if (oy - 298 * s >= 0) {
    rect(-625, -345, 1250, 46, v(-345, 46, '#210e08', '#5e2e18', '#371809'), 20)
    rect(-644, -354, 1288, 42, v(-354, 42, '#fc9858', '#ba3922', '#8f301d'), 21)
    const cap =
      'M-658 -332C-695 -399 -550 -406 -388 -406H388C550 -406 695 -399 658 -332Q651 -324 632 -324H-632Q-651 -324 -658 -332Z'
    p.path(cap, v(-406, 82, '#ff7749', '#eb4b2d', '#d33c25', '#ba2816'))
    p.path(
      'M-659 -356C-628 -400 -511 -403 -341 -403H341C511 -403 628 -400 659 -356',
      null,
      '#ffe1a386',
      2.1,
    )
    rect(-661, -338, 1322, 9, '#ff5627', 4.5)
    rect(-660, -337, 1320, 6.7, '#fff4bd', 2)
    light(0, -331, 948, 39, '#ff9b505f', '#ff743827')
    light(0, -405, 771, 266, '#ff752252', '#f8310f15')
    for (const a of [-95, 95]) line(a, -402, a, -460, '#b77144', 5)
    sign(0, -518, 1.8)
    if (s < 1.3) {
      spark(147, -603, 11 + Math.sin(t * 3) * 5)
      spark(-427, -331, 9)
    }
  }
  c.restore()
}
