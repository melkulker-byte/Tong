import { mix, tables } from './motion'
import { pose } from './story'
import { paint } from './paint'

// Side-profile paper puppets. Coordinates for one seated guest are relative
// to the tabletop. The second guest uses the same skeleton, facing inward.
const skins = [
  ['#ffca87', '#bf673c', '#ffd99a'],
  ['#c87b49', '#77371f', '#f4af68'],
  ['#93502c', '#50211b', '#d38248'],
  ['#ef9966', '#a0442f', '#ffc480'],
  ['#773821', '#431d18', '#b76840'],
  ['#ecb078', '#985331', '#ffdc8b'],
]
const shirts = [
  ['#184d44', '#0b2c29', '#70b091'],
  ['#e89c38', '#91401a', '#ffde82'],
  ['#c84c29', '#752418', '#ff8d6d'],
  ['#e5ce9d', '#886043', '#fff3ce'],
  ['#302c2b', '#151316', '#7d6759'],
  ['#678a83', '#2f4744', '#afcdb6'],
]
const hair = [
  '#301814',
  '#220f0f',
  '#ae4020',
  '#3d2419',
  '#1a1617',
  '#e6923e',
  '#261614',
  '#683326',
  '#b5a892',
]
// Haircut, complexion, shirt, hair colour, glasses. Each occupied table
// gets a distinct pair, in order from the front of the room to the back.
const pairs = [
  [
    [1, 0, 0, 2, 0],
    [2, 2, 1, 1, 0],
  ],
  [
    [4, 3, 4, 4, 1],
    [0, 1, 3, 0, 0],
  ],
  [
    [5, 0, 2, 5, 1],
    [3, 4, 0, 4, 0],
  ],
  [
    [1, 2, 5, 4, 0],
    [4, 1, 3, 7, 1],
  ],
  [
    [2, 3, 1, 6, 0],
    [5, 5, 3, 3, 0],
  ],
  [
    [2, 3, 5, 2, 1],
    [0, 3, 4, 1, 0],
  ],
  [
    [5, 4, 3, 1, 0],
    [1, 5, 2, 0, 0],
  ],
  [
    [0, 1, 0, 8, 1],
    [4, 2, 1, 8, 0],
  ],
  [
    [3, 2, 0, 0, 0],
    [3, 1, 1, 3, 1],
  ],
  [
    [0, 5, 4, 7, 0],
    [2, 0, 2, 4, 1],
  ],
  [
    [3, 0, 2, 7, 0],
    [4, 4, 5, 6, 1],
  ],
]
const cast = new Map(
  tables.filter((table) => table.occupied).map((table, i) => [table.id, pairs[i]]),
)
const vector = (d) => new Path2D(d)
const profile = vector(
  'M-19 9Q-27 -20 -4 -24Q17 -26 20 -10L21 -4L26 4L21 5L20 14Q19 23 8 20L-7 17Z',
)
const ears = vector('M-10 6Q-21 -1 -15 -5C-9 -9 -4 4 -10 6')
const rim = vector('M4 -23Q20 -21 20 -8L21 -4L26 4L20 3Q20 -18 4 -23')
const haircuts = [
  'M-20 14C-28 -3 -30 -31 1 -29Q22 -29 25 -36Q31 -15 1 -13L-6 3L-11 -4L-13 11Z',
  'M-31 25C-30 0 -33 -29 -1 -31Q24 -31 22 -10L14 -7L11 -15L10 -7L-4 -4L-8 24Q-20 29 -31 25',
  'M-19 16C-36 -4 -38 -22 -9 -29Q14 -38 23 -16Q5 -19 -7 -5L-10 7Z',
  'M-18 10C-27 -6 -23 -36 0 -30Q15 -30 21 -14Q5 -21 -9 -4L-14 10Z',
  'M-17 12Q-27 -6 -21 -19Q-14 -30 5 -27L19 -24L22 -15L-4 -15L-6 -2L-11 -2L-12 12Z',
  'M-27 21C-23 8 -42 -27 -5 -30Q14 -32 21 -17Q11 -13 0 -18Q-6 -16 -7 -4C-15 6 0 22 -6 30Q-27 32 -33 25Z',
].map(vector)
const lashes = vector('M8 0Q11 -4 15 0')
const torso = vector('M-34 9Q-41 -33 -21 -40L-6 -46Q11 -44 23 -21L32 13Z')
const collar = vector('M-21 -39L-14 -47L9 -42L16 -32Q-2 -30 -21 -39')
const sleeve = vector('M-31 -27Q-26 -38 -14 -35Q-8 -33 -4 -22L7 -6L-10 4L-23 2Z')

