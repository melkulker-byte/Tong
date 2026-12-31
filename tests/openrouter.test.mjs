// The way we talk to OpenRouter, against a stand-in. Run with: node --test tests/openrouter.test.mjs
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { say, sleep, start } from './server.mjs';

const PORT = 8095, API = `http://127.0.0.1:${PORT}/api`;
let ai, stop;
// An address with openrouter.ai in it switches the server to OpenRouter's way of asking.
before(async () => { ({ ai, stop } = await start(PORT, 'tong_router', { ROUTER: '/openrouter.ai', SPEECH_KEY: ' key-with-spaces ' })); });
after(() => stop?.());

const post = (path, body, who) => fetch(API + path, { method: 'POST', body: body instanceof Uint8Array ? body : JSON.stringify(body ?? {}), headers: { 'content-type': 'application/json', ...who } });
const signUp = async name => ({ cookie: (await post('/players', { name, adult: true, tz: 0 })).headers.get('set-cookie').split(';')[0] });

test('every request asks for companies that keep nothing, and the recap comes back', async () => {
  const [host, guest] = [await signUp('Ana'), await signUp('Theo')];
  const { code } = await (await post('/calls', { mission_id: 'friday-dinner' }, host)).json();
  const { call_id } = await (await post(`/calls/${code}/join`, {}, host)).json(); await post(`/calls/${code}/join`, {}, guest);
  let live; const sockets = [];
  for (const who of [host, guest]) { const ws = new WebSocket(`ws://127.0.0.1:${PORT}/api/calls/${code}/live`, { headers: who }); ws.onmessage = e => { live = JSON.parse(e.data); }; await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; }); ws.send(JSON.stringify({ t: 'record', yes: true })); sockets.push(ws); }
  for (let i = 0; i < 60 && !live?.recording; i++) await sleep(50);
  await sleep(200); ai.asked.length = 0;
  ai.hear = b => b.length > 1000 && b.readInt16LE(0) === 1000 ? say('sí, soy de acuerdo', 0) : [];
  ai.tutor = () => ({ fixes: [{ quote: 'soy de acuerdo', better: 'Estoy de acuerdo.', better_en: 'I agree.', why: 'Agreeing uses estar.', goal: 'Say you agree', hint: 'Not ser.', other_ways: [] }] });
  assert.equal((await post(`/calls/${code}/audio?at=0`, new Uint8Array(new Int16Array(16000).fill(1000).buffer), host)).status, 204);
  await post(`/calls/${code}/end`, {}, host);
  let recap; for (let i = 0; i < 100; i++) { recap = await (await fetch(`${API}/recaps/${call_id}`, { headers: host })).json(); if (recap.status !== 'working') break; await sleep(100); }
  assert.deepEqual([recap.status, recap.fixes.map(f => f.exercise.better)], ['ready', ['Estoy de acuerdo.']]);

  const speech = ai.asked.filter(b => b.input_audio), tutor = ai.asked.filter(b => b.messages);
  assert.ok(speech.length && tutor.length >= 3, 'speech, then fixes and two checks');
  for (const b of ai.asked) assert.deepEqual([b.provider.zdr, b.provider.data_collection], [true, 'deny']);
  assert.deepEqual([speech[0].model, speech[0].language, speech[0].timestamp_granularities, speech[0].provider.options.cohere.transcript_mode], ['cohere/transcribe-2', 'es', ['word'], 'verbatim']);
  assert.deepEqual([tutor[0].model, tutor[0].reasoning, tutor[0].provider.require_parameters, 'chat_template_kwargs' in tutor[0]], ['qwen/qwen3.6-35b-a3b', { enabled: false }, true, false]);
  sockets.forEach(ws => ws.close());
});

test('one key turns on both models', async () => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const log = env => new Promise(done => {
    let out = ''; const p = spawn(root + 'target/debug/tong-server', { cwd: root, env: { ...process.env, DATABASE_URL: 'postgres://tong:tong-local@127.0.0.1:5433/tong_router', SPEECH_URL: '', TUTOR_URL: '', LISTEN: '127.0.0.1:0', ...env } });
    p.stdout.on('data', d => { out += d; if (out.includes('models connected') && out.includes('Tong is on')) p.kill(); });
    p.on('exit', () => done(out.replace(/\x1b\[\d*m/g, '').match(/models connected.*/)?.[0]));
  });
  assert.equal(await log({ OPENROUTER_API_KEY: 'k' }), 'models connected speech=true tutor=true');
  assert.equal(await log({ OPENROUTER_API_KEY: '' }), 'models connected speech=false tutor=false');
});
