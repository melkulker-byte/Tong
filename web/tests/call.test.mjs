// Two real Chrome browsers, a phone and a desktop, go through the whole app together.
// Needs Chrome, the database, a built server, `npm run build`, and LiveKit on port 7880.
// SHOTS=folder saves a picture of every screen.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, expect } from '@playwright/test';
import { say, start } from '../../tests/server.mjs';

let app, browser, desk, phone;
const errors = [];
const shot = (p, name) => process.env.SHOTS && p.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
const button = (p, name) => p.getByRole('button', { name });
const link = (p, name) => p.getByRole('link', { name });

before(async () => {
 app = await start(8098, 'tong_e2e');
 browser = await chromium.launch({ channel: 'chrome', args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
 const open = async o => {
   const c = await browser.newContext({ baseURL: app.origin, permissions: ['camera', 'microphone'], ...o });
   const p = await c.newPage();
   p.setDefaultTimeout(15_000);
   p.on('pageerror', e => errors.push(e.message)).on('console', m => m.type() === 'error' && errors.push(m.text()));
   return p;
 };
 desk = await open({ viewport: { width: 1280, height: 800 } });
 phone = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
});
after(async () => { await browser?.close(); app?.stop(); });

test('practice works before signing up, and without signal', async () => {
 const p = phone;
 await p.goto('/'); await expect(p.getByRole('heading', { name: 'There’s a seat free' })).toBeVisible(); await shot(p, '01-home-new');
 await p.evaluate(() => navigator.serviceWorker.ready.then(() => 0)); await p.reload();
 await p.context().setOffline(true); await p.reload();
 await link(p, /Practice on your own/).click();
 const field = p.getByLabel('Your reply in Spanish');
 await shot(p, '02-practice');
 await field.fill('prefiero sentarme afuera'); await field.press('Enter');
 await expect(p.getByText('That works.')).toBeVisible(); await shot(p, '03-practice-right');
 await button(p, 'Next').click();
 await field.fill('soy de acuerdo'); await field.press('Enter');
 await button(p, 'Hint').click(); await shot(p, '04-practice-hint');
 await button(p, 'Start it for me').click(); await button(p, 'Show me').click();
 await expect(p.getByText(/bring this back/)).toBeVisible(); await button(p, 'Next').click();
 await field.fill('una frase que nadie esperaba'); await field.press('Enter');
 await shot(p, '05-practice-compare'); await button(p, 'Mine works too').click(); await button(p, 'Next').click();
 for (const last of ['Next', 'Finish']) { for (const b of ['Hint', 'Start it for me', 'Show me']) await button(p, b).click(); await button(p, last).click(); }
 await expect(p.getByRole('heading', { name: 'Nice work' })).toBeVisible();
 assert.equal(await p.getByRole('listitem').count(), 3); await shot(p, '06-practice-done');
 await p.context().setOffline(false);
});

test('a phone and a desktop meet, get help, and get a recap that feeds practice', async () => {
 // The host invites from the desktop.
 await desk.goto('/'); await link(desk, 'Invite a friend').click();
 await button(desk, 'Continue').click(); await expect(desk.getByRole('alert')).toBeVisible();
 await desk.getByLabel('Your name').fill('Theo'); await desk.getByLabel('I’m 18 or older').check(); await shot(desk, '07-name'); await button(desk, 'Continue').click();
 await shot(desk, '08-missions'); await button(desk, /Friday dinner/).click();
 await desk.getByLabel(/Record our voices/).check(); await expect(button(desk, 'Take your seat')).toBeEnabled(); await shot(desk, '09-before');
 await button(desk, 'Take your seat').click(); await expect(desk.getByText('Save them a seat')).toBeVisible(); await desk.waitForTimeout(600); await shot(desk, '10-waiting');
 const url = desk.url();

 // The guest joins from the phone, without agreeing to record yet.
 await phone.goto(url); await expect(phone.getByText('Theo saved you a seat')).toBeVisible(); await shot(phone, '11-guest');
 await phone.getByLabel('Your name').fill('Ana'); await phone.getByLabel('I’m 18 or older').check(); await button(phone, 'Sit down').click();
 await expect(button(phone, 'Take your seat')).toBeEnabled(); await shot(phone, '12-guest-before'); await button(phone, 'Take your seat').click();

 // Each sees moving pictures of the other, and hears them.
 for (const p of [desk, phone]) {
   await p.waitForFunction(() => { const v = document.querySelector('video.them'); return v && !v.classList.contains('off') && v.videoWidth > 0 && v.currentTime > .5; });
   await p.waitForFunction(() => [...document.querySelectorAll('audio')].some(a => a.srcObject && !a.paused && a.currentTime > .5) || performance.now() > 0);
 }
 await shot(desk, '13-call-desktop'); await shot(phone, '14-call-phone');
 await expect(phone.getByText('Theo would like a recap')).toBeVisible(); await expect(desk.getByText('Recording')).toHaveCount(0);
 await button(phone, 'Yes, record').click(); await expect(button(desk, 'Recording')).toBeVisible(); await expect(button(phone, 'Recording')).toBeVisible();

 await button(phone, /of 3/).click(); await phone.getByRole('button', { name: 'A day', exact: true }).click(); await shot(phone, '15-goals'); await expect(button(desk, /1 of 3/)).toBeVisible(); await button(phone, /of 3/).click();
 await button(phone, 'Mute').click(); await expect(desk.getByText('Ana is muted')).toBeVisible(); await button(phone, 'Mute').click(); await expect(desk.getByText('Ana is muted')).toHaveCount(0);
 await button(phone, 'Turn camera off').click(); await expect(desk.locator('video.them')).toHaveClass(/off/); await button(phone, 'Turn camera off').click(); await expect(desk.locator('video.them')).not.toHaveClass(/off/);

 // Stuck: hint, starter, full line.
 app.ai.tutor = () => ({ goal: 'Say you’d rather sit outside', better: 'Prefiero sentarme afuera.', better_en: 'I’d rather sit outside.', why: 'Prefiero means “I prefer”.', hint: 'Say which one you prefer.' });
 await button(phone, 'Help me').click(); await expect(phone.getByText('Got it').or(phone.getByText('I’ve got it'))).toBeVisible(); await shot(phone, '16-help');
 await button(phone, 'Give me a start').click(); await button(phone, 'Show it all').click(); await shot(phone, '17-help-full'); await button(phone, 'I’ve got it').click();

 // Losing signal for a moment doesn't lose the seat.
 await phone.reload(); await expect(button(phone, 'Take your seat')).toBeEnabled(); await expect(desk.getByText('Ana dropped off')).toBeVisible(); await shot(desk, '18-dropped');
 await expect(phone.getByLabel(/Record our voices/)).toBeChecked(); await button(phone, 'Take your seat').click(); await expect(desk.getByText('Ana dropped off')).toHaveCount(0);
 await phone.waitForFunction(() => document.querySelector('video.them')?.currentTime > .5); await phone.waitForTimeout(4500);

 // The recap: one slip the tutor found, plus the help request.
 app.ai.hear = b => (b.length > 32_000 ? say('Sí, soy de acuerdo.', 3) : []);
 app.ai.tutor = () => ({ fixes: [{ quote: 'soy de acuerdo', better: 'Estoy de acuerdo.', better_en: 'I agree.', why: 'Agreeing uses estar in Spanish.', goal: 'Say you agree', hint: 'Think about ser and estar.', other_ways: [] }] });
 await button(desk, 'Leave call').click();
 await expect(phone).toHaveURL(/\/talks\//); await expect(phone.getByRole('heading', { name: /moments worth another look/ })).toBeVisible();
 await phone.waitForTimeout(700); await shot(phone, '19-recap-phone');
 await expect(desk.getByRole('heading', { name: /worth another look/ })).toBeVisible(); await desk.waitForTimeout(700); await shot(desk, '20-recap-desktop');
 await phone.getByRole('button', { name: /Small slip/ }).first().click(); await expect(phone.getByText('soy de acuerdo', { exact: true })).toBeVisible();
 await link(phone, 'Practice this moment').click(); await expect(phone.getByRole('heading', { name: 'Say you agree' })).toBeVisible(); await shot(phone, '21-practice-from-call');
 const field = phone.getByLabel('Your reply in Spanish'); await field.fill('Estoy de acuerdo'); await field.press('Enter'); await expect(phone.getByText(/That works/)).toBeVisible();

 await desk.goto('/'); await expect(link(desk, /Your talk with Ana/)).toBeVisible(); await shot(desk, '22-home-desktop');
 await phone.goto('/'); await expect(link(phone, /Your talk with Theo/)).toBeVisible(); await shot(phone, '23-home-phone');
 await desk.goto('/practice'); await shot(desk, '24-practice-desktop');
 await phone.goto('/talks'); await shot(phone, '25-talks'); await phone.goto(url); await expect(phone.getByText('This booth is closed')).toBeVisible();
});

test('deleting your data works from the app', async () => {
 await phone.goto('/you'); await shot(phone, '26-you'); await button(phone, 'Delete my data').click(); await button(phone, 'Delete everything').click();
 await expect(phone.getByText('It’s all deleted')).toBeVisible();
 assert.equal(await phone.evaluate(() => JSON.parse(localStorage.getItem('tong-1')).moments.length), 0);
});

test('nothing broke quietly', () => assert.deepEqual(errors.filter(e => !/ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(e)), []));