function face(p, guest, act, detail) {
  const { c, path, ellipse, line } = p
  const [cut, tone, , dye, glasses] = guest
  const [skin, shadow, lit] = skins[tone]
  const ink = hair[dye]
  c.save()
  c.translate(act.x, act.y)
  c.rotate(act.tilt)
  if (cut === 3) ellipse(-21, -23, 15, 14, ink)
  path(profile, skin)
  if (detail) path('M-15 -9Q-12 7 8 20L-10 18Z', shadow)
  path(haircuts[cut], ink)
  if (cut === 2) {
    for (let i = 0; i < 7; i++) {
      const a = i * 0.446
      ellipse(-3 - 23 * Math.cos(a), -4 - 21 * Math.sin(a), 10 + (i % 2), 10, ink)
    }
  }
  if (detail) {
    path(rim, lit)
    path('M-15 -24Q-3 -31 16 -23Q2 -29 -15 -24', '#fff1b479')
    if (cut === 3) path('M-32 -32Q-21 -44 -11 -32Q-21 -40 -32 -32', '#fdab5b85')
    if (cut === 4) path('M-8 3Q5 18 20 12Q22 26 5 23Q-8 20 -8 3', ink)
    if (cut === 0 || cut === 4) line(-20, -17, -7, -20, '#ffe3ae42', 1.7)
    if (cut === 1 || cut === 5) path('M-20 15Q-25 -14 -10 -23Q-20 -11 -20 15', '#fff2ca2c')
    path(ears, skin)
    ellipse(-12, 0, 2.4, 2.8, shadow)
    if ([1, 2, 3, 5].includes(cut)) {
      c.save()
      c.translate(-11, 3)
      c.rotate(-act.tilt + 0.065 * Math.sin(act.theta * 2.17 - 1.1))
      ellipse(0, 3, 2, 4, '#f6bc48')
      ellipse(0, 5, 1.8, 1.8, '#fff2bd')
      c.restore()
    }
    line(5, -8 - act.talk * 1.9, 13, -9 - act.talk * 0.6, '#421f18', 2)
    ellipse(7, 6, 5, 2.9, '#bc352034')
    if (glasses) {
      line(-10, -3, 6, -2, '#171616', 1.8)
      ellipse(12, -1, 10, 9, '#241c19')
      ellipse(12, -1, 8.1, 7.3, skin)
      line(7, -5, 11, -7, '#fff9e6', 1.55)
    }
    if (act.laugh > 0.4 || act.blink) path(lashes, null, '#2f1611', 1.8)
    else ellipse(13 - act.glance * 1.2, -1 + act.glance * 2, 1.87, 3 - 0.82 * act.glance, '#1d1414')
    if (glasses) path('M6 3L14 -8L18 -7L11 4Z', '#fff7de37')
    if (act.mouth > 0.16) {
      ellipse(17, 10, 4.27, 1.35 + act.mouth * 3.74, '#501613')
      if (act.laugh > 0.2) ellipse(17, 8, 3.1, 1.2, '#fff8df')
    } else path('M12 9Q17 12 20 9', null, '#6f1d12', 1.58)
  } else {
    ellipse(13, -1, 2.54, 3.3, '#251715')
    if (glasses) {
      ellipse(12, -1, 10, 9, '#291e1b')
      ellipse(12, -1, 7.3, 6.9, skin)
      ellipse(13, -1, 2.4, 3, '#241714')
    }
    ellipse(17, 10, 4, 1.2 + act.mouth * 3, '#672017')
  }
  c.restore()
}

