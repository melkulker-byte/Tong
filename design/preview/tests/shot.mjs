import { chromium, webkit } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { fullShot, fastShot } from '../../../web/src/lib/diner/flight/motion.js'

await mkdir('checks', { recursive: true })
const browser = process.env.WEBKIT
  ? await webkit.launch()
  : await chromium.launch({
      channel: 'chrome',
      headless: true,
      args: ['--enable-unsafe-swiftshader'],
    })
const url = process.env.PREVIEW_URL || 'http://127.0.0.1:5199/'
const p = await browser.newPage()
p.setDefaultTimeout(8000)
const change = (event) => p.evaluate((name) => window.dispatchEvent(new Event(name)), event)

async function checkReveal(page, shot) {
  await page.evaluate(() => window.dispatchEvent(new Event('tong:match')))
  // Let the renderer latch a match, then advance to just before full cover.
  await page.clock.runFor(32)
  await page.clock.fastForward(shot.cover * 1000 - 80)
  await page.evaluate(() => {
    const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
    const w = (c.canvas.width = 176), h = (c.canvas.height = 116)
    window.samples = []
    function sample() {
      const ring = document.querySelector('.cinema canvas + canvas')
      if (!ring) return
      const name = document.querySelector('.lobby .identity')
      if (name) {
        c.clearRect(0, 0, w, h)
        c.drawImage(ring, 0, 0, w, h)
        const data = c.getImageData(0, 0, w, h).data
        let alpha = 0
        for (let i = 3; i < data.length; i += 4) alpha += data[i]
        window.samples.push([alpha / (255 * w * h), Number(getComputedStyle(name).opacity)])
      }
      requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
  })
  await page.clock.runFor(Math.ceil((shot.end - shot.cover) * 1000) + 160)
  const frames = await page.evaluate(() => window.samples)
  assert.ok(frames.length > 30 && frames[0][0] > 0.99 && frames.at(-1)[0] < 0.001)
  assert.ok(frames[0][1] === 0 && frames.at(-1)[1] > 0.98)
  for (let i = 1; i < frames.length; i++) {
    // Tolerate a few resampled pixels at the feathered edge.
    assert.ok(frames[i][0] <= frames[i - 1][0] + 0.001, 'The chrome rim must never reappear')
    assert.ok(frames[i][1] >= frames[i - 1][1], 'The name must fade in only once')
  }
  console.log('Continuous portrait reveal across', frames.length, 'frames')
}

async function windowHandoff(width, height, at, region, shot) {
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'no-preference' })
  try {
    // Readback must survive browser compositing between simulated frames.
    // Production canvases can discard their buffers normally.
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (type, options) {
        if (type === 'webgl2') options = { ...options, preserveDrawingBuffer: true }
        return original.call(this, type, options)
      }
    })
    const epoch = Date.UTC(2026, 10, 11)
    await page.clock.install({ time: epoch })
    await page.goto(url)
    await page.locator('.start').waitFor()
    await page.evaluate(() => document.fonts.ready)
    await page.clock.pauseAt(epoch + 10000)
    await page.evaluate(() => document.querySelector('.start').click())
    await page.waitForSelector('.cinema canvas', { state: 'attached' })
    // A fully opened door frames the windows while the exterior is still
    // rendered. Sample an unlit bit of glass away from the moving uprights.
    await page.clock.runFor(at - 48)
    const values = []
    for (let n = 0; n < 8; n++) {
      const red = await page.locator('.cinema canvas.active').evaluate((canvas, [x, y, w, h]) => {
        const c = document.createElement('canvas').getContext('2d')
        const W = canvas.width, H = canvas.height
        c.drawImage(canvas, W * x, H * y, W * w, H * h, 0, 0, 12, 8)
        const rgba = c.getImageData(0, 0, 12, 8).data
        return Math.round(rgba.filter((_, i) => i % 4 === 0).reduce((a, b) => a + b) / 96)
      }, region)
      values.push(red)
      await page.clock.runFor(16)
    }
    const jump = Math.max(...values.slice(1).map((v, i) => Math.abs(v - values[i])))
    console.log('Window', width, values.join(','), 'largest step', jump)
    assert.ok(Math.min(...values) > 5 && jump < 28, 'The façade light should never tint the open doorway')
    if (shot === fullShot) await page.clock.runFor(640)
    await checkReveal(page, shot)
  } finally {
    await page.close()
  }
}

