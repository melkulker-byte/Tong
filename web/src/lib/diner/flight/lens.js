import fragment from './mercury.frag?raw'
import refraction from './prism.frag?raw'
import { focus, sculpture, vertexSize } from './ribbons.js'
import { peak } from './motion'
import { mercury2d } from './sweep'

const vertex = `#version 300 es
out vec2 uv;
void main(){
  vec2 at=vec2((gl_VertexID << 1)&2,gl_VertexID&2);
  uv=vec2(at.x,1.-at.y);
  gl_Position=vec4(at*2.-1.,0.,1.);
}`

const foil = `#version 300 es
layout(location=0) in vec2 point;
layout(location=1) in vec4 material;
layout(location=2) in vec4 lighting;
uniform vec2 resolution;
out vec2 uv;
out vec4 ribbon;
out vec4 light;
void main() {
  uv=point/resolution;
  ribbon=material;
  light=lighting;
  gl_Position=vec4((uv-.5)*vec2(2.,-2.),0.,1.);
}`

function compile(gl, vert, frag) {
  const shader = gl.createProgram()
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vert],
    [gl.FRAGMENT_SHADER, frag],
  ]) {
    const stage = gl.createShader(type)
    gl.shaderSource(stage, source)
    gl.compileShader(stage)
    gl.attachShader(shader, stage)
    gl.deleteShader(stage)
  }
  gl.linkProgram(shader)
  return shader
}

function program(surface) {
  const gl = surface.getContext('webgl2', {
    alpha: true,
    depth: false,
    stencil: false,
    antialias: false,
    failIfMajorPerformanceCaveat: true,
  })
  if (!gl) return null
  const shader = compile(gl, vertex, fragment)
  const glass = compile(gl, foil, refraction)
  const mesh = sculpture()
  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices.byteLength, gl.DYNAMIC_DRAW)
  for (const [slot, length, offset] of [
    [0, 2, 0],
    [1, 4, 2],
    [2, 4, 6],
  ]) {
    gl.vertexAttribPointer(slot, length, gl.FLOAT, false, vertexSize * 4, offset * 4)
    gl.enableVertexAttribArray(slot)
  }
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  const image = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, image)
  for (const dir of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) {
    gl.texParameteri(gl.TEXTURE_2D, dir, gl.CLAMP_TO_EDGE)
  }
  for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) {
    gl.texParameteri(gl.TEXTURE_2D, filter, gl.LINEAR)
  }
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)
  let loc,
    ready = false,
    compact = false,
    slow = 0,
    firstUpload = true
  // Some mobile GPUs copy canvas pixels through the CPU. When that
  // transfer would consume the frame budget, reduce just the input image.
  // The specular contours and final alpha edge still render at display size.
  function upload(scene) {
    const now = performance.now()
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, scene)
    const cost = performance.now() - now
    // Even 1.5 ms for the 800 × 480 warmup implies a full 5 MP copy
    // would take more than a frame. Downsize before the first real upload.
    if ((firstUpload && cost >= 1.5) || cost > 14 || (cost > 6.5 && ++slow >= 2)) compact = true
    firstUpload = false
  }
  return {
    get compact() {
      return compact
    },
    render(scene, cam, head, portrait, hold) {
      if (gl.isContextLost()) throw Error('Context lost')
      if (!loc) {
        for (const pass of [shader, glass]) {
          if (!gl.getProgramParameter(pass, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(pass))
        }
        loc = {
          time: gl.getUniformLocation(glass, 'time'),
          resolution: gl.getUniformLocation(glass, 'resolution'),
        }
        for (const k of [
          'heart',
          'scale',
          'side',
          'shutter',
          'hold',
          'flood',
          'release',
          'portrait',
          'iris',
        ]) {
          loc[k] = gl.getUniformLocation(shader, k)
        }
      }
      const { w, h, shutter, flood, resolve, seat } = cam
      const diagonal = Math.hypot(w, h)
      const pose = flood > 0 ? focus(cam, head, portrait) : null
      gl.viewport(0, 0, surface.width, surface.height)
      if (ready !== scene || flood < 0.22) {
        upload(scene)
        ready = scene
      }
      gl.useProgram(shader)
      gl.uniform2f(loc.heart, (pose?.pivotX ?? head.x) / w, (pose?.pivotY ?? head.y) / h)
      gl.uniform2f(loc.portrait, portrait.x / w, portrait.y / h)
      gl.uniform2f(loc.scale, w / diagonal, h / diagonal)
      gl.uniform2f(loc.iris, (portrait.r ?? 42) / diagonal, pose?.aperture ?? 0)
      gl.uniform1f(loc.side, seat?.side ?? 1)
      gl.uniform1f(loc.hold, hold)
      gl.uniform1f(loc.shutter, shutter)
      gl.uniform1f(loc.flood, flood)
      gl.uniform1f(loc.release, resolve)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      if (pose && resolve < 0.95) {
        const used = mesh.build(pose, cam.low)
        if (!used) return
        gl.useProgram(glass)
        gl.uniform1f(loc.time, pose.t)
        gl.uniform2f(loc.resolution, w, h)
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, mesh.vertices, 0, used)
        gl.enable(gl.BLEND)
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, used / vertexSize)
        gl.disable(gl.BLEND)
      }
    },
    dispose() {
      gl.deleteProgram(shader)
      gl.deleteProgram(glass)
      gl.deleteBuffer(buffer)
      gl.deleteTexture(image)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}

