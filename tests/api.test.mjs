// Two people, one server, stand-in models. Run with: node --test tests/api.test.mjs
// Needs the database from compose.yaml and a built server (cargo build).
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { say, sleep, start } from './server.mjs';

const PORT = 8099, API = `http://127.0.0.1:${PORT}/api`;
const uuid = () => crypto.randomUUID();
let ai, audioDir, stop;
before(async () => {
  ({ ai, audioDir, stop } = await start(PORT, 'tong_test'));
  ai.heard = [];
  // The first sample says who is talking: 1000 for the host, 2000 for the guest.
  ai.hear = b => ai.heard[b.readInt16LE(0) === 1000 ? 0 : 1] ?? [];
});
after(() => stop?.());

class Player {
  async signUp(name) { const r = await this.call('POST', '/players', { name, adult: true, tz: 0 }); this.cookie = r.headers.get('set-cookie').split(';')[0]; this.id = r.data.id; return this; }
  async call(method, path, body, headers = {}) {
    const raw = body instanceof Uint8Array;
    const r = await fetch(API + path, { method, body: raw ? body : body && JSON.stringify(body), headers: { ...(raw ? {} : body && { 'content-type': 'application/json' }), ...(this.cookie && { cookie: this.cookie }), ...headers } });
    const text = await r.text();
    return { status: r.status, headers: r.headers, data: text ? JSON.parse(text) : null };
  }
  sync(missed = [], reviews = []) { return this.call('POST', '/sync', { tz: 0, missed, reviews }).then(r => { assert.equal(r.status, 200); return r.data; }); }
  async enter(code) {
    this.ws = new WebSocket(`ws://127.0.0.1:${PORT}/api/calls/${code}/live`, { headers: { cookie: this.cookie } });
    this.ws.onmessage = e => { this.live = JSON.parse(e.data); };
    await new Promise((ok, no) => { this.ws.onopen = ok; this.ws.onerror = no; });
  }
  tell(v) { this.ws.send(JSON.stringify(v)); }
  async until(f, what) { for (let i = 0; i < 60; i++) { if (this.live && f(this.live)) return this.live; await sleep(50); } assert.fail(`never saw: ${what}. Last: ${JSON.stringify(this.live)}`); }
  async recap(id) { for (let i = 0; i < 100; i++) { const { data } = await this.call('GET', `/recaps/${id}`); if (data.status !== 'working') return data; await sleep(100); } assert.fail('recap never finished'); }
}
const pcm = v => new Uint8Array(new Int16Array(16000).fill(v).buffer);
async function seated(record = true) {
  const [host, guest] = [await new Player().signUp('Ana'), await new Player().signUp('Theo')];
  const { data: { code } } = await host.call('POST', '/calls', { mission_id: 'friday-dinner' });
  await host.call('POST', `/calls/${code}/join`); const seat = (await guest.call('POST', `/calls/${code}/join`)).data;
  await host.enter(code); await guest.enter(code);
  if (record) { host.tell({ t: 'record', yes: true }); guest.tell({ t: 'record', yes: true }); await host.until(l => l.recording, 'recording'); }
  await host.until(l => l.started_at && l.people.every(p => p.here), 'both here');
  return { host, guest, code, id: seat.call_id, seat };
}

test('sign-up needs a name and an adult', async () => {
  const p = new Player();
  assert.equal((await p.call('POST', '/players', { name: ' ', adult: true, tz: 0 })).status, 422);
  assert.equal((await p.call('POST', '/players', { name: 'Ana', adult: false, tz: 0 })).status, 422);
  assert.equal((await p.call('POST', '/sync', { tz: 0, missed: [], reviews: [] })).status, 401);
  await p.signUp('Ana');
  assert.equal((await p.call('POST', '/calls', { mission_id: 'friday-dinner' }, { origin: 'https://evil.example' })).status, 403);
});

