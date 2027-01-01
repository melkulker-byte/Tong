// Two real Chrome browsers, a phone and a desktop, go through the whole app together.
// Needs Chrome, the database, a built server, `npm run build`, and LiveKit on port 7880.
// SHOTS=folder saves a picture of every screen.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, expect } from '@playwright/test';
import { say, start } from '../../tests/server.mjs';

let app, browser, desk, phone;
const errors = [];
const shot = async (p, name) => {
 if (!process.env.SHOTS) return;
 await p.waitForTimeout(400);
 await p.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
};
const button = (p, name) => p.getByRole('button', { name });
const link = (p, name) => p.getByRole('link', { name });

before(async () => {
 app = await start(8098, 'tong_e2e');
 // Chrome's virtual output clocks real Web Audio even on a headless host
 // without an available speaker. The remote tracks still play normally.
 browser = await chromium.launch({ channel: 'chrome', args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--disable-audio-output', '--autoplay-policy=no-user-gesture-required'] });
 const open = async o => {
   const c = await browser.newContext({ baseURL: app.origin, permissions: ['camera', 'microphone'], ...o });
   // LiveKit keeps audio elements detached from the document.
   await c.addInitScript(() => {
     // The booth's consent channel can drop while LiveKit is still connected.
     window.WebSocket = class extends WebSocket {
       constructor(...args) {
         super(...args);
         if (new URL(this.url).pathname.endsWith('/live')) window.boothSocket = this;
       }
     };
     window.recorders = 0;
     window.AudioWorkletNode = class extends AudioWorkletNode {
       constructor(...args) { super(...args); if (args[1] === 'recorder') window.recorders++; }
     };
     window.devices = new Set();
     const capture = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
     navigator.mediaDevices.getUserMedia = async constraints => {
       const stream = await capture(constraints);
       stream.getTracks().forEach(t => window.devices.add(t));
       return stream;
     };
     // Observe the effects fader without altering the audio signal.
     const connect = AudioNode.prototype.connect;
     AudioNode.prototype.connect = function (...args) {
       if (this instanceof GainNode && args[0] === this.context.destination && !window.effects) {
         window.effects = this.gain;
         window.fxContext = this.context;
         window.fxOutput = this;
         // Keep the node active between one-shots. An idle graph can
         // otherwise report a stale AudioParam.value until the next tap.
         const silence = this.context.createConstantSource();
         silence.offset.value = 0;
         silence.connect(this);
         silence.start();
       }
       return connect.apply(this, args);
     };
     window.remoteAudio = new Set();
     const play = HTMLMediaElement.prototype.play;
     HTMLMediaElement.prototype.play = function () {
       if (this instanceof HTMLAudioElement) window.remoteAudio.add(this);
       return play.call(this);
     };
   });
   const p = await c.newPage();
   p.setDefaultTimeout(15_000);
   p.on('pageerror', e => errors.push(e.message)).on('console', m => m.type() === 'error' && errors.push(m.text()));
   return p;
 };
 desk = await open({ viewport: { width: 1280, height: 800 } });
 phone = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
});
after(async () => { await browser?.close(); app?.stop(); });

test('Home, Practice and Talks stay interactive through quick tab reversals', async () => {
 for (const device of [desk, phone]) {
   const p = await device.context().newPage();
   try {
     await p.goto('/');
     const nav = p.getByRole('navigation', { name: 'Main' });
     await expect(nav).toBeVisible();
     // Normal locator clicks retry when an overlay swallows input. Check
     // the actual hit targets on every frame, including the end of the fade.
     await nav.evaluate(bar => {
       const links = Array.from(bar.querySelectorAll('a'));
       const start = bar.getBoundingClientRect();
       window.glitches = new Set();
       function inspect() {
         const box = bar.getBoundingClientRect();
         if (box.top !== start.top || box.left !== start.left || box.width !== start.width) {
           window.glitches.add('tab bar shifted');
         }
         for (const a of links) {
           const r = a.getBoundingClientRect();
           if (!a.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))) {
             window.glitches.add('blocked ' + a.textContent);
           }
         }
         const panels = Array.from(document.querySelectorAll('main > div'));
         if (panels.length && panels.every(el => Number(getComputedStyle(el).opacity) < .1)) {
           window.glitches.add('blank frame');
         }
         requestAnimationFrame(inspect);
       }
       inspect();
     });
     for (const name of ['Practice', 'Talks', 'Practice', 'Home', 'Talks']) {
       const tab = nav.getByRole('link', { name, exact: true });
       if (device === phone) await tab.tap();
       else await tab.click();
       await expect(tab).toHaveAttribute('aria-current', 'page');
       await expect(p).toHaveTitle(name === 'Home' ? 'Tong · Speak Spanish' : name + ' · Tong');
     }
     await expect(p.getByRole('heading', { name: 'No talks yet' })).toBeVisible();
     await p.waitForTimeout(400);
     assert.deepEqual(await p.evaluate(() => [...window.glitches]), []);
     await p.emulateMedia({ reducedMotion: 'reduce' });
     await nav.getByRole('link', { name: 'Practice' }).press('Enter');
     await expect(p.getByLabel('Your reply in Spanish')).toBeInViewport();
     assert.equal(await p.locator('main [inert]').count(), 0);
   } finally { await p.close(); }
 }
});

