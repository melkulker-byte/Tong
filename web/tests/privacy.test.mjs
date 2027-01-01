// The privacy page and every way to reach it, except the question during a call, which call.test.mjs covers.
// Needs Chrome, the database, a built server and `npm run build`. It doesn't need LiveKit.
// SHOTS=folder saves a picture of every screen.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, expect } from '@playwright/test';
import { start } from '../../tests/server.mjs';

let app, browser;
const WHO = /What we keep and who handles it/;
const shot = async (p, name) => { if (process.env.SHOTS) { await p.waitForTimeout(500); await p.screenshot({ path: `${process.env.SHOTS}/${name}-${p.viewportSize().width}.png`, fullPage: true }); } };
const open = async (width = 320, height = 568) => (await browser.newContext({ baseURL: app.origin, permissions: ['camera', 'microphone'], viewport: { width, height } })).newPage();
/** Opens the link with `act` and returns the new tab. */
async function follow(p, act) {
 const [tab] = await Promise.all([p.context().waitForEvent('page'), act()]);
 await expect(tab.getByRole('heading', { name: 'Your privacy' })).toBeVisible();
 return tab;
}
/** Tabs from the top of the page until the link has focus, then presses Enter. */
async function byKeyboard(p, name) {
 const link = p.getByRole('link', { name });
 for (let i = 0; i < 30 && !(await link.evaluate(e => e === document.activeElement)); i++) await p.keyboard.press('Tab');
 await expect(link).toBeFocused();
 return follow(p, () => p.keyboard.press('Enter'));
}
const fits = p => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

before(async () => {
 app = await start(8093, 'tong_privacy');
 browser = await chromium.launch({ channel: 'chrome', args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
});
after(async () => { await browser?.close(); app?.stop(); });

test('Tong can’t go online without a contact address', () => {
 const docker = readFileSync(new URL('../../Dockerfile', import.meta.url), 'utf8');
 const guard = docker.match(/^RUN (grep .*contact\.ts.*)$/m)[1];
 const source = readFileSync(new URL('../src/lib/contact.ts', import.meta.url), 'utf8');
 const build = value => {
   const cwd = mkdtempSync(join(tmpdir(), 'tong-contact-'));
   mkdirSync(join(cwd, 'src/lib'), { recursive: true });
   writeFileSync(join(cwd, 'src/lib/contact.ts'), source.replace(/= '.*'/, `= '${value}'`));
   return spawnSync('sh', ['-c', guard], { cwd, encoding: 'utf8' });
 };
 for (const missing of ['PLACEHOLDER', '', 'someone']) {
   const r = build(missing);
   assert.equal(r.status, 1, missing);
   assert.match(r.stderr, /contact address/);
 }
 assert.equal(build('someone@example.com').status, 0);
});

test('anyone can read it in two minutes, at any size, without signal', async () => {
 for (const [w, h] of [[320, 568], [375, 812], [1280, 800]]) {
   const p = await open(w, h);
   await p.goto('/privacy');
   await expect(p.getByRole('heading', { level: 2 })).toHaveText(['What we keep', 'Find a partner', 'Who helps us run Tong', 'Recording', 'Deleting', 'What we don’t do yet']);
   assert.ok(await fits(p), `no sideways scrolling at ${w}`);
   const words = (await p.locator('article').innerText()).split(/\s+/).length;
   assert.ok(words <= 600, `${words} words`);
   await shot(p, 'page');
   await p.evaluate(() => navigator.serviceWorker.ready.then(() => 0));
   await p.reload();
   await p.context().setOffline(true);
   await p.reload();
   await expect(p.getByRole('heading', { name: 'Your privacy' })).toBeVisible();
   await p.context().close();
 }
});

test('each link opens a new tab by keyboard, and never ticks a box', async () => {
 for (const [w, h] of [[320, 568], [375, 812], [1280, 800]]) {
   const p = await open(w, h);

   // Someone who never signed up.
   await p.goto('/you');
   await (await byKeyboard(p, WHO)).close();
   await shot(p, 'you-new');

   // Sign-up. What's typed stays, and the box stays as it was.
   await p.goto('/invite');
   const adult = p.getByLabel('I’m 18 or older');
   await p.getByLabel('Your name').fill('Ana');
   await (await byKeyboard(p, WHO)).close();
   await expect(adult).not.toBeChecked();
   await (await follow(p, () => p.getByRole('link', { name: WHO }).click())).close();
   await expect(adult).not.toBeChecked();
   await expect(p.getByLabel('Your name')).toHaveValue('Ana');
   await shot(p, 'sign-up');
   await adult.check();
   await p.getByRole('button', { name: 'Continue' }).click();

   // The recording question before a call.
   const record = p.getByLabel(/Record our voices/);
   await expect(p.getByText(/OpenRouter passes the sound to Cohere/)).toBeVisible();
   for (const ticked of [false, true]) {
     await record.setChecked(ticked);
     await (await byKeyboard(p, WHO)).close();
     await expect(record).toBeChecked({ checked: ticked });
     await (await follow(p, () => p.getByRole('link', { name: WHO }).click())).close();
     await expect(record).toBeChecked({ checked: ticked });
   }
   for (const first of ['Send the link', 'Take your seat']) await expect(p.getByRole('button', { name: first })).toBeVisible();
   assert.ok(await fits(p));
   await shot(p, 'before');
   assert.match(p.url(), /\/booth\//, 'the booth is still open');

   await p.goto('/you');
   const tab = await byKeyboard(p, WHO);
   await shot(p, 'you');
   await tab.getByRole('article').getByRole('link', { name: 'You' }).click();
   await expect(tab.getByRole('button', { name: 'Delete my data' })).toBeVisible();
   await p.context().close();
 }
});