test('offline practice syncs once, from any device', async () => {
  const p = await new Player().signUp('Ana'), now = Date.now();
  const miss = { id: uuid(), situation_id: 'agree', at: now - 3_600_000 };
  const knew = { id: uuid(), moment_id: miss.id, outcome: 'knew', at: now - 60_000 };
  let s = await p.sync([miss], [knew]); s = await p.sync([miss], [knew]);
  assert.equal(s.moments.length, 1);
  assert.deepEqual([s.moments[0].review.times, s.moments[0].review.step], [1, 1]);
  assert.equal(s.me.streak, 1);
  // A second device missed the same situation before hearing about the first.
  const other = { id: uuid(), situation_id: 'agree', at: now };
  s = await p.sync([other], []); s = await p.sync([other], []);
  assert.deepEqual([s.moments.length, s.moments[0].review.misses, s.moments[0].review.step], [1, 1, 0]);
});

test('a call belongs to two people', async () => {
  const { host, guest, code, seat } = await seated(false), third = await new Player().signUp('Sam');
  assert.equal((await third.call('POST', `/calls/${code}/join`)).status, 409);
  for (const [m, path, b] of [['POST', 'end'], ['POST', 'help'], ['POST', 'audio?at=0', pcm(1)], ['POST', 'report', { reason: 'x' }]]) assert.equal((await third.call(m, `/calls/${code}/${path}`, b)).status, 404, path);
  const claims = JSON.parse(Buffer.from(seat.token.split('.')[1], 'base64url'));
  assert.deepEqual([claims.sub, claims.video.room, claims.video.roomJoin], [guest.id, seat.call_id, true]);
  guest.tell({ t: 'goal', id: 'day', done: true }); await host.until(l => l.goals.includes('day'), 'goal');
  guest.tell({ t: 'goal', id: 'nope', done: true }); guest.tell({ t: 'goal', id: 'day', done: false }); await host.until(l => !l.goals.length, 'goal undone');
  await guest.call('POST', `/calls/${code}/end`); await host.until(l => l.ended, 'ended');
  assert.equal((await host.call('POST', `/calls/${code}/join`)).status, 410);
});

test('nothing is recorded without two yeses, and a no deletes it', async () => {
  const { host, guest, code, id } = await seated(false);
  host.tell({ t: 'record', yes: true }); await guest.until(l => l.people[0].record, 'one yes');
  assert.equal((await host.call('POST', `/calls/${code}/audio?at=0`, pcm(1000))).status, 409);
  guest.tell({ t: 'record', yes: true }); await host.until(l => l.recording, 'recording');
  assert.equal((await host.call('POST', `/calls/${code}/audio?at=0`, pcm(1000))).status, 204);
  assert.ok(existsSync(join(audioDir, id)));
  guest.tell({ t: 'record', yes: false }); await host.until(l => !l.recording, 'stopped');
  assert.ok(!existsSync(join(audioDir, id)));
  await host.call('POST', `/calls/${code}/end`);
  assert.equal((await host.recap(id)).status, 'help_only');
});