test('touch feedback follows real actions, even with audio off, and remembers the opt-out', async () => {
 const p = await browser.newPage({ baseURL: app.origin, isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } });
 try {
   await p.addInitScript(() => {
     localStorage.setItem('tong.sound', 'off');
     window.pulses = [];
     Object.defineProperty(navigator, 'vibrate', { value(pattern) { window.pulses.push(pattern); return true; } });
   });
   const pulses = () => p.evaluate(() => window.pulses);
   await p.goto('/');
   const nav = p.getByRole('navigation', { name: 'Main' });
   await link(nav, 'Home').tap();
   await link(nav, 'Practice').tap();
   const input = p.getByLabel('Your reply in Spanish');
   await input.fill('prefiero sentarme afuera');
   assert.deepEqual(await pulses(), [8]);
   await button(p, 'Send reply').tap();
   await expect(p.getByText('That works.')).toBeVisible();
   assert.deepEqual(await pulses(), [8, [9, 42, 14]]);
   await link(p, 'You').tap();
   const toggle = p.getByRole('switch', { name: 'Haptic feedback' });
   await toggle.tap();
   await p.reload();
   await expect(toggle).toHaveAttribute('aria-checked', 'false');
   await link(p, 'Talks').tap();
   await expect(p.getByText('No talks yet')).toBeVisible();
   assert.deepEqual(await pulses(), []);
   await p.goto('/demo');
   await button(p, 'Preferences').tap();
   await expect(toggle).toHaveAttribute('aria-checked', 'false');
   await toggle.tap();
   assert.deepEqual(await pulses(), [8]);
 } finally { await p.close(); }
});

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

test('compact practice keeps taps when the keyboard closes', async () => {
 const p = await browser.newPage({baseURL: app.origin, isMobile: true, hasTouch: true, viewport: {width: 320, height: 568}});
 try {
   await p.goto('/practice');
   const input = p.getByLabel('Your reply in Spanish');
   await input.tap();
   await p.setViewportSize({width:320, height:315});
   await input.fill('prefiero sentarme afuera');
   await expect(button(p,'Send reply')).toBeInViewport({ratio:1});
   await button(p,'Send reply').tap();
   await p.setViewportSize({width:320, height:568});
   await expect(button(p, 'Next')).toBeInViewport({ratio:1});
   await button(p,'Next').tap();
   await input.tap(); await p.setViewportSize({width:320, height:315});
   await expect(button(p,'Hint')).toBeInViewport({ratio:1});
   await button(p, 'Hint').tap();
   await p.setViewportSize({width:320, height:568});
   await expect(button(p,'Start it for me')).toBeVisible();
 } finally { await p.close(); }
});

test('demo can be paused and cancelled, respects sound, and does not touch real practice', async () => {
 await phone.goto('/');
 const saved = await phone.evaluate(() => localStorage.getItem('tong-1'));
 await button(phone, 'Toggle sound').tap();
 await link(phone, 'Try a demo').tap();
 await expect(button(phone, 'Toggle sound')).toHaveAttribute('aria-pressed','false');
 await button(phone, 'Pause animation').tap(); await expect(button(phone, 'Resume animation')).toBeVisible();
 await button(phone, 'Cancel').tap();
 await expect(button(phone, 'Find a partner')).toBeFocused();
 await link(phone, 'Exit demo').tap(); await expect(link(phone, 'Try a demo')).toBeVisible();
 await phone.goBack();
 await expect(button(phone, 'Find a partner')).toBeVisible();
 await button(phone, 'Toggle sound').tap();
 await link(phone, 'Exit demo').tap();
 await expect(button(phone, 'Toggle sound')).toHaveAttribute('aria-pressed','true');
 assert.equal(await phone.evaluate(() => localStorage.getItem('tong-1')), saved);
});

