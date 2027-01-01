import { ease, mix, peak, portraitLock } from './motion.js'

// Each rail is a section of an oblique orbit. The near end crosses the
// lens first. Pitch and roll converge on the two ellipses drawn by Lobby.
// start, arc, radius, tilt, roll, taper, offset
const rails = [
  [-1.73, 5.78, 0.115, -0.23, -0.48, 0.023, 0.31],
  [1.36, 5.39, 0.191, 0.52, -0.39, 0.018, 0.08],
  [2.26, 5.79, 0.258, -0.34, 0.78, 0.039, 0.16],
  [-0.73, 3.88, 0.376, 0.58, -0.49, 0.056, 0.09],
  [-2.64, 3.81, 0.53, 0.41, -0.65, 0.07, 0.13],
  [0.12, 4.75, 0.67, -0.91, 0.48, 0.14, 0.23],
  [-1.29, 3.64, 0.79, 0.77, 0.36, 0.21, 0.19],
  [2.16, 3.72, 0.87, -0.61, -0.62, 0.13, 0.09],
  [0.34, 2.91, 0.96, 0.87, -1.1, 0.32, 0.2],
  [-3.44, 3.66, 1.1, -0.83, 0.03, 0.29, 0.3],
  [0.89, 4.11, 1.3, 0.23, 0.41, 0.09, 0.24],
  [2.52, 2.85, 1.6, 0.62, -0.48, 0.38, 0.17],
]

export function focus(cam, head, portrait) {
  const { w, h, flood, resolve } = cam
  const t = flood + resolve
  // Carry the light across the ivory field. On phones the portrait can
  // be a long way above the seat. Land before exposing a single pixel.
  const k = ease(t, 0.855, 1 + portraitLock)
  const travel = ease(t, 0.32, 1.08)
  const diagonal = Math.hypot(w, h)
  const speed = peak(t, 0.1, 0.75, 1.54)
  const radius = diagonal * (0.008 + 0.081 * ease(flood, 0, 0.51) + 0.305 * travel)
  return {
    w,
    h,
    t,
    speed,
    radius,
    pivotX: mix(head.x, portrait.x, k),
    pivotY: mix(head.y, portrait.y, k),
    aperture: ease(resolve, portraitLock, 0.536),
    eye: portrait.r ?? 42,
    side: cam.seat?.side ?? 1,
    collapse: ease(resolve, 0.005, 0.68),
    density: Math.min(1.25, Math.max(0.76, Math.min(w, h) / 850)),
    opacity: ease(flood, 0, 0.21) * (1 - ease(resolve, 0.56, 0.95)),
  }
}

