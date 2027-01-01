// Find a partner: who may look, who meets whom, and what a matched call refuses. Run with: node --test tests/matching.test.mjs
// Needs the database from compose.yaml and a built server (cargo build).
import { after, afterEach, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { get } from 'node:http';
import { fileURLToPath } from 'node:url';
import { sleep, start } from './server.mjs';

const PORT = 8095, API = `http://127.0.0.1:${PORT}/api`, CODE = 'abcdefgh12345678', SIT = 1500;
const ON = { MATCHING: 'on' }, TESTERS = { MATCHING: 'testers', MATCHING_CODE: CODE };
let sql, restart, stop, all = [];
before(async () => { ({ sql, restart, stop } = await start(PORT, 'tong_matching', { SIGN_UPS_PER_HOUR: '500', CALLS_PER_DAY: '500', SIT_SECONDS: String(SIT / 1000) })); });
after(() => stop?.());
// Nobody from one test is still in line for the next.
afterEach(async () => { await Promise.all(all.map(p => p.close())); all = []; await sleep(50); });

class Player {
  cookies = [];
  async signUp(name) { const r = await this.call('POST', '/players', { name, adult: true, tz: 0 }); this.keep(r); Object.assign(this, { id: r.data.id, name }); all.push(this); return this; }
  keep(r) { this.cookies.push(r.headers.get('set-cookie').split(';')[0]); }
  get headers() { return { cookie: this.cookies.join('; ') }; }
  async call(method, path, body, headers = {}) {
    const r = await fetch(API + path, { method, body: body && JSON.stringify(body), headers: { ...(body && { 'content-type': 'application/json' }), ...this.headers, ...headers } });
    const text = await r.text();
    return { status: r.status, headers: r.headers, data: text ? JSON.parse(text) : null };
  }
  /** What the server answers to a live connection, before there is one. 101 is a yes. */
  knock(path = '/matching/line', headers = {}) {
    return new Promise((ok, no) => {
      const ask = get(API + path, { headers: { ...this.headers, connection: 'upgrade', upgrade: 'websocket', 'sec-websocket-version': '13', 'sec-websocket-key': 'dGhlIHNhbXBsZSBub25jZQ==', ...headers } });
      ask.on('response', r => { r.resume(); ok(r.statusCode); }).on('upgrade', (r, socket) => { socket.destroy(); ok(101); }).on('error', no);
    });
  }
  async open(path, hear) {
    const ws = new WebSocket(API.replace('http', 'ws') + path, { headers: this.headers });
    ws.onmessage = e => hear(JSON.parse(e.data));
    await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
    (this.sockets ??= []).push(ws);
    return ws;
  }
  /** Joins the line. `line` is the last thing it heard. */
  async look() { this.line = null; const turn = this.turn = (this.turn ?? 0) + 1; this.ws = await this.open('/matching/line', l => { if (turn === this.turn) this.line = l; }); await this.sees('waiting', 'meet', 'out'); return this; }
  async sees(...kinds) { for (let i = 0; i < 100; i++) { if (kinds.includes(this.line?.t)) return this.line; await sleep(20); } assert.fail(`${this.name} never saw ${kinds}. Last: ${JSON.stringify(this.line)}`); }
  async next() { for (let i = 0; i < 100; i++) { if (this.line?.t === 'waiting' && this.line.next) return this.line; await sleep(20); } assert.fail(`${this.name} isn’t next. Last: ${JSON.stringify(this.line)}`); }
  say(t, id = this.line.id) { this.ws.send(JSON.stringify({ t, id })); }
  async sit(code) {
    const { status, data } = await this.call('POST', `/calls/${code}/join`); assert.equal(status, 200); this.seat = data;
    this.booth = await this.open(`/calls/${code}/live`, l => { this.live = l; });
  }
  async until(f, what) { for (let i = 0; i < 100; i++) { if (this.live && f(this.live)) return this.live; await sleep(20); } assert.fail(`never saw: ${what}. Last: ${JSON.stringify(this.live)}`); }
  async close() { await Promise.all((this.sockets ?? []).map(ws => ws.readyState > 2 || new Promise(ok => { ws.onclose = ok; ws.close(); }))); }
}
const people = (...names) => Promise.all(names.map(n => new Player().signUp(n)));
async function meeting(a, b) { await Promise.all([a.sees('meet'), b.sees('meet')]); assert.deepEqual([a.line.name, b.line.name, a.line.id], [b.name, a.name, b.line.id]); }
const apart = async (...ps) => { await sleep(150); for (const p of ps) assert.equal(p.line.t, 'waiting', p.name); };
/** From the line to a booth they both know about. */
async function matched(...ps) {
  const [a, b] = ps.length ? ps : await people('Ana', 'Theo');
  await a.look(); await b.look(); await meeting(a, b);
  a.say('sit'); b.say('sit');
  const { code } = await a.sees('booth'); assert.equal((await b.sees('booth')).code, code);
  return { a, b, code };
}
async function talking(...ps) { const m = await matched(...ps); await m.a.sit(m.code); await m.b.sit(m.code); await m.a.until(l => l.started_at, 'started'); return m; }

test('off is the default, and nobody can look', async () => {
  const [a] = await people('Ana');
  assert.deepEqual((await a.call('GET', '/matching')).data, { open: false });
  assert.equal(await a.knock(), 404);
  const r = await a.call('POST', '/matching/tester', { code: CODE });
  assert.deepEqual([r.status, r.headers.get('set-cookie')], [403, null]);
});

test('testers need the private link, and changing its code or turning it off lets nobody stay', async () => {
  await restart(TESTERS);
  const [a, b, c] = await people('Ana', 'Theo', 'Sam'), open = async p => (await p.call('GET', '/matching')).data.open;
  const answers = await Promise.all(['', 'x', CODE.slice(0, -1), CODE + '9', CODE.toUpperCase()].map(code => c.call('POST', '/matching/tester', { code })));
  for (const r of answers) assert.deepEqual([r.status, r.headers.get('set-cookie'), r.data], [403, null, answers[0].data]);
  for (const p of [a, b]) {
    const r = await p.call('POST', '/matching/tester', { code: CODE }); assert.equal(r.status, 204); p.keep(r);
    assert.match(r.headers.get('set-cookie'), /HttpOnly; SameSite=Lax/); assert.ok(!r.headers.get('set-cookie').includes(CODE));
  }
  c.cookies.push(`tong_tester=${CODE}`);
  assert.deepEqual([await open(a), await open(b), await open(c)], [true, true, false]);
  assert.equal(await c.knock(), 404);
  assert.equal(await a.knock('/matching/line', { origin: 'https://evil.example' }), 403);
  const { code } = await talking(a, b);

  // The same settings after a restart: the talk goes on.
  await restart(TESTERS);
  assert.equal((await a.call('POST', `/calls/${code}/join`)).status, 200);
  await restart({ ...TESTERS, MATCHING_CODE: 'another123456789' });
  assert.equal(await open(a), false); assert.equal(await a.knock(), 404);
  // Their talk ends as soon as either page reconnects, and they can still report.
  assert.equal(await a.knock(`/calls/${code}/live`), 410);
  assert.equal((await b.call('POST', `/calls/${code}/join`)).status, 410);
  assert.equal((await b.call('POST', `/calls/${code}/report`, { reason: 'rude' })).status, 204);

  await restart(TESTERS);
  const [d, e] = await people('Dan', 'Eve');
  for (const p of [d, e]) p.keep(await p.call('POST', '/matching/tester', { code: CODE }));
  const second = await matched(d, e);
  await restart();
  assert.equal(await open(d), false);
  assert.equal((await d.call('POST', `/calls/${second.code}/join`)).status, 410);
});

test('guessing the code runs out', async () => {
  await restart(TESTERS);
  const p = new Player(), codes = [];
  for (let i = 0; i < 21; i++) codes.push((await p.call('POST', '/matching/tester', { code: 'x' + i })).status);
  assert.deepEqual([codes[19], codes[20]], [403, 429]);
});

test('switched on, whoever has waited longest goes first', async () => {
  await restart(ON);
  const [a, b, c, d] = await people('Ana', 'Theo', 'Sam', 'Dan');
  assert.equal(await new Player().knock(), 401, 'a name and 18+ come first');
  // Ana blocked Theo long ago, so Sam is the first person Ana can meet.
  sql(`INSERT INTO blocks VALUES ('${a.id}', '${b.id}')`);
  await a.look(); await b.look(); await apart(a, b);
  assert.ok(a.line.since <= b.line.since && !a.line.next);
  await c.look(); await meeting(a, c); assert.equal(b.line.t, 'waiting');
  await d.look(); await meeting(b, d);
});

test('a blocked person waits without hearing why, whoever did the blocking', async () => {
  const [a, b, c] = await people('Ana', 'Theo', 'Sam');
  sql(`INSERT INTO blocks VALUES ('${b.id}', '${a.id}')`);
  await a.look(); await b.look(); await apart(a, b);
  assert.deepEqual(Object.keys(a.line).sort(), ['next', 'now', 'since', 't']);
  await c.look(); await meeting(a, c);
});

test('the same two don’t meet twice in a day, even after a skip and a restart', async () => {
  const [a, b, c] = await people('Ana', 'Theo', 'Sam');
  await a.look(); await b.look(); await meeting(a, b);
  const old = a.line.id;
  a.say('skip'); await b.next(); await a.sees('waiting'); await apart(a, b);
  assert.equal(a.line.next, false);
  // Ana waited longer, but skipping gave up the place. A late tap for Theo says nothing about Sam.
  await c.look(); await meeting(b, c);
  c.say('sit', old); a.say('sit', old); await sleep(100); assert.equal(c.line.sat, false);
  await Promise.all([a, b, c].map(p => p.close()));
  await restart(ON);
  await a.look(); await b.look(); await apart(a, b);
  await a.close(); await b.close();
  sql(`UPDATE meetings SET made_at = made_at - 86400000`);
  await a.look(); await b.look(); await meeting(a, b);
});

test('a second tab takes over, and is never your own partner', async () => {
  const [a, b] = await people('Ana', 'Theo');
  await a.look(); const first = a.ws, since = a.line.since; let last; first.onmessage = e => { last = JSON.parse(e.data); };
  await a.look(); await apart(a);
  assert.match(last.why, /another tab/); assert.equal(a.line.since, since, 'the place is kept');
  await b.look(); await meeting(a, b);
  // Mid-offer too: the new tab sees the same offer, and the old one closing doesn't end it.
  const { id } = a.line; await a.look(); assert.equal((await a.sees('meet')).id, id);
  await sleep(100); assert.equal(b.line.id, id);
});

test('they get a conversation neither did recently', async () => {
  const [a, b] = await people('Ana', 'Theo'), ago = h => Date.now() - h * 3_600_000;
  const did = (p, side, mission, h) => sql(`INSERT INTO calls (id, code, mission_id, ${side}, created_at, started_at, ended_at) VALUES (gen_random_uuid(), gen_random_uuid(), '${mission}', '${p.id}', 0, ${ago(h)}, ${ago(h)})`);
  did(a, 'host', 'friday-dinner', 1); did(b, 'guest', 'weekend-trip', 2); did(a, 'guest', 'movie-night', 30); did(b, 'host', 'friday-dinner', 50);
  const missions = JSON.parse(readFileSync(new URL('../crates/core/content/missions.json', import.meta.url))).map(m => m.id);
  missions.filter(m => !['friday-dinner', 'weekend-trip', 'movie-night'].includes(m)).forEach(m => did(b, 'host', m, 3));
  await a.look(); await b.look(); await meeting(a, b);
  assert.deepEqual([a.line.mission_id, b.line.mission_id], ['movie-night', 'movie-night']);
});

test('closing the page leaves the line, and mid-offer the other goes back to the front', async () => {
  const [a, b, c, d] = await people('Ana', 'Theo', 'Sam', 'Dan');
  await a.look(); await a.close(); await sleep(100);
  await b.look(); await apart(b);
  await c.look(); await meeting(b, c);
  // Sam had already sat down, and hears the same as after a skip.
  c.say('sit'); await sleep(50); assert.equal(c.line.sat, true); assert.equal(b.line.sat, false, 'nobody is rushed');
  await d.look(); await b.close();
  await meeting(c, d);
});

test('whoever doesn’t sit down in time leaves the line, and the other goes first', async () => {
  const [a, b, c, d] = await people('Ana', 'Theo', 'Sam', 'Dan');
  await a.look(); await b.look(); await meeting(a, b);
  assert.ok(Math.abs(a.line.until - a.line.now - SIT) < 100);
  b.say('sit');
  assert.match((await a.sees('out')).why, /in time/);
  await b.next();
  await c.look(); await meeting(b, c);
  // Neither: both are out, and nobody is matched with a page that isn't being looked at.
  await Promise.all([b.sees('out'), c.sees('out')]);
  await d.look(); await apart(d);
});

test('deleting your data takes you out of the line and out of an offer', async () => {
  const [a, b, c] = await people('Ana', 'Theo', 'Sam');
  await a.look(); await a.call('DELETE', '/me');
  await b.look(); await apart(b);
  await c.look(); await meeting(b, c);
  assert.equal((await c.call('DELETE', '/me')).status, 204);
  await b.next(); assert.equal(sql(`SELECT count(*) FROM meetings WHERE '${b.id}' IN (one, two)`), '0');
});

test('blocking someone ends an offer with them', async () => {
  const [a, b, c] = await people('Ana', 'Theo', 'Sam');
  // They know each other from a link, and Theo blocks Ana from that call just as Tong offers them to each other.
  const { data: { code } } = await a.call('POST', '/calls', {}); await b.call('POST', `/calls/${code}/join`);
  await a.look(); await b.look(); await meeting(a, b); a.say('sit');
  await b.call('POST', `/calls/${code}/report`, { reason: '' });
  await a.next(); await b.next(); await apart(a, b);
  await c.look(); await meeting(a, c);
  // And if the block lands as both are sitting down, there is no booth.
  const [d, e] = await people('Dan', 'Eve');
  await b.close(); await d.look(); await e.look(); await meeting(d, e);
  sql(`INSERT INTO blocks VALUES ('${e.id}', '${d.id}')`);
  d.say('sit'); e.say('sit'); await d.next(); await e.next(); await apart(d, e);
});

test('many people at the same moment: everyone gets exactly one partner and one booth', async () => {
  const ps = await people(...Array.from({ length: 16 }, (_, i) => `P${i}`));
  await Promise.all(ps.map(p => p.look())); await Promise.all(ps.map(p => p.sees('meet')));
  const offers = Map.groupBy(ps, p => p.line.id);
  assert.equal(offers.size, 8);
  for (const [a, b] of offers.values()) await meeting(a, b);
  ps.forEach(p => p.say('sit')); await Promise.all(ps.map(p => p.sees('booth')));
  for (const [a, b] of offers.values()) assert.equal(a.line.code, b.line.code);
  assert.equal(new Set(ps.map(p => p.line.code)).size, 8);
  const ids = ps.map(p => `'${p.id}'`);
  assert.equal(sql(`SELECT count(*) FROM calls WHERE matched AND host IN (${ids}) AND guest IN (${ids})`), '8');
});

test('a matched booth is for two, by voice, and isn’t an invite', async () => {
  const { a, b, code } = await matched(), [c] = await people('Sam');
  for (const p of [c, new Player()]) assert.equal((await p.call('GET', `/calls/${code}`)).status, 404);
  assert.equal((await c.call('POST', `/calls/${code}/join`)).status, 404); assert.equal(await c.knock(`/calls/${code}/live`), 404);
  for (const [p, other] of [[a, 'Theo'], [b, 'Ana']]) {
    const { data } = await p.call('GET', `/calls/${code}`);
    assert.deepEqual([data.host, data.mine, data.open, data.guest, data.matched], [other, false, true, null, true]);
    assert.ok((await p.call('PUT', `/calls/${code}/mission`, { mission_id: 'movie-night' })).status >= 400);
  }
  // Inviting a friend still opens a booth of its own, with a camera.
  const invite = (await a.call('POST', '/calls', {})).data; assert.notEqual(invite.code, code); assert.equal(invite.matched, false);
  const sources = seat => JSON.parse(Buffer.from(seat.token.split('.')[1], 'base64url')).video.canPublishSources;
  assert.deepEqual(sources((await a.call('POST', `/calls/${invite.code}/join`)).data), ['camera', 'microphone']);

  await a.sit(code); await b.sit(code);
  for (const p of [a, b]) assert.deepEqual(sources(p.seat), ['microphone']);
  let l = await a.until(l => l.started_at, 'started');
  assert.deepEqual([l.people.map(p => p.record), l.recording], [[false, false], false], 'recording starts at no');
  assert.equal((await a.call('POST', `/calls/${code}/help`)).status, 200);
  const record = (p, yes) => p.booth.send(JSON.stringify({ t: 'record', yes }));
  record(a, true); l = await b.until(l => l.people.some(p => p.record), 'one yes'); assert.equal(l.recording, false);
  record(b, true); await a.until(l => l.recording, 'two yeses');
  // A seat that empties for good is never up for grabs.
  await b.call('DELETE', '/me');
  assert.equal((await c.call('POST', `/calls/${code}/join`)).status, 404);
  assert.equal((await a.call('PUT', `/calls/${code}/mission`, { mission_id: 'movie-night' })).status, 409);
});

test('reporting ends a matched call, and they never meet again', async () => {
  const { a, b, code } = await talking();
  assert.equal((await b.call('POST', `/calls/${code}/report`, { reason: 'rude' })).status, 204);
  await a.until(l => l.ended, 'ended');
  sql(`DELETE FROM meetings`);
  await a.look(); await b.look(); await apart(a, b);
});

test('if the other person never reaches the booth, you go back to the front', async () => {
  const { a, b, code } = await matched(), [c, d] = await people('Sam', 'Dan');
  await a.sit(code); await a.until(l => l.people.length === 2, 'alone');
  await b.close();
  sql(`UPDATE calls SET created_at = created_at - 46000 WHERE code = '${code}'`);
  for (let i = 0; i < 120 && !a.live.ended; i++) await sleep(100);
  assert.ok(a.live.ended);
  sql(`INSERT INTO blocks VALUES ('${c.id}', '${d.id}')`);
  sql(`INSERT INTO meetings VALUES ('${a.id}', '${d.id}', ${Date.now()})`);
  await d.look(); await a.look(); await a.next(); assert.equal(d.line.next, false);
  await c.look(); await meeting(a, c);
  await Promise.all([a, c, d].map(p => p.close()));

  // Leaving on purpose does the same for the other person, and nothing for the one who left.
  const two = await matched(); await two.a.sit(two.code); await two.b.call('POST', `/calls/${two.code}/end`);
  await two.a.look(); await two.a.next(); await two.b.look(); assert.equal(two.b.line.next, false);
});

test('there’s a limit to how many people you meet in an hour, and to calls in a day', async () => {
  const [a, b, c] = await people('Ana', 'Theo', 'Sam');
  sql(`INSERT INTO meetings SELECT '${a.id}', '${c.id}', ${Date.now()} FROM generate_series(1, 9)`);
  await b.look(); await a.look(); await meeting(a, b);
  a.say('skip'); assert.match((await a.sees('out')).why, /this hour/);
  await a.look(); assert.match((await a.sees('out')).why, /this hour/);
  assert.equal(b.line.t, 'waiting');
  sql(`UPDATE meetings SET made_at = made_at - 3600000`);
  await a.look(); assert.equal(a.line.t, 'waiting');
  await restart({ ...ON, CALLS_PER_DAY: '0' });
  await c.look(); assert.match((await c.sees('out')).why, /tomorrow/);
  await restart(ON);
});

test('“Talk to them again?” stays private until both say yes', async () => {
  const { a, b, code } = await talking(), id = a.seat.call_id, [c] = await people('Sam');
  const answer = (p, yes, call = id) => p.call('PUT', `/recaps/${call}/again`, { yes });
  assert.equal((await answer(a, true)).status, 200);
  assert.equal(sql(`SELECT host_again IS NULL AND guest_again IS NULL FROM calls WHERE id = '${id}'`), 't', 'not before the call ends');
  await a.call('POST', `/calls/${code}/end`);
  const again = async p => { const one = (await p.call('GET', `/recaps/${id}`)).data.again; assert.deepEqual((await p.call('GET', '/recaps')).data.find(r => r.call_id === id).again, one); return one; };
  const sees = (ask, mine, both) => ({ ask, mine, both });
  assert.deepEqual([await again(a), await again(b)], [sees(true, null, false), sees(true, null, false)]);
  assert.deepEqual((await answer(a, true)).data, sees(true, true, false));
  assert.deepEqual(await again(b), sees(true, null, false), 'a yes isn’t passed on');
  await answer(b, false); assert.deepEqual(await again(a), sees(true, true, false), 'neither is a no');
  await answer(b, true);
  assert.deepEqual([await again(a), await again(b)], [sees(true, true, true), sees(true, true, true)]);
  // Nobody else, and not about a friend you invited.
  assert.equal((await answer(c, true)).status, 404);
  const { data: link } = await a.call('POST', '/calls', {}); await a.sit(link.code); await c.sit(link.code); await a.until(l => l.started_at, 'started');
  await a.call('POST', `/calls/${link.code}/end`);
  assert.equal((await a.call('GET', `/recaps/${a.seat.call_id}`)).data.again, null); assert.equal((await answer(a, true, a.seat.call_id)).status, 404);

  // A block takes the yes back. Only the person who blocked stops being asked.
  await b.call('POST', `/calls/${code}/report`, { reason: '' });
  assert.deepEqual([await again(a), await again(b)], [sees(true, true, false), sees(false, true, false)]);
  await b.call('DELETE', '/me'); assert.deepEqual(await again(a), sees(false, true, false));
});

test('it won’t start with a switch it doesn’t understand, and says so loudly when it’s on', () => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const run = env => spawnSync(root + 'target/debug/tong-server', { cwd: root, encoding: 'utf8', timeout: 3_000, env: { ...process.env, MATCHING_CODE: '', LISTEN: '127.0.0.1:0', DATABASE_URL: `postgres://tong:tong-local@127.0.0.1:5433/tong_matching`, ...env } });
  for (const env of [{ MATCHING: 'yes' }, { MATCHING: 'testers' }, { MATCHING: 'testers', MATCHING_CODE: 'short' }]) { const r = run(env); assert.equal(r.status, 1); assert.match(r.stderr, /MATCHING/); assert.ok(!(r.stderr + r.stdout).includes('short')); }
  assert.match(run(ON).stdout, /WARN.*MATCHING IS ON/);
  assert.ok(!run(TESTERS).stdout.includes(CODE));
});