test('a direct flight starts audio on one gesture, recovers from suspension and respects mute', async () => {
 const p = await desk.context().newPage();
 try {
   await p.goto('/demo?match');
   const enable = button(p, 'Enable sound');
   const toggle = button(p, 'Toggle sound');
   await expect(enable).toHaveAttribute('aria-pressed', 'false');
   await enable.click();
   await p.waitForFunction(() => window.fxContext?.state === 'running');
   await expect(toggle).toHaveAttribute('aria-pressed', 'true');
   // Measure actual samples after the confirmation click ends. A moving
   // sound icon and a running context alone don't prove the flight is audible.
   await p.evaluate(() => {
     window.meter = window.fxContext.createAnalyser();
     window.fxOutput.connect(window.meter);
   });
   await p.waitForFunction(() => {
     if (window.fxContext.currentTime < .5) return false;
     const pcm = new Float32Array(window.meter.fftSize);
     window.meter.getFloatTimeDomainData(pcm);
     return pcm.some(sample => Math.abs(sample) > .001);
   });
   await p.evaluate(() => window.fxContext.suspend());
   await expect(enable).toBeVisible();
   await p.locator('.cinema').click({ position: { x: 100, y: 160 } });
   await p.waitForFunction(() => window.fxContext.state === 'running');
   await expect(toggle).toHaveAttribute('aria-pressed', 'true');
   await toggle.click();
   await p.goto('/demo?match');
   await expect(toggle).toHaveAttribute('aria-pressed', 'false');
   await p.locator('.cinema').click({ position: { x: 100, y: 160 } });
   assert.equal(await p.evaluate(() => !!window.fxContext), false);
   await toggle.click();
   await p.waitForFunction(() => window.fxContext?.state === 'running');
 } finally { await p.close(); }
});

