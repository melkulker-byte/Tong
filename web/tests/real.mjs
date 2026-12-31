// One real call with the real models: node tests/real.mjs host.wav guest.wav (after scripts/dev.ps1 -Models)
import { chromium } from '@playwright/test';
const seconds = 28, origin = 'http://127.0.0.1:8080';
const open = async (wav, name) => {
  const b = await chromium.launch({ channel: 'chrome', args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${wav}%noloop`] });
  const p = await (await b.newContext({ baseURL: origin, permissions: ['camera', 'microphone'] })).newPage();
  const name_ = () => p.getByLabel('Your name').fill(name).then(() => p.getByLabel('I’m 18 or older').check());
  return { b, p, name: name_, tap: n => p.getByRole('button', { name: n }).click() };
};
const [a, b] = await Promise.all([open(process.argv[2], 'Theo'), open(process.argv[3], 'Ana')]);
await a.p.goto('/invite'); await a.name(); await a.tap('Continue'); await a.tap(/Friday dinner/);
await a.p.getByLabel(/Record our voices/).check(); await a.tap('Take your seat'); await a.p.getByText('Save them a seat').waitFor();
await b.p.goto(a.p.url()); await b.name(); await b.tap('Sit down'); await b.p.getByLabel(/Record our voices/).check(); await b.tap('Take your seat');
await b.p.getByRole('button', { name: 'Recording' }).waitFor();
await b.p.waitForTimeout(seconds * 1000);
let t = Date.now(); await a.tap('Help me'); await a.p.getByText('I’ve got it').waitFor();
const help = await a.p.locator('.hint').innerText(); console.log(`help in ${(Date.now() - t) / 1000}s:`, JSON.stringify(help));
t = Date.now(); await a.tap('Leave call'); await a.p.waitForURL(/talks/);
const id = a.p.url().split('/').pop();
for (const x of [a, b]) {
  let r; do { await x.p.waitForTimeout(500); r = await x.p.evaluate(i => fetch(`/api/recaps/${i}`).then(r => r.json()), id); } while (r.status === 'working');
  console.log(`\n${r.status} after ${((Date.now() - t) / 1000).toFixed(0)}s, spoke ${r.spoken_ms}ms`); r.turns.forEach(l => console.log(l.start, l.mine ? 'me  ' : 'them', l.text)); r.fixes.forEach(f => console.log('FIX', f.kind, f.said, '→', f.exercise.better, '|', f.exercise.why));

}
for (const x of [a, b]) { await x.p.evaluate(() => fetch('/api/me', { method: 'DELETE' })); await x.b.close(); }
