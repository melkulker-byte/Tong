// The one card on Home: a saved seat, a recap or a moment, in real Chrome browsers. The talk before it is played by the API.
// Needs Chrome, the database, a built server and `npm run build`. The order itself is in next.test.mjs.
// SHOTS=folder saves a picture of every screen.
import { after, afterEach, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, expect } from '@playwright/test';
import { start } from '../../tests/server.mjs';

const MINUTE = 60_000, DAY = 24 * 60 * MINUTE;
let app, browser;
const errors = [];
const sizes = { desktop: { viewport: { width: 1280, height: 800 } }, phone: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, small: { viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true } };
const button = (p, name) => p.getByRole('button', { name });
const link = (p, name) => p.getByRole('link', { name });
const region = (p, name) => p.getByRole('region', { name });
const cards = p => p.locator('.panel section');
const recapOf = (p, name) => region(p, `Your recap with ${name} is ready`);
const moment = p => region(p, 'Go back to that moment');
const week = (p, name) => region(p, 'Your week').getByRole('link', { name: `Your talk with ${name}` });
const shot = async (p, name) => {
 if (!process.env.SHOTS) return;
 await p.waitForTimeout(500);
 await p.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
};

before(async () => {
 app = await start(8096, 'tong_home', { SIGN_UPS_PER_HOUR: '100', MATCHING: 'on' });
 browser = await chromium.launch({ channel: 'chrome' });
});
afterEach(async () => { for (const c of browser.contexts()) await c.close(); });
after(async () => { await browser?.close(); app?.stop(); });

const api = (p, method, path, body) => p.evaluate(async ([method, path, body]) => {
 const r = await fetch('/api' + path, { method, ...(body && { body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }) });
 return { status: r.status, data: await r.json().catch(() => null) };
}, [method, path, body]);
/** Someone who has used Tong before, on Home. */
async function known(name, size = 'phone') {
 const c = await browser.newContext({ baseURL: app.origin, ...sizes[size] }), p = await c.newPage();
 p.setDefaultTimeout(10_000);
 p.on('pageerror', e => errors.push(e.message));
 await p.goto('/');
 const { data } = await api(p, 'POST', '/players', { name, adult: true, tz: 0 });
 await p.evaluate(me => localStorage.setItem('tong-1', JSON.stringify({ me: { ...me, streak: 0, week: [], spoken_ms: 0 } })), data);
 await p.reload();
 return p;
}
/** A finished talk in which both asked for help, so each has a recap and a moment that's due in ten minutes. */
async function talked(a, b) {
 const { data: { code } } = await api(a, 'POST', '/calls', { mission_id: 'friday-dinner' });
 const { data: { call_id } } = await api(a, 'POST', `/calls/${code}/join`);
 for (const p of [b, a]) {
  assert.equal((await api(p, 'POST', `/calls/${code}/join`)).status, 200);
  await p.evaluate(code => new Promise(ok => { window.seat = new WebSocket(`${location.origin.replace('http', 'ws')}/api/calls/${code}/live`); window.seat.onopen = ok; }), code);
 }
 await expect.poll(() => app.sql(`SELECT started_at IS NOT NULL FROM calls WHERE code = '${code}'`)).toBe('t');
 for (const p of [a, b]) assert.equal((await api(p, 'POST', `/calls/${code}/help`)).status, 200);
 await api(a, 'POST', `/calls/${code}/end`);
 await expect.poll(async () => (await api(a, 'GET', `/recaps/${call_id}`)).data.status).toBe('help_only');
 return call_id;
}
const save = async (p, talk) => assert.equal((await api(p, 'POST', `/recaps/${talk}/again`, {})).status, 200);
const rewrite = (talk, field, value) => app.sql(`UPDATE recaps SET body = jsonb_set(body, '{${field}}', to_jsonb(${value})) WHERE call_id = '${talk}'`);
const later = p => p.clock.setSystemTime(Date.now() + 11 * MINUTE);
/** Coming back to a tab that was left open. */
const back = p => p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
/** Everything Home offers can be reached and nothing sticks out. */
async function fits(p) {
 assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, 'nothing is wider than the screen');
 for (const a of await p.locator('.panel a, .panel button').all()) { await expect(a).toBeInViewport({ ratio: 1 }); assert.ok((await a.boundingBox()).height >= 44); }
 const top = await p.locator('.panel').boundingBox(), hello = await p.locator('.hello').boundingBox();
 assert.ok(top.y >= hello.y + hello.height, 'the card stays clear of the title');
}

