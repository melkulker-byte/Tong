// Inviting a friend, from Home to a sent link, in a real Chrome browser. The friend is mostly played by the API.
// Needs Chrome, the database, a built server and `npm run build`. Calls themselves are in call.test.mjs, so no LiveKit.
// SHOTS=folder saves a picture of every screen.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, expect } from '@playwright/test';
import { start } from '../../tests/server.mjs';

const PORT = 8096;
let app, browser;
const errors = [];
const sizes = { desktop: { viewport: { width: 1280, height: 800 } }, phone: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } };
const button = (p, name) => p.getByRole('button', { name });
const link = (p, name) => p.getByRole('link', { name });
const title = (p, name) => p.getByRole('heading', { level: 1, name });
const shot = async (p, name) => {
 if (!process.env.SHOTS) return;
 await p.waitForTimeout(400);
 await p.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
};

before(async () => {
 app = await start(PORT, 'tong_invite', { SIGN_UPS_PER_HOUR: '100' });
 browser = await chromium.launch({ channel: 'chrome', args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
});
after(async () => { await browser?.close(); app?.stop(); });

/** Opens the app. `devices` says what the browser answers about the camera and microphone: 'allowed', 'asking' or 'blocked'. */
async function open(size = 'desktop', devices = 'asking') {
 const c = await browser.newContext({ baseURL: app.origin, permissions: devices === 'allowed' ? ['camera', 'microphone'] : [], ...sizes[size] });
 await c.addInitScript(devices => {
   window.sent = [];
   Object.defineProperty(navigator, 'share', { value: async data => { window.sent.push(data.url); } });
   navigator.clipboard.writeText = async text => { window.sent.push(text); };
   window.asked = 0; window.tracks = [];
   const capture = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
   // 'asking' never gets an answer, like a question nobody has tapped yet.
   navigator.mediaDevices.getUserMedia = async constraints => {
     window.asked++;
     if (devices === 'asking') return new Promise(() => {});
     if (devices === 'blocked') throw new DOMException('Permission denied', 'NotAllowedError');
     const stream = await capture(constraints);
     window.tracks.push(...stream.getTracks());
     return stream;
   };
 }, devices);
 const p = await c.newPage();
 p.setDefaultTimeout(10_000);
 p.on('pageerror', e => errors.push(e.message));
 return p;
}
const api = (p, method, path, body) => p.evaluate(async ([method, path, body]) => {
 const r = await fetch('/api' + path, { method, ...(body && { body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }) });
 return { status: r.status, data: await r.json().catch(() => null) };
}, [method, path, body]);
/** Someone who has used Tong before. */
async function known(name, ...how) {
 const p = await open(...how);
 await p.goto('/');
 const { data } = await api(p, 'POST', '/players', { name, adult: true, tz: 0 });
 await p.evaluate(me => localStorage.setItem('tong-1', JSON.stringify({ me: { ...me, streak: 0, week: [], spoken_ms: 0 } })), data);
 await p.reload();
 return p;
}
/** Takes a seat through the API, as a second device would. */
async function sit(p, code) {
 assert.equal((await api(p, 'POST', `/calls/${code}/join`)).status, 200);
 await p.evaluate(code => new Promise(ok => { window.seat = new WebSocket(`${location.origin.replace('http', 'ws')}/api/calls/${code}/live`); window.seat.onopen = ok; }), code);
}
const code = p => new URL(p.url()).pathname.split('/')[2];
const tap = (p, size, target) => (size === 'phone' ? target.tap() : target.click());

for (const size of ['desktop', 'phone']) test(`on a ${size}, two taps take you from Home to a sent link`, async () => {
 const p = await known('Ana', size);
 await tap(p, size, link(p, 'Invite a friend'));
 await expect(title(p, 'Friday dinner')).toBeVisible();
 await expect(button(p, 'Send the link')).toBeInViewport({ ratio: 1 });
 await expect(button(p, 'Take your seat')).toBeInViewport({ ratio: 1 });
 assert.equal(await p.evaluate(() => window.asked), 0, 'no permission question in front of the link');
 await shot(p, `invite-${size}`);
 await tap(p, size, button(p, 'Send the link'));
 await expect(button(p, size === 'phone' ? 'Shared' : 'Copied')).toBeVisible();
 assert.deepEqual(await p.evaluate(() => window.sent), [p.url()]);
 assert.equal((await api(p, 'GET', `/calls/${code(p)}`)).data.open, true);
 // Now it asks, and the link still works before there's an answer.
 await expect(p.getByText('Checking devices')).toBeVisible();
 await expect(button(p, 'Take your seat')).toBeDisabled();
 await tap(p, size, button(p, /Send the link|Shared|Copied/));
 await expect.poll(() => p.evaluate(() => window.sent.length)).toBe(2);

 // Back goes home, and inviting again is the same booth.
 const url = p.url();
 await p.goBack(); await expect(title(p, 'There’s a seat free')).toBeVisible();
 await tap(p, size, link(p, 'Invite a friend'));
 await expect(title(p, 'Friday dinner')).toBeVisible();
 assert.equal(p.url(), url);
});

test('the first time, you give a name and say you’re 18 first', async () => {
 const p = await open('phone', 'blocked');
 await p.goto('/'); await link(p, 'Invite a friend').tap();
 await p.getByLabel('Your name').fill('Theo'); await button(p, 'Continue').tap();
 await expect(p.getByRole('alert')).toHaveText('Calls are for people 18 and older.');
 await p.getByLabel('I’m 18 or older').check(); await button(p, 'Continue').tap();
 await expect(title(p, 'Friday dinner')).toBeVisible();
 // Saying no to the camera doesn't stop you from sending the link.
 await button(p, 'Check your camera').tap();
 await expect(p.getByRole('alert')).toContainText('blocking the microphone');
 await shot(p, 'invite-blocked');
 await button(p, 'Send the link').tap(); await expect(button(p, 'Shared')).toBeVisible();
});

test('a browser that can’t copy shows the link instead', async () => {
 const p = await known('Ana');
 await p.goto('/invite'); await expect(button(p, 'Send the link')).toBeVisible();
 await p.evaluate(() => { navigator.clipboard.writeText = async () => { throw new Error('no'); }; });
 await button(p, 'Send the link').click();
 await expect(p.getByLabel('Copy this invite link')).toHaveValue(p.url()); await expect(p.getByLabel('Copy this invite link')).toBeFocused();
 await shot(p, 'invite-manual');
});

test('the host changes the conversation, both see it, and a friend sitting down locks it', async () => {
 const host = await known('Ana', 'desktop', 'allowed'), friend = await open('phone', 'allowed');
 await link(host, 'Invite a friend').click();
 await expect(button(host, 'Take your seat')).toBeEnabled();
 await friend.goto(host.url());
 await expect(title(friend, 'Ana saved you a seat')).toBeVisible();
 await expect(friend.getByText('Ana isn’t here yet, but you can sit down and wait.')).toBeVisible(); await shot(friend, 'friend-first');
 await friend.getByLabel('Your name').fill('Theo'); await friend.getByLabel('I’m 18 or older').check(); await button(friend, 'Sit down').tap();
 await expect(title(friend, 'Friday dinner')).toBeVisible();
 await expect(friend.getByText('Ana isn’t here yet. You can sit down and wait.')).toBeVisible();
 await expect(button(friend, 'Take your seat')).toBeEnabled(); await shot(friend, 'friend-waiting');
 for (const name of ['Change the conversation', 'Send the link']) await expect(button(friend, name)).toHaveCount(0);

 // By keyboard, and the focus doesn't get lost with the list.
 const change = button(host, 'Change the conversation');
 await change.press('Enter'); await expect(change).toHaveAttribute('aria-expanded', 'true'); await shot(host, 'invite-changing');
 await button(host, /Movie night/).press('Enter');
 await expect(title(host, 'Movie night')).toBeVisible(); await expect(change).toBeFocused();
 await expect(button(host, /Friday dinner/)).toHaveCount(0);
 await expect(title(friend, 'Movie night')).toBeVisible();

 await sit(friend, code(host));
 await expect(host.getByText('Theo is here.')).toBeVisible();
 for (const gone of [change, button(host, 'Send the link')]) await expect(gone).toHaveCount(0);
 await expect(button(host, 'Take your seat')).toBeEnabled(); await shot(host, 'invite-friend-here');
 await sit(host, code(host));
 await expect(friend.getByText('Ana is here.')).toBeVisible();
});

test('a booth that closes while you wait says so and lets go of the camera', async () => {
 const p = await known('Ana', 'desktop', 'allowed');
 await p.goto('/invite'); await expect(button(p, 'Take your seat')).toBeEnabled();
 await api(p, 'POST', `/calls/${code(p)}/end`);
 await expect(title(p, 'This booth is closed')).toBeVisible();
 assert.deepEqual(await p.evaluate(() => window.tracks.map(t => t.readyState)), ['ended', 'ended']);
 const url = p.url();
 await link(p, 'Invite a friend').click(); await expect(title(p, 'Friday dinner')).toBeVisible();
 assert.notEqual(p.url(), url);
});

test('when there’s no booth, you can try again', async () => {
 const p = await known('Ana');
 await p.route('**/api/calls', r => r.fulfill({ status: 429, json: { message: 'That’s a lot of invites for one day. Try again tomorrow.' } }), { times: 1 });
 await link(p, 'Invite a friend').click();
 await expect(p.getByRole('alert')).toContainText('Try again tomorrow'); await shot(p, 'invite-limit');
 await button(p, 'Try again').click(); await expect(title(p, 'Friday dinner')).toBeVisible();
});

test('nothing broke quietly', () => assert.deepEqual(errors, []));
