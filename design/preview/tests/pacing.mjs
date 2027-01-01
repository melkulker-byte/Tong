import { chromium, webkit } from 'playwright-core'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

const engine = process.env.WEBKIT ? 'WebKit' : 'Chrome'
const url = process.env.PREVIEW_URL || pathToFileURL(resolve('dist/index.html')).href
const throttle = Number(process.env.CPU_SLOWDOWN || 1)
if (throttle > 1) assert.equal(engine, 'Chrome', 'CPU throttling uses Chrome DevTools')
const browser =
  engine === 'WebKit'
    ? await webkit.launch()
    : await chromium.launch({ channel: 'chrome', args: ['--disable-audio-output'] })

function report(name, frames) {
  const spans = frames
    .slice(1)
    .map((t, i) => t - frames[i])
    .sort((a, b) => a - b)
  const fps = (1000 * spans.length) / (frames.at(-1) - frames[0])
  return {
    name,
    frames: frames.length,
    fps: +fps.toFixed(1),
    p95ms: +spans[Math.floor(0.95 * spans.length)].toFixed(1),
    maxMs: +spans.at(-1).toFixed(1),
  }
}
async function measure(width, height, dpr) {
  const mobile = width < 600
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: dpr,
    isMobile: mobile,
    hasTouch: mobile,
    reducedMotion: 'no-preference',
  })
  if (throttle > 1) {
    const session = await page.context().newCDPSession(page)
    await session.send('Emulation.setCPUThrottlingRate', { rate: throttle })
  }
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(url)
  await page.locator('.start').waitFor()
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(700)

  // Sample rAF timestamps in a separate callback. Avoid screenshots, readbacks,
  // synthetic frame clocks or forced layout during this pass.
  const result = await page.evaluate(async () => {
    const frames = [],
      chase = [],
      sizes = new Set()
    const deadline = performance.now() + 28000
    document.querySelector('.start').click()
    return new Promise((resolve, reject) => {
      const read = (now) => {
        if (now > deadline) {
          reject(Error('Timed out during queue'))
          return
        }
        const canvas = document.querySelector('.cinema canvas.active')
        if (canvas) {
          frames.push(now)
          sizes.add(canvas.width + '×' + canvas.height)
          if (canvas.nextElementSibling instanceof HTMLCanvasElement) chase.push(now)
        } else if (document.querySelector('[data-view="Lobby"]')) {
          resolve({ frames, chase, sizes: [...sizes] })
          return
        }
        requestAnimationFrame(read)
      }
      requestAnimationFrame(read)
    })
  })
  assert.deepEqual(errors, [])
  assert.ok(result.chase.length > 1, 'Expected an animated match')
  const { frames, chase, sizes } = result
  console.log(engine, width + '×' + height, '@' + dpr, 'CPU ×' + throttle, 'canvas', sizes)
  console.table([report('Whole queue', frames), report('Match through reveal', chase)])
  await page.close()
}
try {
  await measure(1440, 900, 2)
  await measure(390, 844, 3)
} finally {
  await browser.close()
}
