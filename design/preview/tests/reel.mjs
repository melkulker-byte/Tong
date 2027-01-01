import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { once } from 'node:events'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

const rate = Number(process.env.RATE || 60)
const take = process.env.TAKE || 'tong'
assert.ok(/^[a-zA-Z0-9-]+$/.test(take))
assert.ok(Number.isInteger(rate) && rate >= 10 && rate <= 120)
const seconds = 17
const shots = {
  0.35: 'overture',
  2.2: 'approach',
  3.75: 'entrance',
  5.68: 'door',
  6.7: 'search',
  8.26: 'guests',
  10.2: 'aisle',
  11.2: 'hold',
  11.9: 'launch',
  12.41: 'rush',
  13.1: 'found',
  13.46: 'wave',
  13.78: 'chrome',
  14.28: 'return',
  14.56: 'glint',
  15.4: 'lobby',
}
const atFrame = new Map(
  Object.entries(shots).map(([time, name]) => [Math.round(time * rate), name]),
)
const input = pathToFileURL(resolve('dist/index.html')).href

// Run the real Svelte event handlers and Web Audio graph in lockstep. A slow
// PNG encode must not advance the camera, simulation, CSS or audio clock.
function startCapture({ seconds, rate }) {
  const frames = new Map(),
    animations = new WeakMap()
  let serial = 0
  window.requestAnimationFrame = (callback) => {
    frames.set(++serial, callback)
    return serial
  }
  window.cancelAnimationFrame = (id) => frames.delete(id)
  const audio = new OfflineAudioContext(2, 44100 * seconds, 44100)
  const pending = []
  const samplesLoaded = Promise.withResolvers()
  AbortSignal.timeout(5000).onabort = () => samplesLoaded.reject(Error('Audio did not load'))
  const decode = audio.decodeAudioData.bind(audio)
  audio.decodeAudioData = (...args) => {
    const job = decode(...args)
    pending.push(job)
    if (pending.length === 4) samplesLoaded.resolve(Promise.all(pending))
    return job
  }
  window.AudioContext = class {
    constructor() {
      return audio
    }
  }
  // A valid lens alone does not guarantee that the smaller chrome shell
  // actually rendered. Verify the instanced draw independently of the lens.
  const gl2 = WebGL2RenderingContext.prototype
  const instanced = gl2.drawArraysInstanced
  let shaded = false
  gl2.drawArraysInstanced = function (...args) {
    if (args[3] > 1 && !this.isContextLost()) shaded = true
    return instanced.apply(this, args)
  }
  let result
  window.advance = async (i) => {
    const now = performance.now()
    const batch = [...frames.values()]
    frames.clear()
    for (const cb of batch) cb(now)
    await Promise.resolve()
    for (const anim of document.getAnimations()) {
      if (!animations.has(anim)) {
        animations.set(anim, now)
        anim.pause()
      }
      anim.currentTime = now - animations.get(anim)
    }
    if (i === 2 * rate) {
      gl2.drawArraysInstanced = instanced
      if (!shaded) throw Error('The recording requires the full chrome shell')
    }
    if (i === 12 * rate) {
      const gl = document.querySelector('.cinema canvas.active + canvas')?.getContext('webgl2')
      if (!gl || gl.isContextLost())
        throw Error('The signature recording requires the WebGL 2 lens')
    }
    if (!i) {
      // Embedded MP3s decode asynchronously even under a paused browser clock.
      await samplesLoaded.promise
    }
    const next = i + 1 < seconds * rate ? audio.suspend((i + 1) / rate) : null
    if (!i) result = audio.startRendering()
    else await audio.resume()
    if (next) await next
    return (document.querySelector('.cinema h1') ?? document.querySelector('main h1'))?.innerText
  }
  window.samples = async () => {
    if (!pending.length) throw Error('Expected embedded sound sources to decode')
    const buffer = await result
    const l = buffer.getChannelData(0),
      r = buffer.getChannelData(1)
    const pcm = new Int16Array(l.length * 2)
    let peak = 0
    for (let i = 0; i < l.length; i++) {
      peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i]))
      pcm[2 * i] = l[i] * 32767
      pcm[2 * i + 1] = r[i] * 32767
    }
    if (peak < 0.01 || peak > 1) throw Error('Unexpected audio peak ' + peak)
    const bytes = new Uint8Array(pcm.buffer)
    let data = ''
    for (let i = 0; i < bytes.length; i += 0x5000)
      data += String.fromCharCode(...bytes.subarray(i, i + 0x5000))
    return { data: btoa(data), peak }
  }
  document.querySelector('.start').click()
}

