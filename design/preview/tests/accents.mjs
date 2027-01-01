import { chromium, webkit } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const engine = process.env.WEBKIT ? webkit : chromium
const url = process.env.PREVIEW_URL || 'http://127.0.0.1:5199/'
const b = await (engine === chromium
  ? chromium.launch({ channel: 'chrome', args: ['--disable-audio-output'] })
  : webkit.launch())
await mkdir('checks', { recursive: true })

async function run(width, height) {
  const mobile = width < 600
  const page = await b.newPage({
    viewport: { width, height },
    isMobile: mobile,
    hasTouch: mobile,
    reducedMotion: 'no-preference',
  })
  page.setDefaultTimeout(6000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  // Observe actual sound sources and CSS playback. Do not replace either clock.
  await page.addInitScript(() => {
    window.accents = []
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      const duration = Math.round(this.buffer.duration * 1000)
      const selector = { 337: '.spark', 152: '.snap', 401: '.spool' }[duration]
      if (selector) {
        const anim = document.querySelector(selector)?.getAnimations()[0]
        const offset = anim ? anim.currentTime - anim.effect.getTiming().delay : null
        const entry = { duration, offset, stopped: false }
        window.accents.push(entry)
        const stop = this.stop.bind(this)
        this.stop = (...params) => {
          entry.stopped = true
          return stop(...params)
        }
      }
      return start.apply(this, args)
    }
  })
  const results = () => page.evaluate(() => window.accents)
  const tap = async (name) => {
    const button = page.getByRole('button', { name, exact: true }).first()
    if (mobile) await button.tap()
    else await button.click()
  }
  async function visit(name) {
    if (mobile) await tap('Menu')
    await tap(name)
  }
  async function finish(selector) {
    const art = page.locator(selector)
    await art.waitFor()
    await art.evaluate(async (el) => {
      await Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished))
    })
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
    )
  }

  try {
    await page.goto(url)
    await page.locator('.start').waitFor()
    if (mobile) await tap('Puzzles')
    else {
      await page.keyboard.press('ArrowRight')
      await page.keyboard.press('ArrowRight')
    }
    await finish('.prop .pair')
    await page.screenshot({ path: 'checks/jigsaw' + width + '.png' })
    await tap('Talk')
    await visit('Moments')
    await finish('.miniature svg')
    assert.equal(await page.locator('.miniature .spool').count(), 1)
    assert.equal(await page.locator('.miniature .piece').count(), 0)
    await page.screenshot({ path: 'checks/reel' + width + '.png' })
    await visit('Friends')
    await finish('.miniature svg')
    const cues = await results()
    assert.deepEqual(
      cues.map((item) => item.duration),
      [152, 401, 337],
    )
    for (const { offset } of cues)
      assert.ok(offset !== null && offset >= -2 && offset < 75, JSON.stringify(cues))

    // Leave before contact and during a spin. Neither can carry into Play.
    await visit('Play')
    await page.evaluate(() => {
      document.querySelectorAll('.dock button')[2].click()
      queueMicrotask(() => document.querySelector('.dock button').click())
    })
    await visit('Moments')
    await page.waitForFunction(() => window.accents.length === 4)
    await visit('Play')
    const next = await results()
    assert.equal(next.length, 4)
    assert.ok(next.at(-1).stopped)

    await tap('Toggle sound')
    await tap('Puzzles')
    await finish('.prop .pair')
    await visit('Moments')
    await finish('.miniature svg')
    assert.equal((await results()).length, 4)
    await tap('Toggle sound')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await visit('Play')
    await finish('.prop .pair')
    await visit('Moments')
    await finish('.miniature svg')
    assert.equal((await results()).length, 4)
    assert.deepEqual(errors, [])
    console.log(
      engine.name(),
      width,
      'snap, reel, clink, interruption, mute and reduced motion OK',
      cues.map((c) => Math.round(c.offset)),
    )
  } finally {
    await page.close()
  }
}

try {
  await run(1440, 900)
  await run(390, 844)
} finally {
  await b.close()
}