test('a phone and a desktop meet, get help, and get a recap that feeds practice', async () => {
 // The host invites from the desktop.
 await desk.goto('/'); await link(desk, 'Invite a friend').click();
 await button(desk, 'Continue').click(); await expect(desk.getByRole('alert')).toBeVisible();
 await desk.getByLabel('Your name').fill('Theo'); await desk.getByLabel('I’m 18 or older').check(); await shot(desk, '07-name'); await button(desk, 'Continue').click();
 await expect(desk.getByRole('heading', { name: 'Friday dinner' })).toBeVisible();
 await expect(button(desk, 'Send the link')).toBeVisible(); await shot(desk, '08-booth');
 await desk.getByLabel(/Record our voices/).check(); await expect(button(desk, 'Take your seat')).toBeEnabled(); await shot(desk, '09-before');
 await button(desk, 'Take your seat').click(); await expect(desk.getByText('Save them a seat')).toBeVisible(); await desk.waitForTimeout(600); await shot(desk, '10-waiting');
 const url = desk.url();
 await expect(desk.locator('.wait canvas.active')).toBeVisible();
 await desk.waitForFunction(() => window.effects?.value > 0);
 await button(desk,'Pause animation').click(); await button(desk,'Resume animation').click();
 await desk.evaluate(() => { window.sent = ''; navigator.clipboard.writeText = async value => { window.sent = value; }; });
 await button(desk,'Send the link').click();
 await expect(button(desk,'Copied')).toBeVisible();
 assert.equal(await desk.evaluate(() => window.sent), url);

 // The guest joins from the phone, without agreeing to record yet.
 await phone.goto(url); await expect(phone.getByText('Theo saved you a seat')).toBeVisible(); await shot(phone, '11-guest');
 await phone.getByLabel('Your name').fill('Ana'); await phone.getByLabel('I’m 18 or older').check(); await button(phone, 'Sit down').click();
 await expect(button(phone, 'Take your seat')).toBeEnabled(); await shot(phone, '12-guest-before'); await button(phone, 'Take your seat').click();

 // Each sees moving pictures of the other, and hears them.
 for (const p of [desk, phone]) {
   await p.waitForFunction(() => { const v = document.querySelector('video.them'); return v && !v.classList.contains('off') && v.videoWidth > 0 && v.currentTime > .5; });
   await p.waitForFunction(() => window.effects?.value === 0).catch(async error => {
     console.error(p === desk ? 'Desktop' : 'Phone', await p.evaluate(() => ({
       effects: window.effects?.value,
       context: window.fxContext?.state,
       clock: window.fxContext?.currentTime,
       devices: window.devices?.size,
       audio: window.remoteAudio?.size,
       socket: window.boothSocket?.readyState,
       controls: document.body.innerText.slice(0, 160)
     })));
     throw error;
   });
   await p.waitForFunction(() => [...window.remoteAudio].some(a => a.srcObject?.getAudioTracks().some(t => t.readyState === 'live') && !a.paused && a.currentTime > .5));
 }
 await expect(desk.locator('.wait')).toHaveCount(0);
 await shot(desk, '13-call-desktop'); await shot(phone, '14-call-phone');
 await expect(phone.getByText('Theo would like a recap')).toBeVisible(); await expect(desk.getByText('Recording')).toHaveCount(0);
 await phone.setViewportSize({width:320, height:568});
 await button(phone, /of 3/).click(); await expect(button(phone,'Yes, record')).toHaveCount(0);
 await button(phone, /of 3/).click();
 // Reading about privacy opens beside the call and answers nothing.
 const [about] = await Promise.all([phone.context().waitForEvent('page'), link(phone, /Who handles it/).tap()]);
 await expect(about.getByRole('heading', { name: 'Your privacy' })).toBeVisible(); await about.close();
 await expect(button(phone, 'Yes, record')).toBeVisible(); await expect(button(desk, 'Recording')).toHaveCount(0);
 await button(phone, 'No thanks').tap();
 await expect(button(phone, 'Recap off')).toBeVisible();
 await expect(button(desk, 'Recording')).toHaveCount(0);
 await button(phone, 'Recap off').tap(); await shot(phone, '14b-consent');
 await button(phone, 'Yes, record').tap();
 await phone.setViewportSize({width:390, height:844}); await expect(button(desk, 'Recording')).toBeVisible(); await expect(button(phone, 'Recording')).toBeVisible();

 // A stale server yes cannot override a stop while the socket was disconnected.
 await phone.waitForFunction(() => window.recorders > 0);
 const count = await phone.evaluate(() => { window.boothSocket.close(); return window.recorders; });
 await button(phone, 'Recording').click();
 await expect(button(phone, 'Recap off')).toBeVisible();
 await expect(button(desk, 'Recording')).toHaveCount(0);
 assert.equal(await phone.evaluate(() => window.recorders), count);
 await button(phone, 'Recap off').click(); await button(phone, 'Yes, record').click();
 await expect(button(desk, 'Recording')).toBeVisible();
 await phone.waitForFunction(n => window.recorders > n, count);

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
 await phone.waitForFunction(() => document.querySelector('video.them')?.currentTime > .5); await expect(phone.locator('.wait')).toHaveCount(0);
 await phone.waitForFunction(() => window.effects?.value === 0);
 await phone.waitForTimeout(4500);

 // The recap: one slip the tutor found, plus the help request.
 app.ai.hear = b => (b.length > 32_000 ? say('Sí, soy de acuerdo.', 3) : []);
 app.ai.tutor = () => ({ fixes: [{ quote: 'soy de acuerdo', better: 'Estoy de acuerdo.', better_en: 'I agree.', why: 'Agreeing uses estar in Spanish.', goal: 'Say you agree', hint: 'Think about ser and estar.', other_ways: [] }] });
 // A failed block must be visible and retryable, even with a slow network.
 await desk.route('**/api/calls/*/report', route => route.fulfill({ status: 503, json: { message: 'Try the block again.' } }), { times: 1 });
 await button(desk, 'Report or block').click(); await button(desk, 'Just block').click();
 await expect(desk.getByRole('dialog').getByRole('alert')).toHaveText('Try the block again.');
 await button(desk, 'Go back').click();

 // Release local hardware even when the end request is still in flight.
 const gate = Promise.withResolvers();
 await desk.route('**/api/calls/*/end', async route => { await gate.promise; await route.continue(); }, { times: 1 });
 const liveDevices = () => desk.evaluate(() => [...window.devices].filter(t => t.readyState === 'live').length);
 assert.ok(await liveDevices() >= 2);
 await button(desk, 'Leave call').click();
 try {
   await expect(desk.getByText('Closing your booth…')).toBeVisible();
   await expect.poll(liveDevices, { timeout: 1200 }).toBe(0);
 } finally { gate.resolve(); }
 await expect(phone).toHaveURL(/\/talks\//); await expect(phone.getByRole('heading', { name: /moments worth another look/ })).toBeVisible();
 await phone.waitForTimeout(700); await shot(phone, '19-recap-phone');
 await expect(desk.getByRole('heading', { name: /worth another look/ })).toBeVisible(); await desk.waitForTimeout(700); await shot(desk, '20-recap-desktop');
 for (const p of [desk, phone]) await p.waitForFunction(() => window.effects?.value > 0);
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