for (const size of ['phone', 'small', 'desktop']) test(`on a ${size}, one card at a time: the seat, the recap, the moment, then nothing`, async () => {
 const [a, b] = [await known('Ana', size), await known('Theo', size)];
 await expect(cards(b)).toHaveCount(0); await fits(b); await shot(b, `nothing-${size}`);
 const talk = await talked(a, b); await save(a, talk); await later(b);

 await b.goto('/'); await expect(region(b, 'Ana saved you a seat')).toBeVisible(); await expect(cards(b)).toHaveCount(1);
 await expect(week(b, 'Ana')).toContainText('1 moment worth another look'); await fits(b); await shot(b, `seat-${size}`);
 await button(b, 'Not now').click();

 await expect(recapOf(b, 'Ana')).toContainText('1 moment worth another look'); await expect(cards(b)).toHaveCount(1);
 await expect(week(b, 'Ana')).toHaveCount(0); await fits(b); await shot(b, `recap-${size}`);
 await link(b, 'Open your recap').focus(); await b.keyboard.press('Enter');
 await expect(b).toHaveURL(`/talks/${talk}`); await expect(b.getByRole('heading', { level: 1, name: 'One moment worth another look' })).toBeVisible();

 await link(b, 'Tong home').click(); await expect(moment(b)).toBeVisible(); await expect(cards(b)).toHaveCount(1);
 await expect(week(b, 'Ana')).toBeVisible(); await expect(link(b, 'Practice on your own')).toBeVisible();
 await b.reload(); await expect(moment(b)).toBeVisible(); await fits(b); await shot(b, `moment-${size}`);
 const goal = await moment(b).locator('p').textContent();
 await link(b, 'Practice this moment').click(); await expect(b.getByRole('heading', { level: 1, name: goal })).toBeVisible();
 for (const name of ['Hint', 'Start it for me', 'Show me']) await button(b, name).click();

 await link(b, 'Tong home').click(); await expect(link(b, 'Invite a friend')).toBeVisible(); await expect(cards(b)).toHaveCount(0);
});

test('a recap becomes the card once it’s written, and a tab left open hears about it', async () => {
 const [a, b] = [await known('Ana'), await known('Theo')], talk = await talked(a, b);
 rewrite(talk, 'status', "'working'::text");
 await b.goto('/'); await expect(week(b, 'Ana')).toContainText('Your recap is on its way'); await b.waitForTimeout(300); await expect(cards(b)).toHaveCount(0); await shot(b, 'working');
 // Looking in while it's being written doesn't count as opening it.
 await week(b, 'Ana').click(); await expect(b.getByText('Listening back.')).toBeVisible(); await link(b, 'Tong home').click();
 await expect(week(b, 'Ana')).toBeVisible(); await expect(cards(b)).toHaveCount(0);
 rewrite(talk, 'status', "'ready'::text");
 await link(b, 'Practice').first().click(); await expect(b.getByLabel('Your reply in Spanish')).toBeVisible(); await expect(b.locator('main [inert]')).toHaveCount(0); await link(b, 'Tong home').click(); await expect(recapOf(b, 'Ana')).toBeVisible();

 const again = await talked(a, b); app.sql(`UPDATE calls SET matched = true WHERE id = '${again}'`);
 for (const p of [a, b]) assert.equal((await api(p, 'PUT', `/recaps/${again}/again`, { yes: true })).status, 200);
 await back(b); await expect(recapOf(b, 'Ana')).toContainText('You both want to talk again'); await expect(cards(b)).toHaveCount(1); await shot(b, 'both-again');
 await link(b, 'Open your recap').click(); await expect(b).toHaveURL(`/talks/${again}`); await expect(b.getByText('You both want to talk again')).toBeVisible();
 await link(b, 'Tong home').click(); await expect(link(b, 'Open your recap')).toHaveAttribute('href', `/talks/${talk}`); await expect(week(b, 'Ana')).toContainText('You both want to talk again');
});

test('a moment that comes due while the tab is open shows when you return', async () => {
 const [a, b] = [await known('Ana'), await known('Theo')], talk = await talked(a, b);
 await b.goto(`/talks/${talk}`); await expect(link(b, 'Practice this moment')).toBeVisible();
 await link(b, 'Tong home').click(); await expect(week(b, 'Ana')).toBeVisible(); await expect(cards(b)).toHaveCount(0);
 await later(b); await back(b); await expect(moment(b)).toBeVisible();
 await back(b); await b.waitForTimeout(300); await expect(moment(b)).toBeVisible(); await expect(cards(b)).toHaveCount(1);
});

test('recaps from before this, or from more than a week ago, aren’t news', async () => {
 const [a, b] = [await known('Ana'), await known('Theo')], talk = await talked(a, b);
 await b.goto('/'); await expect(recapOf(b, 'Ana')).toBeVisible();
 await b.evaluate(() => { const s = JSON.parse(localStorage.getItem('tong-1')); delete s.opened; localStorage.setItem('tong-1', JSON.stringify(s)); });
 await b.reload(); await expect(week(b, 'Ana')).toBeVisible(); await b.waitForTimeout(300); await expect(cards(b)).toHaveCount(0);
 rewrite(talk, 'started_at', `${Date.now() - 8 * DAY}::bigint`);
 await a.goto('/'); await expect(week(a, 'Theo')).toBeVisible(); await a.waitForTimeout(300); await expect(cards(a)).toHaveCount(0);
});