async function painted() {
  const colorRange = await p.locator('.cinema canvas.active').evaluate((canvas) => {
    const thumb = document.createElement('canvas')
    thumb.width = 32
    thumb.height = 24
    const c = thumb.getContext('2d')
    c.drawImage(canvas, 0, 0, 32, 24)
    const values = c.getImageData(0, 0, 32, 24).data.filter((_, i) => i % 4 === 0)
    return Math.max(...values) - Math.min(...values)
  })
  assert.ok(colorRange > 35, 'Expected a lit first frame')
}
let errors = []
p.on('console', (c) => {
  if (c.type() === 'error' || c.text().includes('Static arrival')) errors.push(c.text())
})
p.on('pageerror', (e) => errors.push(e.message))
const click = (name) => p.getByRole('button', { name, exact: true }).first().click()
async function shot(name) {
  console.log(name)
  await p.screenshot({ path: 'checks/' + name + '.png' })
  assert.deepEqual(errors, [])
}
try {
  await windowHandoff(1440, 900, 4700, [0.052, 0.27, 0.039, 0.057], fullShot)
  await windowHandoff(390, 844, 4792, [0.04, 0.401, 0.043, 0.021], fastShot)
  await p.goto(url)
  await p.waitForSelector('.start')
  await p.evaluate(() => document.fonts.ready)
  for (const [width, height] of [
    [320, 640],
    [375, 667],
    [390, 844],
    [768, 1024],
    [1024, 768],
    [1280, 720],
    [1440, 900],
    [1920, 900],
  ]) {
    await p.setViewportSize({ width, height })
    await p.waitForTimeout(650)
    await shot('play' + width)
  }
  await p.setViewportSize({ width: 1280, height: 800 })
  for (const m of ['Solo', 'Puzzles', 'Duels', 'Ranked', 'Talk']) {
    await click(m)
    await p.waitForTimeout(550)
    await shot(m)
  }
  await click('Preferences')
  await p.locator('select').last().selectOption('Wait')
  await click('Done')
  await p.locator('.start').click()
  await p.waitForSelector('canvas.active')
  const portrait = await p.locator('[data-arrival]').elementHandle()
  assert.ok(await portrait.evaluate((el) => el.closest('main').inert && el.clientWidth > 0))
  assert.equal(await portrait.isVisible(), false, 'The waiting room must hide the lobby')
  for (const [n, wait] of [
    [1, 1700],
    [2, 2000],
    [3, 3100],
    [4, 5000],
  ]) {
    await p.waitForTimeout(wait)
    await shot('flight' + n)
  }
  await p.getByText('Simulate match').click()
  await p.waitForTimeout(680)
  await shot('hold')
  await p.waitForTimeout(1740)
  await shot('found')
  await p.waitForSelector('.landing', { state: 'attached' })
  assert.ok(
    await p.locator('main').evaluate((el) => el.inert),
    'Chrome must shield hidden controls',
  )
  await p.waitForSelector('.cinema', { state: 'detached' })
  assert.equal(await p.evaluate(() => document.activeElement.tagName), 'MAIN')
  await p.waitForSelector('[data-view="Lobby"]')
  assert.ok(await portrait.isVisible(), 'Reveal the same portrait without remounting it')
  await portrait.dispose()
  await p.waitForTimeout(800)
  await shot('joined')
  await click('Tong home')
  await p.setViewportSize({ width: 390, height: 844 })
  await p.locator('.start').click()
  await p.waitForSelector('canvas.active')
  await p.waitForTimeout(2060)
  await shot('approachPhone')
  await p.waitForTimeout(5100)
  await shot('interiorPhone')
  await click('Cancel')
  await p.evaluate(() => window.dispatchEvent(new Event('tong:match')))
  await p.waitForTimeout(1400)
  assert.ok(await p.locator('.start').isVisible())
  await p.locator('.start').click()
  await p.waitForSelector('canvas.active')
  const cancelFades = await p.evaluate(async () => {
    const status = document.querySelector('.cinema .status')
    const cancel = status.querySelector('.darkbtn')
    window.dispatchEvent(new Event('tong:match'))
    let visible = false
    while (status.isConnected) {
      await new Promise(requestAnimationFrame)
      const style = getComputedStyle(status)
      if (style.visibility === 'hidden') return visible && Number(style.opacity) === 0
      if (Number(style.opacity) > 0.15 && Number(style.opacity) < 0.9) {
        const r = cancel.getBoundingClientRect()
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
        if (!cancel.contains(hit)) return false
        visible = true
      }
    }
    return false
  })
  assert.ok(cancelFades, 'Cancel must accept taps through the fade, then leave hit testing')
  await p.waitForSelector('[data-view="Lobby"]')
  await p.waitForTimeout(810)
  await shot('joinedPhone')
  await click('Tong home')
  await p.emulateMedia({ reducedMotion: 'reduce' })
  // A match can already have been reported while the renderer is importing.
  await p.evaluate(() => {
    document.querySelector('.start').click()
    setTimeout(() => window.dispatchEvent(new Event('tong:match')), 0)
  })
  await p.waitForSelector('canvas.active')
  await painted()
  await p.waitForSelector('[data-view="Lobby"]')
  await click('Tong home')
  await p.locator('.start').click()
  await p.waitForSelector('canvas.active')
  await change('resize')
  await p.waitForTimeout(75)
  await painted()
  await p.setViewportSize({ width: 844, height: 390 })
  await p.waitForTimeout(120)
  await painted()
  await p.keyboard.press('Escape')
  await p.waitForSelector('.start')
  await p.emulateMedia({ reducedMotion: 'no-preference' })
  await p.locator('.start').click()
  await click('Pause animation')
  await p.setViewportSize({ width: 320, height: 568 })
  await p.waitForTimeout(120)
  await painted()
  await click('Resume animation')
  // Browsers suspend rAF in the background. Simulate the event without
  // relying on which window happens to be focused on the test host.
  const hidden = (state) =>
    p.evaluate((value) => {
      Object.defineProperty(document, 'hidden', { configurable: true, value })
      document.dispatchEvent(new Event('visibilitychange'))
    }, state)
  await hidden(true)
  await change('tong:match')
  await p.waitForTimeout(2000)
  await hidden(false)
  await p.waitForSelector('.cinema canvas+canvas', { state: 'attached' })
  await click('Cancel')
  await p.waitForSelector('.start')
  await p.waitForTimeout(2000)
  assert.ok(await p.locator('.start').isVisible(), 'A canceled result cannot join later')
  // Lose the actual shader context during a short match. The new canvas
  // should take over while the existing result and camera clock continue.
  await p.evaluate(() => {
    delete document.hidden
  })
  await p.locator('.start').click()
  await p.waitForSelector('canvas.active')
  await change('tong:match')
  const lens = await p.locator('.cinema canvas+canvas').elementHandle()
  const lost = await lens.evaluate((canvas) => {
    const ext = canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')
    ext?.loseContext()
    return !!ext
  })
  if (lost) {
    await lens.waitForElementState('hidden')
    assert.ok(await p.locator('.cinema canvas+canvas').evaluate((c) => !!c.getContext('2d')))
  }
  await lens.dispose()
  await p.waitForSelector('.cinema', { state: 'detached' })
  await p.waitForSelector('[data-view="Lobby"]')
  await click('Tong home')
  // Disable new GL contexts for one run and exercise the vector reflection.
  await p.evaluate(() => {
    const native = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === 'webgl2' ? null : native.call(this, type, ...args)
    }
  })
  await p.locator('.start').click()
  await p.waitForSelector('canvas.active')
  await change('tong:match')
  await p.waitForSelector('.cinema canvas+canvas')
  assert.ok(await p.locator('.cinema canvas+canvas').evaluate((c) => !!c.getContext('2d')))
  await p.waitForSelector('[data-view="Lobby"]')
  await p.waitForSelector('.cinema', { state: 'detached' })
  await click('Tong home')
  await p.locator('.start').click()
  await p.waitForSelector('canvas.active')
  await change('tong:unavailable')
  await p.waitForSelector('[data-view="Unavailable"]')
  assert.equal(await p.locator('.cinema canvas').count(), 0)
  assert.deepEqual(errors, [])
  console.log(
    'Match, early match, cancel, late events, reduced motion, paused resize, tab suspension, vector fallback, keyboard and no-match checks passed.',
  )
} finally {
  await browser.close()
}
