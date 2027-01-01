import vertex from './shell.vert?raw'
import fragment from './shell.frag?raw'

// Carry the same cross-section around each bend by projecting its previous
// long axis onto the new normal plane. A screen-space tangent can flip at
// a turn. This frame also stays defined when the foil points at the camera.
function sweep(vertices, leaves, time) {
  let i = 0
  for (const leaf of leaves) {
    if (leaf.fine) continue
    const { points, offset } = leaf
    let [ax, ay, az] = leaf.axis
    const n = points.length - 1
    for (let k = 0; k <= n; k++) {
      const p = points[k],
        a = points[Math.max(0, k - 1)],
        b = points[Math.min(n, k + 1)]
      const dx = b.x - a.x,
        dy = b.y - a.y,
        dz = b.z - a.z
      const inv = 1 / Math.hypot(dx, dy, dz)
      const tx = dx * inv,
        ty = dy * inv,
        tz = dz * inv
      const dot = ax * tx + ay * ty + az * tz
      ax -= tx * dot
      ay -= ty * dot
      az -= tz * dot
      const len = Math.hypot(ax, ay, az)
      ax /= len
      ay /= len
      az /= len
      const bx = ty * az - tz * ay,
        by = tz * ax - tx * az,
        bz = tx * ay - ty * ax
      const u = k / n,
        twist = -0.22 + 1.26 * u + 0.49 * Math.sin(5.34 * u + offset - 1.47 * time)
      const c = Math.cos(twist),
        s = Math.sin(twist)
      vertices[i++] = p.x
      vertices[i++] = p.y
      vertices[i++] = p.z
      vertices[i++] = k === n ? 0 : p.r
      vertices[i++] = ax * c + bx * s
      vertices[i++] = ay * c + by * s
      vertices[i++] = az * c + bz * s
      vertices[i++] = u
      vertices[i++] = bx * c - ax * s
      vertices[i++] = by * c - ay * s
      vertices[i++] = bz * c - az * s
      vertices[i++] = 0.44 + 0.127 * Math.cos(offset + u * 6)
    }
  }
  return i
}

function programForShell() {
  const target = document.createElement('canvas')
  target.width = 12
  target.height = 10
  const gl = target.getContext('webgl2', {
    alpha: true,
    depth: true,
    antialias: true,
    stencil: false,
    failIfMajorPerformanceCaveat: true,
  })
  if (!gl) return null
  const program = gl.createProgram()
  for (const [kind, code] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const shader = gl.createShader(kind)
    gl.shaderSource(shader, code)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const message = gl.getProgramInfoLog(program)
    gl.deleteProgram(program)
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    throw Error(message)
  }
  gl.useProgram(program)
  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  const vertices = new Float32Array(12 * 512)
  gl.bufferData(gl.ARRAY_BUFFER, vertices.byteLength, gl.DYNAMIC_DRAW)
  for (let a = 0; a < 6; a++) {
    gl.enableVertexAttribArray(a)
    gl.vertexAttribPointer(a, 4, gl.FLOAT, false, 48, a * 16)
    gl.vertexAttribDivisor(a, 1)
  }
  const room = gl.getUniformLocation(program, 'room')
  const sides = gl.getUniformLocation(program, 'sides')
  gl.enable(gl.DEPTH_TEST)
  // Some drivers wait for the first draw to compile the pipeline. Use a tiny
  // degenerate strip at idle, before the user arrives in the queue.
  gl.uniform1f(sides, 12)
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 1)
  let previous
  return {
    render(c, cam, pose, leaves) {
      if (gl.isContextLost()) return false
      if (target.width === 12 || previous !== cam.quality) {
        const pixel = Math.max(1.38, devicePixelRatio)
        previous = cam.quality
        const density = Math.min(
          [78, 60, 46, 36, 25][previous],
          Math.max(28, Math.ceil(Math.min(cam.w * 0.048, cam.h * 0.0295) * pixel * 1.52)),
        )
        if (target.width !== density * 12) {
          target.width = density * 12
          target.height = density * 10
        }
        gl.viewport(0, 0, target.width, target.height)
      }
      const count = sweep(vertices, leaves, cam.time)
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, vertices, 0, count)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.uniform3f(room, pose.inside, pose.lamp, pose.lightSide)
      const segments = cam.low ? 8 : 12
      gl.uniform1f(sides, segments)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (segments + 1) * 2, count / 12 - 1)
      c.drawImage(target, -6, -5, 12, 10)
      return true
    },
    dispose() {
      gl.deleteBuffer(buffer)
      gl.deleteProgram(program)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}

let staged
export function prepareShell() {
  if (staged !== undefined) return staged
  try {
    staged = programForShell()
  } catch (error) {
    console.warn('Using vector foils', error)
    staged = null
  }
  return staged
}
export function shellRenderer() {
  prepareShell()
  const renderer = staged
  staged = undefined
  return renderer
}