test('the loop: stuck in a call, fixed in practice, said unaided next time', async () => {
  const { host, guest, code, id } = await seated();
  ai.heard = [say('Sí, soy de acuerdo. Me queda bien.', 3), say('¿Vamos el viernes?', 0)];
  ai.tutor = () => ({ goal: 'Say Saturday is better', better: 'Mejor el sábado.', better_en: 'Saturday is better.', why: 'Mejor means better.', hint: 'Start with better.' });
  await host.call('POST', `/calls/${code}/audio?at=0`, pcm(1000)); await guest.call('POST', `/calls/${code}/audio?at=0`, pcm(2000));
  const h = (await host.call('POST', `/calls/${code}/help`)).data;
  assert.deepEqual([h.live, h.exercise.better, h.exercise.cue], [true, 'Mejor el sábado.', '¿Vamos el viernes?']);
  ai.tutor = () => { throw 0; };
  ai.failSpeech = 1;
  const fallback = (await host.call('POST', `/calls/${code}/help`)).data;
  assert.deepEqual([fallback.live, fallback.exercise.better], [false, 'El viernes me viene bien.']);

  ai.failSpeech = 0;
  const good = { quote: 'soy de acuerdo', better: 'Estoy de acuerdo.', better_en: 'I agree.', why: 'Agreeing uses estar.', goal: 'Say you agree', hint: 'Not ser.', other_ways: [] };
  ai.tutor = b => ({ fixes: b.messages[1].content.includes('LEARNER: Sí, soy') ? [{ ...good, quote: 'yo tener hambre', better: 'Tengo hambre.' }, { ...good, quote: 'Me queda bien', better: 'Me viene bien.' }, good] : [] });
  await guest.call('POST', `/calls/${code}/end`);
  const r = await host.recap(id), theirs = await guest.recap(id);
  assert.equal(r.status, 'ready');
  assert.deepEqual(r.fixes.map(f => [f.kind, f.exercise.better]).sort(), [['slip', 'Estoy de acuerdo.'], ['stuck', 'El viernes me viene bien.'], ['stuck', 'Mejor el sábado.']]);
  assert.equal(theirs.fixes.length, 0, 'fixes are private');
  assert.equal((await guest.call('GET', '/recaps')).data.length, 1);
  assert.ok(!existsSync(join(audioDir, id)), 'audio is deleted after the recap');
  let { moments } = await host.sync(); assert.equal(moments.length, 3);

  // Next call: the phrase comes out without help, and that moment closes.
  const { data: next } = await host.call('POST', '/calls', { mission_id: 'weekend-trip' });
  const seat = (await host.call('POST', `/calls/${next.code}/join`)).data; await guest.call('POST', `/calls/${next.code}/join`);
  host.live = guest.live = null; await host.enter(next.code); await guest.enter(next.code);
  host.tell({ t: 'record', yes: true }); guest.tell({ t: 'record', yes: true }); await host.until(l => l.recording, 'recording again');
  ai.heard = [say('pues estoy de acuerdo contigo', 2), []]; ai.tutor = () => ({ fixes: [] });
  await host.call('POST', `/calls/${next.code}/audio?at=0`, pcm(1000)); await host.call('POST', `/calls/${next.code}/end`);
  assert.deepEqual((await host.recap(seat.call_id)).closed, ['Estoy de acuerdo.']);
  ({ moments } = await host.sync()); assert.ok(moments.find(m => m.exercise?.better === 'Estoy de acuerdo.' || m.better === 'Estoy de acuerdo.').closed_at);
});

test('reporting ends the call and keeps them apart', async () => {
  const { host, guest, code } = await seated(false);
  assert.equal((await guest.call('POST', `/calls/${code}/report`, { reason: 'rude' })).status, 204);
  await host.until(l => l.ended, 'ended');
  const { data } = await host.call('POST', '/calls', { mission_id: 'movie-night' });
  assert.equal((await guest.call('POST', `/calls/${data.code}/join`)).status, 409);
});

test('deleting yourself removes your words from the other side', async () => {
  const { host, guest, code, id } = await seated();
  ai.heard = [say('hola qué tal', 1), say('todo bien gracias', 4)]; ai.tutor = () => ({ fixes: [] });
  await host.call('POST', `/calls/${code}/audio?at=0`, pcm(1000)); await guest.call('POST', `/calls/${code}/audio?at=0`, pcm(2000));
  await host.call('POST', `/calls/${code}/end`);
  assert.equal((await host.recap(id)).turns.length, 2);
  assert.equal((await guest.call('DELETE', '/me')).status, 204);
  const r = await host.recap(id);
  assert.deepEqual([r.partner, r.turns.length, r.turns[0].mine], ['Someone', 1, true]);
  assert.equal((await guest.call('GET', '/recaps')).status, 401);
});
