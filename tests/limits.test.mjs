// What a public server has to withstand. Run with: node --test tests/limits.test.mjs
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { say, sleep, start } from './server.mjs';

const PORT = 8097, API = `http://127.0.0.1:${PORT}/api`;
let ai, stop;
before(async () => { ({ ai, stop } = await start(PORT, 'tong_limits', { SIGN_UPS_PER_HOUR: '3', CALLS_PER_DAY: '22', CALL_MINUTES: '0.05', CLIENT_IP_HEADER: 'CF-Connecting-IP' })); });
after(() => stop?.());

const post = (path, body, headers = {}) => fetch(API + path, { method: 'POST', body: body instanceof Uint8Array ? body : JSON.stringify(body ?? {}), headers: { 'content-type': 'application/json', ...headers } });
const signUp = (ip, extra = {}) => post('/players', { name: 'Ana', adult: true, tz: 0 }, { 'cf-connecting-ip': ip, ...extra });
const cookie = async ip => { const r = await signUp(ip); assert.equal(r.status, 200); return { cookie: r.headers.get('set-cookie').split(';')[0] }; };
const invite = who => post('/calls', { mission_id: 'friday-dinner' }, who);
const enter = async (code, who) => { const ws = new WebSocket(`ws://127.0.0.1:${PORT}/api/calls/${code}/live`, { headers: who }); ws.onmessage = e => { ws.live = JSON.parse(e.data); }; await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; }); return ws; };

test('one network can’t sign up forever, and can’t pretend to be another', async () => {
  for (let i = 0; i < 3; i++) assert.equal((await signUp('203.0.113.1')).status, 200);
  const r = await signUp('203.0.113.1', { 'x-forwarded-for': '198.51.100.9' });
  assert.equal(r.status, 429); assert.match((await r.json()).message, /in an hour/);
  assert.equal((await signUp('203.0.113.2')).status, 200, 'other networks still can');
});

test('a call ends by itself, and its recap waits for a sleeping speech model', async () => {
  const [host, guest] = [await cookie('203.0.113.10'), await cookie('203.0.113.11')];
  const { code } = await (await invite(host)).json();
  const { call_id } = await (await post(`/calls/${code}/join`, {}, host)).json(); await post(`/calls/${code}/join`, {}, guest);
  const a = await enter(code, host), b = await enter(code, guest);
  for (const ws of [a, b]) ws.send(JSON.stringify({ t: 'record', yes: true }));
  for (let i = 0; i < 40 && !a.live?.recording; i++) await sleep(50);
  assert.equal(a.live.ends_at - a.live.started_at, 3000);
  await sleep(300); ai.asleep = 0; ai.hear = () => say('hola qué tal', 0);
  assert.equal((await post(`/calls/${code}/audio?at=0`, new Uint8Array(new Int16Array(16000).fill(1000).buffer), host)).status, 204);
  ai.asleep = 2;
  for (let i = 0; i < 160 && !a.live.ended; i++) await sleep(100);
  assert.ok(a.live.ended, 'nobody pressed leave');
  let recap; for (let i = 0; i < 120; i++) { recap = await (await fetch(`${API}/recaps/${call_id}`, { headers: host })).json(); if (recap.status !== 'working') break; await sleep(100); }
  assert.deepEqual([recap.status, recap.turns.length], ['ready', 1]);
  assert.ok(ai.asleep <= 0, 'it was asked again until it woke up');
});

test('there’s a limit for each person and for everyone', async () => {
  const [one, two] = [await cookie('203.0.113.20'), await cookie('203.0.113.21')];
  for (let i = 0; i < 20; i++) assert.equal((await invite(one)).status, 200);
  const mine = await invite(one); assert.equal(mine.status, 429); assert.match((await mine.json()).message, /tomorrow/);
  assert.equal((await invite(two)).status, 200, 'someone else still can');
  const all = await invite(two); assert.equal(all.status, 429); assert.match((await all.json()).message, /Practice on your own/);
});

test('it won’t go online with the practice secret', () => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const r = spawnSync(root + 'target/debug/tong-server', { cwd: root, encoding: 'utf8', timeout: 10_000, env: { ...process.env, RENDER_EXTERNAL_URL: 'https://tong.example', LIVEKIT_API_SECRET: '' , LISTEN: '127.0.0.1:0' } });
  assert.equal(r.status, 1); assert.match(r.stderr, /Set LIVEKIT_URL/);
});