test('without signal, the recap and the moment still open', async () => {
 const [a, b] = [await known('Ana'), await known('Theo')], talk = await talked(a, b); await save(a, talk); await later(b);
 await b.goto('/'); await expect(region(b, 'Ana saved you a seat')).toBeVisible();
 await b.evaluate(() => navigator.serviceWorker.ready);
 await b.context().setOffline(true); await expect(recapOf(b, 'Ana')).toBeVisible(); await expect(cards(b)).toHaveCount(1);
 await b.reload(); await expect(recapOf(b, 'Ana')).toBeVisible(); await fits(b); await shot(b, 'offline-recap');
 await link(b, 'Open your recap').tap(); await expect(b.getByRole('heading', { level: 1, name: 'One moment worth another look' })).toBeVisible();
 await link(b, 'Tong home').tap(); await expect(moment(b)).toBeVisible(); await b.reload(); await expect(moment(b)).toBeVisible(); await shot(b, 'offline-moment');
 const goal = await moment(b).locator('p').textContent();
 await link(b, 'Practice this moment').tap(); await expect(b.getByRole('heading', { level: 1, name: goal })).toBeVisible();
 for (const name of ['Hint', 'Start it for me', 'Show me']) await button(b, name).tap();
 await link(b, 'Tong home').tap(); await expect(link(b, 'Invite a friend')).toBeVisible(); await expect(cards(b)).toHaveCount(0); await shot(b, 'offline-nothing');
 await b.context().setOffline(false); await expect(region(b, 'Ana saved you a seat')).toBeVisible();
});

test('a slow answer doesn’t swap the card, and a very slow one doesn’t hold it back', async () => {
 const [a, b] = [await known('Ana'), await known('Theo')], talk = await talked(a, b); await save(a, talk);
 await b.goto('/'); await expect(region(b, 'Ana saved you a seat')).toBeVisible();
 await b.addInitScript(() => {
  window.shown = [];
  new MutationObserver(() => { const s = [...document.querySelectorAll('.panel section')].map(x => x.ariaLabel).join(); if (s && s !== window.shown.at(-1)) window.shown.push(s); }).observe(document, { childList: true, subtree: true });
 });
 let wait = 700; await b.route('**/api/seat', async r => { await new Promise(ok => setTimeout(ok, wait)); await r.continue().catch(() => {}); });
 const invite = async () => { await expect(link(b, 'Invite a friend')).toBeVisible(); await b.waitForTimeout(400); return (await link(b, 'Invite a friend').boundingBox()).y; };
 await b.reload(); const before = await invite(); await expect(region(b, 'Ana saved you a seat')).toBeVisible();
 assert.deepEqual(await b.evaluate(() => window.shown), ['Ana saved you a seat']);
 assert.equal(await invite(), before, 'the buttons stay where they were');
 wait = 4000; await b.reload(); await expect(recapOf(b, 'Ana')).toBeVisible({ timeout: 3000 });
 await expect(region(b, 'Ana saved you a seat')).toBeVisible();
});

test('deleting your data forgets what you opened, and so does the next person’s sign-up', async () => {
 const [a, b] = [await known('Ana'), await known('Theo')], talk = await talked(a, b);
 const opened = () => b.evaluate(() => JSON.parse(localStorage.getItem('tong-1')).opened);
 await b.goto(`/talks/${talk}`); await expect.poll(opened).toEqual([talk]);
 // Signed out without deleting: someone else can sign up here.
 await b.context().clearCookies(); await b.goto('/'); await expect.poll(() => b.evaluate(() => JSON.parse(localStorage.getItem('tong-1')).me)).toBe(null);
 await b.goto('/invite'); await b.getByLabel('Your name').fill('Sam'); await b.getByLabel('I’m 18 or older').check(); await button(b, 'Continue').tap();
 await expect(b).toHaveURL(/\/booth\//); assert.deepEqual(await opened(), []);
 await b.goto('/'); await expect(link(b, 'Invite a friend')).toBeVisible(); await expect(week(b, 'Ana')).toHaveCount(0);

 const other = await talked(a, b); await b.goto(`/talks/${other}`); await expect.poll(opened).toEqual([other]);
 await b.goto('/you'); await button(b, 'Delete my data').tap(); await button(b, 'Delete everything').tap(); await expect(b.getByText('It’s all deleted')).toBeVisible();
 assert.deepEqual(await opened(), []); await b.goto('/'); await expect(link(b, 'Invite a friend')).toBeVisible(); await b.waitForTimeout(300); await expect(cards(b)).toHaveCount(0);
});

test('nothing broke quietly', () => assert.deepEqual(errors, []));