async function record(browser, device, temp) {
  const phone = device === 'phone'
  const base = 'checks/' + take + '-' + device
  const page = await browser.newPage({
    viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    deviceScaleFactor: phone ? 2 : 1,
    isMobile: phone,
    hasTouch: phone,
    reducedMotion: 'no-preference',
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error' || /Static arrival|Using vector/.test(m.text()))
      errors.push(m.text().slice(0, 220))
    else if (m.type() === 'warning') console.warn(m.text().slice(0, 220))
  })
  const start = new Date('2026-12-01T00:00:00Z')
  await page.clock.install({ time: start })
  await page.goto(input)
  await page.waitForSelector('.start')
  await page.evaluate(() => document.fonts.ready)
  await page.clock.pauseAt(new Date(start.getTime() + 20000))
  await page.evaluate(startCapture, { seconds, rate })
  await page.waitForSelector('.cinema', { state: 'attached' })
  const video = temp + '/frames.mp4',
    sound = temp + '/samples.pcm'
  const ff = spawn(
    'ffmpeg',
    [
      '-v',
      'error',
      '-y',
      '-f',
      'image2pipe',
      '-framerate',
      String(rate),
      '-i',
      'pipe:0',
      '-vf',
      'scale=out_color_matrix=bt709',
      '-colorspace',
      'bt709',
      '-color_primaries',
      'bt709',
      '-color_trc',
      'bt709',
      '-pix_fmt',
      'yuv420p',
      '-c:v',
      'libx264',
      '-threads',
      '3',
      '-preset',
      'fast',
      '-crf',
      '15',
      video,
    ],
    { stdio: ['pipe', 'inherit', 'inherit'] },
  )
  const exited = once(ff, 'exit')
  let elapsed = 0
  try {
    for (let i = 0; i < rate * seconds; i++) {
      const ms = Math.round((i * 1000) / rate)
      if (i) await page.clock.runFor(ms - elapsed)
      elapsed = ms
      const state = await page.evaluate((i) => window.advance(i), i)
      if (i % rate === 0) console.log(device, i / rate, state)
      assert.deepEqual(errors, [])
      const bytes = await page.screenshot({ timeout: 90_000 })
      if (!ff.stdin.write(bytes)) await once(ff.stdin, 'drain')
      if (atFrame.has(i)) await writeFile(base + '-' + atFrame.get(i) + '.png', bytes)
    }
    ff.stdin.end()
    assert.equal((await exited)[0], 0)
    assert.ok(await page.locator('[data-view=Lobby]').isVisible())
    assert.equal(await page.locator('.cinema').count(), 0)
    const { data, peak } = await page.evaluate(() => window.samples())
    await writeFile(sound, Buffer.from(data, 'base64'))
    console.log(device, 'peak', Math.round(20 * Math.log10(peak) * 10) / 10, 'dBFS')
    execFileSync('ffmpeg', [
      '-v',
      'error',
      '-y',
      '-i',
      video,
      '-f',
      's16le',
      '-ar',
      '44100',
      '-ac',
      '2',
      '-i',
      sound,
      '-c:v',
      'copy',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-movflags',
      '+faststart',
      base + '.mp4',
    ])
  } finally {
    if (ff.exitCode === null) ff.kill()
    await page.close()
  }
}

execFileSync('ffmpeg', ['-version'])
await mkdir('checks', { recursive: true })
const temp = await mkdtemp('checks/film-')
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const devices = process.argv.slice(2)
  for (const device of devices.length ? devices : ['desktop', 'phone']) {
    assert.ok(['desktop', 'phone'].includes(device))
    await record(browser, device, temp)
  }
} finally {
  await browser.close()
  await rm(temp, { recursive: true, force: true })
}