// Compile once at idle while the home screen is open. Keep only a tiny
// surface until playback. A reload or a canceled queue releases the context.
let staged
export function prepareLens() {
  if (staged !== undefined) return
  const surface = document.createElement('canvas')
  surface.width = surface.height = 16
  let renderer
  try {
    renderer = program(surface)
    if (!renderer) {
      staged = null
      return
    }
    const src = document.createElement('canvas')
    src.width = 800
    src.height = 480
    const c = src.getContext('2d', { alpha: false })
    c.fillStyle = '#c76b3d'
    c.fillRect(0, 0, 150, 128)
    renderer.render(
      src,
      { w: 800, h: 480, shutter: 0, flood: 0.13, resolve: 0 },
      { x: 400, y: 240 },
      { x: 300, y: 200 },
      0,
    )
    staged = { renderer, surface }
  } catch {
    renderer?.dispose()
  }
}

// The post-process runs only for a match. The rest of the queue is vector
// drawing at its own pixel density, with no texture uploads.
export function lens(scene) {
  let surface, renderer, portrait
  function attach(gpu) {
    surface?.remove()
    const reuse = gpu && staged
    surface = reuse ? staged.surface : document.createElement('canvas')
    surface.setAttribute('aria-hidden', 'true')
    surface.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none'
    surface.style.zIndex = scene.style.zIndex
    if (reuse) {
      renderer = staged.renderer
      staged = undefined
      return
    }
    if (gpu && staged !== null) {
      try {
        renderer = program(surface)
      } catch {
        // A partially initialized GL canvas cannot also acquire a 2D context.
        return attach(false)
      }
      if (renderer) return
    }
    renderer = mercury2d(surface)
  }
  function measure(cam) {
    const box = document.querySelector('[data-arrival]')?.getBoundingClientRect()
    if (box?.width && box.height)
      portrait = {
        x: box.left + box.width * 0.5,
        y: box.top + box.height * 0.5,
        r: box.width * 0.5,
      }
    return portrait ?? { x: cam.w * 0.5, y: cam.h * 0.42, r: Math.min(cam.w, cam.h) * 0.082 }
  }
  function draw(cam, head, level) {
    const { w, h, arrival: a } = cam
    const hold = peak(a, 0, cam.seat ? 0.74 : 0.17, cam.shot.flood)
    const scale = Math.min(
      Math.max(devicePixelRatio, 1.38),
      Math.sqrt([3250000, 2060000, 1190000, 580000, 294000][level] / (w * h)),
    )
    const width = Math.max(1, Math.round(w * scale)),
      height = Math.max(1, Math.round(h * scale))
    if (surface.width !== width || surface.height !== height) {
      surface.width = width
      surface.height = height
      portrait = null
    }
    const target = portrait ?? (cam.flood > 0 ? measure(cam) : head)
    renderer.render(scene, cam, head, target, hold)
    if (!surface.isConnected) scene.after(surface)
  }
  return {
    get compact() {
      return renderer?.compact
    },
    prepare() {
      if (renderer) return
      // Repeating a search consumes a new context after the first was freed.
      prepareLens()
      attach(true)
    },
    frame(cam, head, level) {
      if (cam.arrival < 0) return
      if (!renderer) attach(true)
      try {
        draw(cam, head, level)
      } catch (error) {
        console.warn('Using vector refraction', error)
        renderer.dispose()
        attach(false)
        draw(cam, head, level)
      }
    },
    dispose() {
      renderer?.dispose()
      surface?.remove()
    },
  }
}