// One buffer feeds both WebGL and the 2D fallback. A vertex contains screen
// position, material coordinates, light direction, depth and a material ID.
const stride = 10
const sections = 112
// Six base strips, up to three extra divisions on the closest surfaces,
// then one marker. Each strip has two duplicated endpoints.
const maxStrips = 9
export const vertexSize = stride
export function sculpture() {
  const vertices = new Float32Array(rails.length * (maxStrips * (2 * sections + 4) + 6) * stride)
  const spine = new Float32Array((sections + 1) * 6)
  const tangents = new Float32Array((sections + 1) * 2)
  let n = 0

  function vertex(x, y, u, v, seed, opacity, tx, ty, z, kind) {
    vertices[n++] = x
    vertices[n++] = y
    vertices[n++] = u
    vertices[n++] = v
    vertices[n++] = seed
    vertices[n++] = opacity
    vertices[n++] = tx
    vertices[n++] = ty
    vertices[n++] = z
    vertices[n++] = kind
  }
  function build(pose, low, paint) {
    const { t, radius, side, collapse, pivotX, pivotY, density, opacity, eye, speed } = pose
    n = 0
    const steps = low ? 54 : sections
    // Degenerate triangles join strokes without a draw call per stroke.
    function strip(kind, draw) {
      const start = n
      n += stride
      draw()
      vertices.copyWithin(start, start + stride, start + 2 * stride)
      vertices.copyWithin(n, n - stride, n)
      n += stride
      paint?.(vertices, start + stride, n - stride, kind)
    }

    for (let i = 0; i < rails.length; i++) {
      const [a, arc, size, tilt, roll, breadth, offset] = rails[i]
      const seed = (i - 3) * 1.537
      const distant = i < 4
      const progress = ease(t, 0.07 + i * 0.024, 1.08 + i * 0.038)
      const remaining = 1 - collapse
      const alpha =
        opacity *
        ease(t, 0.01 * i, 0.15 + i * 0.016) *
        (distant ? peak(t, 0.24, 0.64, 1.35) : 1 - (i < 6 ? 0.23 : 0.98) * collapse)
      if (alpha < 0.001) continue
      const bank = mix(roll + 0.26 * Math.sin(seed + t * 1.87), (-side * Math.PI) / 12, collapse)
      const ca = Math.cos(bank),
        sa = Math.sin(bank)
      const pitch = tilt + 0.32 * Math.sin(seed * 0.4 + 2.4 * t)
      const flatten = mix(Math.cos(pitch), eye < 60 ? 0.945 : i % 2 ? 0.332 : 0.293, collapse)
      const swing = Math.sin(pitch) * remaining
      const close = i > 8 ? 0.83 * ease(t, 0.43, 1.18) : 0.0
      const scale = mix(
        radius * (size + close),
        eye * (eye < 60 ? 1.19 : i % 2 ? 2.2 : 1.88),
        collapse,
      )
      const heading =
        a + (1.39 + (distant ? -0.84 : 0.0)) * progress + 0.27 * t + 0.12 * Math.sin(2.9 * t + seed)
      const unfold = mix(0.38, 1, ease(t, 0.02, 0.78))
      for (let j = 0; j <= steps; j++) {
        const u = j / steps,
          k = j * 6
        const angle = heading + u * arc * unfold
        const wave = Math.sin(u * 3.9 + seed - 2.5 * t)
        const x = Math.cos(angle),
          y = Math.sin(angle)
        const z = swing * y + 0.16 * wave * remaining
        const depth = 1 / (1 - z * (0.36 + 0.16 * speed))
        const r = scale * depth * (1 + (0.14 * wave + offset * (u - 0.66)) * remaining)
        const across = x + remaining * offset * Math.sin(t * 2.32 + seed)
        const down = y * flatten + remaining * (0.14 * wave + offset * Math.cos(t * 1.91 + seed))
        const twist = 0.74 * Math.cos(5.47 * u + seed - 3.18 * t) + 0.26
        const width = scale * depth * breadth * Math.sin(Math.PI * u) * twist * remaining * 0.78
        spine[k] = pivotX + side * r * (across * ca - down * sa)
        spine[k + 1] = pivotY + r * (across * sa + down * ca)
        spine[k + 2] = width
        spine[k + 3] = z
        spine[k + 4] = r
        spine[k + 5] = wave
      }
      // Compute one set of unit tangents for the entire cross section.
      for (let j = 0; j <= steps; j++) {
        const left = Math.max(0, j - 1) * 6,
          right = Math.min(steps, j + 1) * 6
        const dx = spine[right] - spine[left],
          dy = spine[right + 1] - spine[left + 1]
        const inv = 1 / Math.max(0.0001, Math.sqrt(dx * dx + dy * dy))
        tangents[j * 2] = dx * inv
        tangents[j * 2 + 1] = dy * inv
      }
      // A single pair of long triangles shears the reflections at tight
      // turns. Subdivide the widest folds across their width on the GPU
      // path. Canvas only needs the outer contour.
      function ribbon(kind, gap, weight, bands = 1) {
        for (let band = 0; band < bands; band++) {
          const inner = (2 * band) / bands - 1,
            outer = (2 * (band + 1)) / bands - 1
          strip(kind, () => {
            for (let j = 0; j <= steps; j++) {
              const u = j / steps,
                k = j * 6
              const tx = tangents[j * 2],
                ty = tangents[j * 2 + 1]
              const span = spine[k + 2]
              const drift = remaining * spine[k + 4] * gap * (0.72 + 0.28 * spine[k + 5])
              const delta = (kind === 1 ? span : 0) + drift
              const x = spine[k] - ty * delta,
                y = spine[k + 1] + tx * delta
              const width = kind ? density * weight : span * weight
              const fade = kind ? Math.min(1, 14 * u, 14 * (1 - u)) : 1
              const light = alpha * fade * (kind === 0 ? 1 : kind === 1 ? 0.76 : 0.65)
              vertex(
                x - ty * width * inner,
                y + tx * width * inner,
                u,
                inner,
                seed,
                light,
                tx,
                ty,
                spine[k + 3],
                kind,
              )
              vertex(
                x - ty * width * outer,
                y + tx * width * outer,
                u,
                outer,
                seed,
                light,
                tx,
                ty,
                spine[k + 3],
                kind,
              )
            }
          })
        }
      }
      const bands = paint || breadth < 0.09 ? 1 : low ? 2 : 4
      ribbon(0, 0, 1, bands)
      ribbon(1, 0, 0.96)
      if ((!low && i % 3 !== 2) || i % 4 === 0) ribbon(2, 0.114, 1.29)
      if (!distant && i % 2) {
        ribbon(0, -0.146, 0.149)
        if (!low) ribbon(1, -0.065, 0.7)
      }
      if (!low && i % 3 !== 1) ribbon(1, 0.024, 0.61)
      const u = 0.18 + 0.64 * (0.5 + 0.5 * Math.sin(seed + 0.95 * t))
      const j = Math.floor(u * steps),
        k = j * 6
      const x = mix(spine[k], spine[k + 6], u * steps - j)
      const y = mix(spine[k + 1], spine[k + 7], u * steps - j)
      function marker(type, w, h, gain) {
        strip(type, () => {
          for (const v of [-1, 1]) {
            vertex(x - w, y + v * h, 0, v, seed, gain, 0, 1, 0, type)
            vertex(x + w, y + v * h, 1, v, seed, gain, 0, 1, 0, type)
          }
        })
      }
      const pulse = peak(t, 0.01 + 0.05 * i, 0.36 + 0.081 * i, 1.14 + 0.049 * i)
      const q = (3 + (i % 4)) * density
      if (i % 2) marker(3, q, q, alpha * 0.9 * remaining)
      else marker(4, 64 * density, 40 * density, alpha * pulse)
    }
    return n
  }
  return { build, vertices }
}
