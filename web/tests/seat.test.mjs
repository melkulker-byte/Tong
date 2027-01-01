// Saving a seat on a recap, and the card it puts on the partner's Home, in real Chrome browsers. The talk before it is played by the API.
// Needs Chrome, the database, a built server and `npm run build`. Calls themselves are in call.test.mjs, so no LiveKit.
// SHOTS=folder saves a picture of every screen.
import { after, afterEach, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, expect } from '@playwright/test';
import { start } from '../../tests/server.mjs';

const LONG = 'Maximiliana-Guadalupe Sz';
let app, browser;
const errors = [];
const sizes = { desktop: { viewport: { width: 1280, height: 800 } }, phone: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, small: { viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true } };
const button = (p, name) => p.getByRole('button', { name });
const link = (p, name) => p.getByRole('link', { name });
const title = (p, name) => p.getByRole('heading', { level: 1, name });
const card = (p, name) => p.getByRole('region', { name: `${name} saved you a seat` });
const shot = async (p, name) => {
 if (!process.env.SHOTS) return;
 await p.waitForTimeout(500);
 await p.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
};

before(async () => {
 app = await start(8092, 'tong_seat', { SIGN_UPS_PER_HOUR: '100', MATCHING: 'on' });
 browser = await chromium.launch({ channel: 'chrome', args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
});
afterEach(async () => { for (const c of browser.contexts()) await c.close(); });
after(async () => { await browser?.close(); app?.stop(); });

const api = (p, method, path, body) => p.evaluate(async ([method, path, body]) => {
 const r = await fetch('/api' + path, { method, ...(body && { body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }) });
 return { status: r.status, data: await r.json().catch(() => null) };
}, [method, path, body]);
/** Someone who has used Tong before, on Home. */
async function known(name, size = 'phone') {
 const c = await browser.newContext({ baseURL: app.origin, permissions: ['camera', 'microphone'], ...sizes[size] });
 await c.addInitScript(() => {
   window.sent = []; window.asked = [];
   Object.defineProperty(navigator, 'share', { value: async data => { window.sent.push(data.url); } });
   navigator.clipboard.writeText = async text => { window.sent.push(text); };
   const capture = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
   navigator.mediaDevices.getUserMedia = constraints => { window.asked.push(Object.keys(constraints).filter(k => constraints[k]).join()); return capture(constraints); };
 });
 const p = await c.newPage();
 p.setDefaultTimeout(10_000);
 p.on('pageerror', e => errors.push(e.message));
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
/** A finished talk. With `stuck` both asked for help, so their recaps have a moment in them. */
async function talked(a, b, { strangers = false, stuck = false } = {}) {
 const { data: { code } } = await api(a, 'POST', '/calls', { mission_id: 'friday-dinner' });
 const { data: { call_id } } = await api(a, 'POST', `/calls/${code}/join`);
 await sit(b, code);
 if (strangers) app.sql(`UPDATE calls SET matched = true WHERE code = '${code}'`);
 await sit(a, code);
 await expect.poll(() => app.sql(`SELECT started_at IS NOT NULL FROM calls WHERE code = '${code}'`)).toBe('t');
 if (stuck) for (const p of [a, b]) assert.equal((await api(p, 'POST', `/calls/${code}/help`)).status, 200);
 await api(a, 'POST', `/calls/${code}/end`);
 await expect.poll(async () => (await api(a, 'GET', `/recaps/${call_id}`)).data.status).toBe('help_only');
 return call_id;
}
const save = async (p, talk) => { const r = await api(p, 'POST', `/recaps/${talk}/again`, {}); assert.equal(r.status, 200); return r.data.code; };
/** Nothing sticks out of the page, and a finger can reach all of these. */
async function fits(p, ...targets) {
 assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, 'nothing is wider than the screen');
 for (const t of targets) { await t.scrollIntoViewIfNeeded(); await expect(t).toBeInViewport({ ratio: 1 }); assert.ok((await t.boundingBox()).height >= 44); }
}

for (const size of ['phone', 'desktop', 'small']) test(`on a ${size}, save a seat on the recap and find it on Home`, async () => {
 const [a, b] = [await known(LONG, size), await known('Theo', size)], id = await talked(a, b, { stuck: size === 'phone' });
 await a.goto(`/talks/${id}`); await shot(a, `recap-before-${size}`);
 await button(a, 'Save them a seat').click();
 await expect(a.getByText('Theo will see this next time they open Tong. Want to tell them now?')).toBeVisible();
 await expect(a.getByText('Weekend trip with Theo')).toBeVisible();
 await fits(a, button(a, 'Send the link'), link(a, 'Go to the booth')); await shot(a, `recap-saved-${size}`);
 await button(a, 'Send the link').click();
 const url = new URL(await link(a, 'Go to the booth').getAttribute('href'), a.url()).href;
 await expect.poll(() => a.evaluate(() => window.sent)).toEqual([url]);
 await a.reload(); await expect(link(a, 'Go to the booth')).toBeVisible(); await expect(button(a, 'Save them a seat')).toHaveCount(0);

 await b.goto('/'); const seat = card(b, LONG);
 await expect(seat).toContainText('Weekend trip'); await shot(b, `home-${size}`);
 await fits(b, ...['Not now', 'Block'].map(n => button(seat, n)), link(seat, 'Sit down'), link(b, 'Invite a friend'), link(b, 'Try a demo'));
 await link(seat, 'Sit down').focus(); await b.keyboard.press('Enter');
 await expect(title(b, 'Weekend trip')).toBeVisible(); assert.equal(b.url(), url);
 await expect(b.getByText(`${LONG} isn’t here yet. You can sit down and wait.`)).toBeVisible();
 await expect(b.getByLabel(/Record our voices/)).not.toBeChecked();
 await expect(button(b, 'Take your seat')).toBeEnabled(); await shot(b, `booth-partner-${size}`);
 // Just looking in doesn't use up the seat.
 await link(b, 'Go home').click(); await expect(seat).toBeVisible();
});

test('the partner finds it on their recap too, and a long name fits there', async () => {
 const [a, b] = [await known('Theo'), await known(LONG)], id = await talked(a, b); await save(b, id);
 await a.goto(`/talks/${id}`); await expect(a.getByText(`${LONG} saved you a seat`)).toBeVisible(); await fits(a, link(a, 'Sit down')); await shot(a, 'recap-theirs');
 const back = await talked(a, await known(LONG)); await save(a, back);
 await a.goto(`/talks/${back}`); await expect(a.getByText(`Weekend trip with ${LONG}`)).toBeVisible(); await fits(a, button(a, 'Send the link')); await shot(a, 'recap-long');
});

test('“Not now” takes the card away, and the next seat takes its place', async () => {
 const [a, b, c] = [await known('Ana'), await known('Theo'), await known('Sam')];
 await save(a, await talked(a, b)); const talk = await talked(c, b); await save(c, talk);
 await b.goto('/'); await expect(card(b, 'Ana')).toBeVisible(); await expect(card(b, 'Sam')).toHaveCount(0);
 await b.route('**/api/calls/*/end', r => r.fulfill({ status: 503, json: { message: 'Try that again.' } }), { times: 1 });
 await button(b, 'Not now').tap(); await expect(card(b, 'Ana').getByRole('alert')).toHaveText('Try that again.');
 await button(b, 'Not now').tap(); await expect(card(b, 'Ana')).toHaveCount(0); await expect(card(b, 'Sam')).toBeVisible();
 // Blocking asks first, because it's for good.
 await button(b, 'Block').tap(); await expect(b.getByText('Block Sam?')).toBeVisible(); await shot(b, 'home-block');
 await button(b, 'Go back').tap(); await expect(link(b, 'Sit down')).toBeVisible();
 await button(b, 'Block').tap(); await expect(b.getByText('Block Sam?')).toBeVisible(); await button(b, 'Block').tap(); await expect(card(b, 'Sam')).toHaveCount(0);
 assert.equal(app.sql('SELECT count(*) FROM blocks'), '1');
 // Sam hears what anyone hears about a partner who deleted their data.
 await c.goto(`/talks/${talk}`); await button(c, 'Save them a seat').tap();
 await expect(c.getByRole('alert')).toHaveText('You can’t save them a seat anymore.'); await shot(c, 'recap-refused');
});

test('without signal there’s no card to tap', async () => {
 const [a, b] = [await known('Ana'), await known('Theo')]; await save(a, await talked(a, b));
 await b.goto('/'); await expect(card(b, 'Ana')).toBeVisible();
 await b.evaluate(() => navigator.serviceWorker.ready);
 await b.context().setOffline(true); await expect(card(b, 'Ana')).toHaveCount(0); await expect(link(b, 'Invite a friend')).toBeVisible();
 await b.reload(); await expect(title(b, 'There’s a seat free')).toBeVisible(); await b.waitForTimeout(500); await expect(card(b, 'Ana')).toHaveCount(0);
 await b.context().setOffline(false); await expect(card(b, 'Ana')).toBeVisible();
});

test('anyone else with the link hears that the seat is taken', async () => {
 const [a, b, c] = [await known('Ana'), await known('Theo'), await known('Sam')], code = await save(a, await talked(a, b));
 await c.goto(`/booth/${code}`); await expect(title(c, 'This seat is taken')).toBeVisible(); await expect(c.getByText('Ana')).toHaveCount(0); await shot(c, 'booth-taken');
 // The host can still change the conversation, and hears when the seat is turned down.
 await a.goto(`/booth/${code}`); await expect(a.getByText('This seat is saved for Theo.')).toBeVisible(); await shot(a, 'booth-host');
 await button(a, 'Change the conversation').tap(); await button(a, /Movie night/).tap(); await expect(title(a, 'Movie night')).toBeVisible();
 await b.goto('/'); await expect(card(b, 'Ana')).toContainText('Movie night'); await button(b, 'Not now').tap();
 await expect(title(a, 'This booth is closed')).toBeVisible(); await expect(a.getByText('The call has ended, or the seat isn’t saved anymore.')).toBeVisible();
});

test('strangers save a seat only after two yeses, by voice and without a link', async () => {
 const [a, b] = [await known('Ana'), await known(LONG)], id = await talked(a, b, { strangers: true, stuck: true });
 await a.goto(`/talks/${id}`); await button(a, 'Yes').tap(); await expect(a.getByText('You said yes')).toBeVisible(); await expect(button(a, 'Save them a seat')).toHaveCount(0);
 await api(b, 'PUT', `/recaps/${id}/again`, { yes: true });
 await expect(a.getByText('You both want to talk again')).toBeVisible({ timeout: 10_000 }); await shot(a, 'strangers-both');
 await button(a, 'Save them a seat').tap();
 await expect(a.getByText(`${LONG} will see this next time they open Tong.`, { exact: true })).toBeVisible(); await expect(button(a, 'Send the link')).toHaveCount(0);
 await fits(a, link(a, 'Go to the booth')); await shot(a, 'strangers-saved');
 await link(a, 'Go to the booth').tap(); await expect(a.getByText(`This seat is saved for ${LONG}.`)).toBeVisible();
 await b.goto('/'); await expect(card(b, 'Ana')).toContainText('voice only'); await shot(b, 'strangers-home'); await link(card(b, 'Ana'), 'Sit down').tap();
 for (const p of [a, b]) {
   await expect(button(p, 'Take your seat')).toBeEnabled();
   await expect(p.getByText('Voice only')).toBeVisible(); await expect(button(p, /camera/i)).toHaveCount(0); await expect(button(p, 'Send the link')).toHaveCount(0);
   assert.ok((await p.evaluate(() => window.asked)).every(x => x === 'audio'), 'never the camera');
 }
 await shot(a, 'strangers-booth');
 // Walking away leaves the seat where it was.
 await link(a, 'Go home').tap(); await link(b, 'Go home').tap(); await expect(card(b, 'Ana')).toBeVisible();
});

test('nothing broke quietly', () => assert.deepEqual(errors, []));