function arm(p, act, guest, detail, drink) {
  const { c, line, ellipse, rect } = p
  const [, tone, outfit] = guest
  const [base, dark, rim] = shirts[outfit]
  const [skin, shadow, lit] = skins[tone]
  const s = act.sip,
    g = act.gesture,
    beat = Math.cos(act.theta * 3)
  // Two independently hinged sleeve and forearm pieces, with the cup
  // attached to the wrist only during the lift.
  const shoulder = -21 + act.lean
  const elbow = 8 + act.lean * 0.5 + 6 * g
  // Pin the inside edge of the cup to the mouth at the top of a sip.
  // Moving the head now carries the drink and the wrist along with it.
  const tilt = -0.42 * s
  const cos = Math.cos(act.tilt),
    sin = Math.sin(act.tilt)
  const rimX = act.x + 17 * cos - 10 * sin
  const rimY = act.y + 17 * sin + 10 * cos
  const cupX = mix(48, rimX + 9 * Math.cos(tilt) - 19 * Math.sin(tilt), s)
  const cupY = mix(-1, rimY + 9 * Math.sin(tilt) + 19 * Math.cos(tilt), s)
  const palm = mix(45 + 9 * beat * g, cupX - 8, s)
  const hand = mix(-7 - g * (24 + 6 * Math.sin(act.theta)), cupY - 7, s)
  const a = Math.atan2(hand + 6, palm - elbow)
  c.save()
  c.lineCap = 'round'
  line(shoulder, -28, elbow, -6, dark, 24)
  line(shoulder, -28, elbow, -8, base, 20)
  line(elbow, -7, palm, hand, shadow, 13)
  line(elbow, -8, palm, hand - 1, skin, 10)
  line(elbow, -8, mix(elbow, palm, 0.52), mix(-8, hand, 0.52), dark, 17)
  if (detail) {
    if (outfit === 0 || outfit === 1 || outfit === 2) {
      const cuff = (u) => [mix(shoulder, elbow, u), mix(-28, -8, u)]
      for (const u of [0.48, 0.58]) {
        const [x, y] = cuff(u)
        line(x - 3.4, y + 5.2, x + 4.3, y - 6.1, rim, 1.55)
      }
    }
    line(shoulder - 3, -31, shoulder + 4, -29, rim, 2)
    line(elbow - 1, -12, mix(elbow, palm, 0.44), mix(-8, hand, 0.44) - 3, rim, 3)
    ellipse(elbow, -9, 4, 4, dark)
    ellipse(elbow, -9, 1.4, 1.4, rim)
  }
  if (drink) {
    c.save()
    c.translate(cupX, cupY)
    c.rotate(tilt)
    ellipse(-11, -10, 6, 6, '#ffe6ba')
    ellipse(-11, -10, 4, 3.5, shadow)
    rect(-10, -20, 21, 20, '#fff1d0', 4)
    rect(-10, -15, 21, 3, '#d84829')
    ellipse(0, -19, 10, 2.5, '#ffeebd')
    ellipse(0, -19, 8, 1.55, '#4c1b13')
    c.restore()
  }
  c.translate(palm, hand)
  c.rotate(a + g * 0.42)
  ellipse(0, 0, 7.7, 5.8, skin)
  if (detail) {
    if (!s) {
      line(-1, 1, 8 + 4 * g, 1 - 3 * g, skin, 5)
      line(0, 2, 8 + 2 * g, 3, skin, 4)
      line(-2, -4, 4, -5 - g * 4, skin, 4)
    } else line(-2, -3, 2, -5, skin, 4)
    line(0, -3, 4, -3, lit, 1.4)
  }
  c.restore()
}

function pair(p, id, t, detail) {
  const { c, path, line, ellipse } = p
  for (let i = 0; i < 2; i++) {
    const guest = cast.get(id)[i]
    const [, tone, outfit] = guest
    const [base, dark, trim] = shirts[outfit]
    const act = pose(id, i, t)
    c.save()
    c.translate(i ? 322 : 176, -95)
    c.scale(i ? -1 : 1, 1)
    c.save()
    c.translate(act.lean * 0.72, 0)
    line(0, -27, act.x - act.lean * 0.72, act.y, skins[tone][1], 17)
    path(torso, dark)
    path(sleeve, base)
    path(collar, trim)
    if (detail) {
      path('M8 -34L25 2H14Z', base)
      ellipse(15, -21, 1.8, 1.8, trim)
    }
    c.restore()
    face(p, guest, act, detail)
    arm(p, act, guest, detail, id % 3 === i)
    c.restore()
  }
}

// At the far end each face occupies only a few pixels. Update the cutouts
// on staggered clocks but move their planes with the camera every frame.
// Close pairs retain full articulation, including eyes, fingers and cups.
const distant = new Map()
export function guests(p, id, t, scale, low) {
  if (scale > (low ? 0.74 : 0.52)) return pair(p, id, t, true)
  const beat = Math.floor(t * (low ? 12 : 20) + id * 0.618)
  let cell = distant.get(id)
  if (!cell) {
    const sheet = document.createElement('canvas')
    sheet.width = 324
    sheet.height = 156
    cell = { sheet, painter: paint(sheet.getContext('2d')) }
    cell.painter.c.setTransform(1.2, 0, 0, 1.2, -138, 252)
    distant.set(id, cell)
  }
  if (cell.beat !== beat || cell.low !== low) {
    cell.painter.c.clearRect(115, -210, 270, 130)
    pair(cell.painter, id, t, !low)
    cell.beat = beat
    cell.low = low
  }
  p.c.drawImage(cell.sheet, 115, -210, 270, 130)
}
