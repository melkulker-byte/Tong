// Finding a partner, from Home to the same booth, in two real Chrome browsers.
// Needs Chrome, the database, a built server and `npm run build`. Without LiveKit the booth opens but the voices don't connect.
// SHOTS=folder saves a picture of every screen.
import { after, afterEach, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, expect } from '@playwright/test';
import { start } from '../../tests/server.mjs';

const CODE = 'abcdefgh12345678';
let app, browser;
const errors = [];
const sizes = { desktop: { viewport: { width: 1280, height: 800 } }, phone: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } };
const button = (p, name) => p.getByRole('button', { name });
const link = (p, name) => p.getByRole('link', { name });
const title = (p, name) => p.getByRole('heading', { level: 1, name });
const shot = async (p, name) => {
 if (!process.env.SHOTS) return;
 await p.waitForTimeout(500);
 await p.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
};

before(async () => {
 app = await start(8094, 'tong_partner', { SIGN_UPS_PER_HOUR: '100', MATCHING: 'testers', MATCHING_CODE: CODE });
 browser = await chromium.launch({ channel: 'chrome', args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
});
// Nobody from one test is still in line for the next.
afterEach(async () => { for (const c of browser.contexts()) await c.close(); });
after(async () => { await browser?.close(); app?.stop(); });

async function open(size = 'desktop', mic = true) {
 const c = await browser.newContext({ baseURL: app.origin, permissions: ['microphone'], ...sizes[size] });
 await c.addInitScript(mic => {
   window.asked = []; window.tracks = [];
   if (!navigator.mediaDevices) return;
   const capture = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
   navigator.mediaDevices.getUserMedia = async constraints => {
     window.asked.push(Object.keys(constraints).filter(k => constraints[k]).join());
     if (!mic) throw new DOMException('Permission denied', 'NotAllowedError');
     const stream = await capture(constraints);
     window.tracks.push(...stream.getTracks());
     return stream;
   };
 }, mic);
 const p = await c.newPage();
 p.setDefaultTimeout(10_000);
 p.on('pageerror', e => errors.push(e.message));
 return p;
}
/** A tester who has used Tong before, on Home. */
async function tester(name, ...how) {
 const p = await open(...how);
 await p.goto('/');
 await p.evaluate(async name => {
   const r = await fetch('/api/players', { method: 'POST', body: JSON.stringify({ name, adult: true, tz: 0 }), headers: { 'content-type': 'application/json' } });
   localStorage.setItem('tong-1', JSON.stringify({ me: { ...(await r.json()), streak: 0, week: [], spoken_ms: 0 } }));
 }, name);
 await p.goto(`/partner#${CODE}`);
 await expect(link(p, 'Find a partner')).toBeVisible();
 return p;
}
const waiting = p => expect(title(p, 'Looking for a partner')).toBeVisible();

test('without the private link there’s no button, and the page just goes home', async () => {
 const p = await open();
 await p.goto('/'); await expect(link(p, 'Invite a friend')).toBeVisible();
 await p.waitForLoadState('networkidle');
 await expect(link(p, 'Find a partner')).toHaveCount(0); await expect(p.getByText(/soon/i)).toHaveCount(0); await shot(p, 'home-off');
 await p.goto('/partner'); await expect(title(p, 'There’s a seat free')).toBeVisible();
 await p.goto('/partner#wrongwrongwrong1');
 await expect(p.getByRole('alert')).toContainText('This link doesn’t work'); await shot(p, 'bad-link');
 assert.equal(new URL(p.url()).hash, '');
});

for (const size of ['desktop', 'phone']) test(`on a ${size}, the private link puts both ways to call side by side`, async () => {
 const p = await open(size), asked = [];
 p.on('request', r => asked.push(r.url()));
 await p.goto(`/partner#${CODE}`);
 const both = [link(p, 'Find a partner'), link(p, 'Invite a friend')];
 for (const l of both) await expect(l).toBeInViewport({ ratio: 1 });
 const [a, b] = await Promise.all(both.map(l => l.boundingBox()));
 assert.deepEqual([a.y, a.height, Math.round(a.width)], [b.y, b.height, Math.round(b.width)]);
 await shot(p, `home-${size}`);
 // The code leaves no trace in the address, its history or anything a script can read.
 assert.ok(!p.url().includes(CODE) && !asked.some(u => u.includes(CODE)));
 assert.equal(await p.evaluate(() => document.cookie + JSON.stringify({ ...localStorage, ...sessionStorage })).then(s => s.includes(CODE) || s.includes('tong_tester')), false);
 await p.goBack().catch(() => {}); assert.ok(!p.url().includes(CODE));
});

test('two people go from Home to the same booth', async () => {
 const a = await open('phone'), b = await tester('Theo');
 await a.goto(`/partner#${CODE}`); await link(a, 'Find a partner').tap();
 // The first time, a name and 18+ come first.
 await a.getByLabel('Your name').fill('Ana'); await button(a, 'Continue').tap();
 await expect(a.getByRole('alert')).toHaveText('Calls are for people 18 and older.');
 await a.getByLabel('I’m 18 or older').check(); await shot(a, 'first-time'); await button(a, 'Continue').tap();
 await waiting(a); await shot(a, 'waiting-phone');
 assert.deepEqual(await a.evaluate(() => [window.asked, window.tracks.map(t => t.readyState)]), [['audio'], ['ended']], 'the microphone is off while you wait');
 await link(b, 'Find a partner').click();

 await expect(title(a, 'Meet Theo')).toBeFocused(); await expect(title(b, 'Meet Ana')).toBeFocused();
 await expect(a.getByText('Friday dinner')).toBeVisible(); await expect(b.getByText('Friday dinner')).toBeVisible();
 await shot(a, 'meet-phone'); await shot(b, 'meet-desktop');
 // The name is only focused once, so a keyboard can get to the buttons.
 await button(b, 'Sit down').focus(); await b.waitForTimeout(600); await expect(button(b, 'Sit down')).toBeFocused();
 await button(a, 'Sit down').tap(); await expect(title(a, 'Waiting for Theo')).toBeVisible(); await shot(a, 'meet-sat');
 await expect(title(b, 'Meet Ana')).toBeVisible();
 await button(b, 'Sit down').press('Enter');
 await a.waitForURL(/\/booth\//); await b.waitForURL(/\/booth\//);
 assert.equal(a.url(), b.url());
 for (const [p, other] of [[a, 'Theo'], [b, 'Ana']]) {
   await expect(title(p, 'Friday dinner')).toBeVisible(); await expect(p.getByText(`With ${other}.`)).toBeVisible();
   for (const gone of ['Send the link', 'Change the conversation', /camera/i]) await expect(button(p, gone)).toHaveCount(0);
   assert.deepEqual(await p.evaluate(() => window.asked), ['audio', 'audio'], 'never the camera');
 }
 // Someone else with the address finds nothing.
 const c = await tester('Sam'); await c.goto(a.url()); await expect(title(c, 'This booth is closed')).toBeVisible();
 // Walking away before the call lets the other person go back to the front of the line.
 await link(b, 'Go home').click(); await expect(title(b, 'There’s a seat free')).toBeVisible();
 await expect(title(a, 'This booth is closed')).toBeVisible();
 await expect(a.getByText('The call has ended, or Theo didn’t make it.')).toBeVisible();
 await shot(a, 'closed');
});

test('skipping puts the other person next, and says nothing about why', async () => {
 const a = await tester('Ana'), b = await tester('Theo', 'phone');
 await link(a, 'Find a partner').click(); await waiting(a);
 await link(b, 'Find a partner').tap(); await expect(title(b, 'Meet Ana')).toBeVisible();
 await button(b, 'Skip').tap();
 await waiting(b); await expect(title(a, 'You’re next in line')).toBeVisible(); await shot(a, 'next-in-line');
 await button(a, 'Stop looking').click(); await expect(title(a, 'There’s a seat free')).toBeVisible();
 await button(b, 'Stop looking').tap();
});

test('after half a minute you can do something else, and the search goes on', async () => {
 const a = await tester('Ana', 'phone'), b = await tester('Theo');
 await a.clock.install();
 await link(a, 'Find a partner').tap(); await waiting(a);
 await expect(link(a, 'Practice')).toHaveCount(0);
 await a.clock.fastForward(31_000);
 await expect(a.getByText(/^0:3\d$/)).toBeVisible(); await shot(a, 'waiting-long');
 await link(a, 'Practice').tap();
 const search = a.getByRole('complementary', { name: 'Your search for a partner' });
 await expect(search).toContainText(/Looking for a partner0:3\d/); await shot(a, 'practice-searching');
 await a.goto('/'); await expect(search).toHaveCount(0);

 // A link to a friend, from the booth it opens. Someone to meet brings you straight back.
 await link(a, 'Find a partner').tap(); await waiting(a); await a.clock.fastForward(31_000);
 await link(a, 'Invite a friend').tap(); await expect(button(a, 'Send the link')).toBeVisible();
 await expect(search).toBeVisible(); await expect(button(a, 'Go home').or(link(a, 'Go home'))).toBeVisible(); await shot(a, 'invite-searching');
 await link(b, 'Find a partner').click();
 await expect(title(a, 'Meet Theo')).toBeFocused();
 await a.context().setOffline(true);
 await a.evaluate(() => dispatchEvent(new Event('offline')));
 await expect(a.getByRole('alert')).toContainText('Your connection dropped'); await shot(a, 'dropped');
 await expect(title(b, 'You’re next in line')).toBeVisible();
});

test('without a microphone nobody is made to wait for you', async () => {
 const p = await tester('Ana', 'phone', false), b = await tester('Theo');
 await link(p, 'Find a partner').tap();
 await expect(p.getByRole('alert')).toContainText('blocking the microphone'); await shot(p, 'no-microphone');
 await link(b, 'Find a partner').click(); await waiting(b); await b.waitForTimeout(300); await waiting(b);
});

test('nothing broke quietly', () => assert.deepEqual(errors, []));
