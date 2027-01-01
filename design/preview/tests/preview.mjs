import { chromium } from 'playwright-core'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
})
const url = process.env.PREVIEW_URL || 'http://127.0.0.1:5199/'
await mkdir('checks', { recursive: true })
async function run(width, height) {
  const mobile = width <= 760
  const p = await browser.newPage({
    viewport: { width, height },
    reducedMotion: 'reduce',
    hasTouch: mobile,
  })
  const errors = []
  p.setDefaultTimeout(4000)
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (c) => {
    if (c.type() === 'error') errors.push(c.text())
  })
  const button = (name) => p.getByRole('button', { name, exact: true })
  const click = async (name) => {
    await button(name).first().click()
  }
  const capture = async (name) => {
    await p.waitForTimeout(160)
    console.log(width, name)
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    assert.deepEqual(errors, [])
    await p.screenshot({ path: 'checks/' + name + width + '.png', fullPage: true })
  }
  const nav = async (n) => {
    if (mobile) await click('Menu')
    await click(n)
  }
  const home = () => click('Tong home')
  const start = () => p.locator('.start').click()
  const setting = async (opt) => {
    await click('Preferences')
    await p.locator('select').last().selectOption(opt)
    await click('Done')
  }
  const option = async (at) => p.locator('.option').nth(at).click()
  try {
    await p.goto(url)
    await p.waitForSelector('.start')
    await p.evaluate(() => document.fonts.ready)
    await capture('home')
    await click('Spanish B1')
    await capture('language')
    await click('Take placement check')
    await capture('placement')
    for (const i of [0, 0, 0]) await option(i)
    await click('See starter path')
    await capture('solo')
    await p.locator('.line').first().click()
    await option(0)
    await capture('retry')
    await option(1)
    await click('Continue')
    await p.getByLabel('Missing word').fill('sale')
    await click('Check answer')
    await capture('success')
    await click('Back to play')
    await click('Solo')
    await start()
    for (const [i, answers] of [
      [1, [1, 0, 2]],
      [2, [2]],
      [3, [1]],
      [4, [2, 0, 1]],
      [5, []],
    ]) {
      await p.locator('.line').nth(i).click()
      await capture('practice' + i)
      for (const n of answers) {
        await option(n)
        await click('Continue')
      }
      if (i === 5) {
        await p.locator('textarea').fill('Mi presupuesto es 120 euros. ¿Buscamos otro?')
        await click('Submit argument')
      }
      await click('Back to play')
      await start()
    }
    await home()
    await click('Puzzles')
    await start()
    await capture('puzzle')
    await click('Listen')
    await click('Record reply')
    await capture('record')
    await click('Stop')
    await click('Retake')
    await click('Stop')
    await p.getByLabel('Sample transcript').fill('Antes')
    await click('Check answer')
    await capture('miss')
    await click('Next puzzle')
    await click('Record reply')
    await click('Stop')
    await click('Check answer')
    await capture('solved')
    await home()
    await click('Duels')
    await start()
    await capture('duels')
    await click('Done')
    await click('Replay duel')
    await click('Your turn')
    await p.locator('.line').first().click()
    await capture('duel')
    await click('Safety')
    await capture('safety')
    await click('Close')
    await click('Listen')
    await click('Record reply')
    await click('Stop')
    await click('Listen to reply')
    await click('Send reply')
    await click('Back to duels')
    await click('Sent')
    await p.locator('.line').first().click()
    await capture('sent')
    await home()
    await nav('Moments')
    await capture('moments')
    await p.getByText(/^Reviewed/).click()
    await capture('history')
    await nav('Mentor')
    await capture('mentor')
    await click('My progress')
    await p.waitForTimeout(760)
    await capture('chat')
    await click('Free preview')
    await capture('membership')
    await click('Preview membership')
    await nav('Friends')
    await capture('friends')
    await click('Invite link')
    await capture('invite')
    if (url.startsWith('file:')) {
      assert.equal(await p.locator('input[aria-label="Invite link"]').count(), 0)
      await click('Open sample booth')
      await button('Join booth').waitFor()
      await home()
      await nav('Friends')
    } else {
      assert.match(await p.getByLabel('Invite link', { exact: true }).last().inputValue(), /#invite$/)
      await click('Close')
    }
    await click('Schedule with Maya')
    await p.getByLabel('Session time').fill('2030-12-24T13:00')
    await capture('schedule')
    await click('Schedule practice')
    await click('Call Maya')
    await capture('friend')
    await home()
    await click('Profile')
    await capture('profile')
    await click('Try onboarding')
    await capture('onboarding')
    await click('Close')
    await click('Leaderboard')
    await capture('ladder')
    await p.locator('.panel').getByRole('button', { name: 'Friends', exact: true }).click()
    await click('By Elo ⇄')
    await home()
    await click('Talk')
    await click('Preferences')
    await capture('settings')
    await p.getByRole('switch', { name: 'Allow audio for recaps' }).click()
    await p.locator('select').last().selectOption('Wait')
    await click('Done')
    await start()
    await click('Cancel')
    await start()
    await click('Simulate match')
    await button('Join booth').waitFor()
    await capture('lobby')
    await click('Video on')
    await click('Mic on')
    await click('Join booth')
    await click('Camera')
    await click('Microphone')
    await capture('call')
    const leave = await button('Leave').boundingBox()
    async function checkLeave() {
      const position = await button('Leave').boundingBox()
      assert.ok(Math.abs(leave.x - position.x) < 1 && Math.abs(leave.y - position.y) < 1,
        'Leave should stay out of the other controls’ hit areas')
    }
    await click('Rescue')
    await checkLeave()
    await click('Starter')
    await checkLeave()
    await click('Sentence')
    await capture('rescue')
    await checkLeave()
    await click('Hide')
    await click('Show')
    await click('Demo reply')
    await checkLeave()
    await click('Demo reply')
    await checkLeave()
    await click('Leave')
    await capture('leave')
    await click('End conversation')
    await capture('review')
    await button('Practice now').waitFor()
    await click('Save phrase 2')
    await capture('recap')
    await click('Talk again')
    await click('View friends')
    await home()
    await setting('Quick')
    await click('Ranked')
    await start()
    await click('Join match')
    await capture('ranked')
    await click('End turn')
    await click('Keep turn')
    await click('End turn')
    await click('Confirm pass')
    await capture('pass')
    await click('Leave')
    await click('Forfeit match')
    await button('Leaderboard').last().waitFor()
    await capture('outcome')
    await home()
    await setting('Empty')
    await start()
    await button('Search again').waitFor({ timeout: 8500 })
    await capture('unavailable')
    await click('Practice solo')
    assert.deepEqual(errors, [])
  } catch (e) {
    console.log(width, errors, await p.locator('body').innerText())
    await p.screenshot({ path: 'checks/error' + width + '.png', fullPage: true })
    throw e
  } finally {
    await p.close()
  }
}
try {
  await Promise.all([run(390, 844), run(1440, 900)])
} finally {
  await browser.close()
}
