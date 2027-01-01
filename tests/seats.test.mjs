// Save them a seat: another talk with the same partner. Run with: node --test tests/seats.test.mjs
// Needs the database from compose.yaml and a built server (cargo build).
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { sleep, start } from './server.mjs';

const PORT = 8093, API = `http://127.0.0.1:${PORT}/api`, HOUR = 3_600_000, DAY = 24 * HOUR, ON = { MATCHING: 'on' };
let sql, restart, stop;
before(async () => { ({ sql, restart, stop } = await start(PORT, 'tong_seats', { ...ON, SIGN_UPS_PER_HOUR: '500', CALLS_PER_DAY: '500' })); });
after(() => stop?.());

class Player {
  async signUp(name) { const r = await this.call('POST', '/players', { name, adult: true, tz: 0 }); this.cookie = r.headers.get('set-cookie').split(';')[0]; this.id = r.data.id; this.name = name; return this; }
  async call(method, path, body) {
    const r = await fetch(API + path, { method, body: body && JSON.stringify(body), headers: { ...(body && { 'content-type': 'application/json' }), ...(this.cookie && { cookie: this.cookie }) } });
    const text = await r.text();
    return { status: r.status, headers: r.headers, data: text ? JSON.parse(text) : null };
  }
  async ok(...how) { const r = await this.call(...how); assert.ok(r.status < 300, `${how.slice(0, 2)}: ${r.status} ${r.data?.message}`); return r.data; }
  join(code) { return this.call('POST', `/calls/${code}/join`); }
  async sit(code) {
    const r = await this.join(code); assert.equal(r.status, 200, r.data?.message);
    this.seat = r.data; this.live = null;
    const ws = this.ws = new WebSocket(`ws://127.0.0.1:${PORT}/api/calls/${code}/live`, { headers: { cookie: this.cookie } });
    ws.onmessage = e => { this.live = JSON.parse(e.data); };
    await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
    await this.until(() => true, 'the booth');
  }
  record(yes) { this.ws.send(JSON.stringify({ t: 'record', yes })); }
  async away() { await new Promise(ok => { this.ws.onclose = ok; this.ws.close(); }); await sleep(100); }
  async until(f, what) { for (let i = 0; i < 300; i++) { if (this.live && f(this.live)) return this.live; await sleep(50); } assert.fail(`never saw: ${what}. Last: ${JSON.stringify(this.live)}`); }
  save(talk, body = {}) { return this.call('POST', `/recaps/${talk}/again`, body); }
  async home() { return this.ok('GET', '/seat'); }
  async recap(talk) { return this.ok('GET', `/recaps/${talk}/again`); }
  async sees(talk) { return (await this.recap(talk))?.code ?? null; }
}
const people = (...names) => Promise.all(names.map(n => new Player().signUp(n)));
const TAKEN = [409, 'This seat is taken.'], said = r => [r.status, r.data?.message];
/** Two people finish a talk. `strangers` were matched by Tong, and both say yes to another one. */
async function talked({ strangers = false, yes = [true, true], pair } = {}) {
  const [a, b] = pair ?? await people('Ana', 'Theo');
  const { code } = await a.ok('POST', '/calls', { mission_id: 'friday-dinner' });
  if (strangers) { await b.join(code); sql(`UPDATE calls SET matched = true WHERE code = '${code}'`); }
  await a.sit(code); await b.sit(code); await a.until(l => l.started_at, 'started');
  const id = a.seat.call_id;
  await a.ok('POST', `/calls/${code}/end`); await b.until(l => l.ended, 'ended');
  if (strangers) for (const [p, y] of [[a, yes[0]], [b, yes[1]]]) if (y !== null) await p.ok('PUT', `/recaps/${id}/again`, { yes: y });
  return { a, b, id, code };
}
const age = (code, ms) => sql(`UPDATE calls SET created_at = created_at - ${ms}, started_at = started_at - ${ms} WHERE code = '${code}'`);
const count = (a, b) => +sql(`SELECT count(*) FROM calls WHERE host IN ('${a.id}', '${b.id}') AND saved_for IN ('${a.id}', '${b.id}')`);

test('a saved seat shows on the partner’s Home, and only they can take it', async () => {
  const { a, b, id } = await talked(), [c] = await people('Sam');
  assert.equal(await b.home(), null); assert.equal(await a.recap(id), null);
  const r = await a.save(id, { mission_id: 'movie-night' }); assert.equal(r.status, 200);
  const { code } = r.data;
  assert.deepEqual(r.data, { code, mission_id: 'movie-night', host: 'Ana', mine: true, open: true, guest: null, here: false, matched: false, saved_for: 'Theo' });
  assert.deepEqual(await a.recap(id), r.data);
  assert.deepEqual(await b.home(), { ...r.data, mine: false }); assert.equal(await a.home(), null); assert.equal(await c.home(), null);

  for (const p of [c, new Player()]) {
    assert.deepEqual(said(await p.call('GET', `/calls/${code}`)), TAKEN);
    if (p.cookie) assert.deepEqual(said(await p.join(code)), TAKEN);
  }
  for (const [path, body] of [['end'], ['report', { reason: 'x' }]]) assert.equal((await c.call('POST', `/calls/${code}/${path}`, body)).status, 404);
  assert.equal(sql(`SELECT guest IS NULL AND ended_at IS NULL FROM calls WHERE code = '${code}'`), 't');

  await a.sit(code); assert.equal((await b.home()).here, true);
  await b.sit(code); const l = await a.until(l => l.started_at, 'started');
  assert.deepEqual(l.people.map(p => [p.name, p.record]), [['Ana', false], ['Theo', false]]);
  const sources = JSON.parse(Buffer.from(b.seat.token.split('.')[1], 'base64url')).video.canPublishSources; assert.deepEqual(sources, ['camera', 'microphone']);
  assert.equal(await b.home(), null); assert.equal(await a.recap(id), null);
  await a.ok('POST', `/calls/${code}/end?keep=true`); await b.until(l => l.ended, 'a talk that started ends');
  assert.equal((await b.call('GET', `/recaps/${b.seat.call_id}`)).status, 200);
});

test('only the two people from a talk that’s over can save a seat', async () => {
  const { a, b, id } = await talked(), [c] = await people('Sam');
  for (const p of [c, new Player()]) assert.ok([401, 404].includes((await p.save(id)).status));
  assert.equal((await a.save(crypto.randomUUID())).status, 404);
  assert.equal((await a.save(id, { mission_id: 'nope' })).status, 422);
  const { code } = await a.ok('POST', '/calls', {}); await a.sit(code); await b.sit(code); await a.until(l => l.started_at, 'started');
  assert.equal((await a.save(a.seat.call_id)).status, 404, 'not while they’re still talking');
  await a.ok('POST', `/calls/${code}/end`);
  // Without a pick it's the one these two did least recently, and nobody can sit down for someone else.
  const seat = (await b.save(id)).data; assert.equal(seat.mission_id, 'movie-night'); assert.equal((await a.home()).host, 'Theo');
});

test('a block and a deleted account get the same answer, whoever did the blocking', async () => {
  const answers = [];
  for (const strangers of [false, true]) for (const gone of [(a, b) => sql(`INSERT INTO blocks VALUES ('${b.id}', '${a.id}')`), (a, b) => sql(`INSERT INTO blocks VALUES ('${a.id}', '${b.id}')`), (a, b) => b.ok('DELETE', '/me')]) {
    const { a, b, id } = await talked({ strangers }); await gone(a, b);
    const r = await a.save(id); answers.push(said(r)); assert.equal(count(a, b), 0);
  }
  assert.equal(answers[0][0], 403); for (const x of answers) assert.deepEqual(x, answers[0]);

  // Even right after a seat, when anyone else would hear that there was one today.
  const { a, b, id } = await talked(), { code } = (await a.save(id)).data;
  await b.ok('POST', `/calls/${code}/report`, { reason: '' });
  assert.deepEqual(said(await a.save(id)), answers[0]);
  // The recap doesn't give it away either. Whoever did the blocking isn't offered a seat.
  assert.equal(await a.recap(id), null); assert.equal((await b.call('GET', `/recaps/${id}/again`)).status, 404);
});

test('blocking or reporting from Home closes the seat for good', async () => {
  const { a, b, id } = await talked(), { code } = (await a.save(id)).data;
  await a.sit(code);
  await b.ok('POST', `/calls/${code}/report`, { reason: 'rude' });
  await a.until(l => l.ended, 'closed'); assert.equal(await b.home(), null);
  assert.equal(sql(`SELECT reported FROM reports WHERE reporter = '${b.id}'`), a.id);
  assert.equal((await b.join(code)).status, 410);
  // A block from any other call the two had closes it too, in both directions.
  const two = await talked(), seat = (await two.b.save(two.id)).data;
  await two.b.ok('POST', `/calls/${two.code}/report`, { reason: '' });
  assert.equal(await two.a.home(), null); assert.equal((await two.a.join(seat.code)).status, 410);
  // So does one that lands just as the other person saves.
  for (let i = 0; i < 8; i++) {
    const t = await talked(); await Promise.all([t.a.save(t.id), t.b.ok('POST', `/calls/${t.code}/report`, { reason: '' })]);
    assert.equal(await t.b.home(), null); assert.equal(await t.a.recap(t.id), null);
  }
});

test('the two share one open seat, even if both save at once', async () => {
  const { a, b, id } = await talked();
  const all = await Promise.all(Array.from({ length: 12 }, (_, i) => (i % 2 ? a : b).save(id)));
  assert.deepEqual([...new Set(all.map(r => r.status))], [200]); assert.equal(new Set(all.map(r => r.data.code)).size, 1);
  assert.equal(count(a, b), 1);
  const host = all[0].data.host === 'Theo' ? b : a, other = host === a ? b : a;
  assert.deepEqual([(await host.save(id)).data.mine, (await other.save(id)).data.mine], [true, false]);
  assert.equal(await other.sees(id), (await other.home()).code);
});

test('one seat a day for each pair, unless they’ve talked since', async () => {
  const { a, b, id, code: talk } = await talked(); age(talk, 2 * DAY); const { code } = (await a.save(id)).data;
  // "Not now" ends it, without ever sitting down.
  await b.ok('POST', `/calls/${code}/end`); assert.equal(await b.home(), null);
  for (const p of [a, b]) { const r = await p.save(id); assert.equal(r.status, 429); assert.match(r.data.message, /tomorrow/); }
  age(code, 23 * HOUR); assert.equal((await a.save(id)).status, 429);
  age(code, 2 * HOUR); const next = (await a.save(id)).data; assert.notEqual(next.code, code);

  await b.ok('POST', `/calls/${next.code}/end`); assert.equal((await b.save(id)).status, 429);
  await talked({ pair: [b, a] }); assert.equal((await b.save(id)).status, 200, 'they talked by link');
  const { code: third } = await a.home(); await a.sit(third); await b.sit(third); await a.until(l => l.started_at, 'started'); await a.ok('POST', `/calls/${third}/end`);
  assert.equal((await a.save(id)).status, 200, 'they used the seat');
  // Others aren't affected.
  const { id: with_c } = await talked({ pair: [a, (await people('Sam'))[0]] }); assert.equal((await a.save(with_c)).status, 200);
});

test('a seat lasts a week, and walking out of the booth keeps it', async () => {
  const { a, b, id } = await talked(), { code } = (await a.save(id)).data;
  for (const p of [a, b]) { await p.sit(code); await p.ok('POST', `/calls/${code}/end?keep=true`); await p.away(); }
  assert.equal((await b.home()).code, code); assert.equal(await a.sees(id), code);
  // Much longer than an ordinary link lasts, and past a restart.
  age(code, 6 * DAY); await restart(); await sleep(300);
  assert.equal((await b.home()).code, code); assert.equal((await b.join(code)).status, 200);
  // Someone who sat down before can still turn it down.
  await b.ok('POST', `/calls/${code}/end`); assert.equal((await a.join(code)).status, 410);

  const two = await talked(), late = (await two.a.save(two.id)).data.code;
  await two.a.sit(late); age(late, 7 * DAY);
  assert.equal(await two.b.home(), null); assert.equal(await two.a.recap(two.id), null);
  await two.a.until(l => l.ended, 'a week is over');
});

test('recording starts at no for both, on every visit', async () => {
  const { a, b, id } = await talked(), { code } = (await a.save(id)).data, yes = () => sql(`SELECT host_records, guest_records FROM calls WHERE code = '${code}'`);
  await a.sit(code); a.record(true); await a.until(l => l.people[0].record, 'a yes');
  await a.join(code); assert.equal(yes(), 't|f', 'reconnecting while you sit there keeps it');
  await a.away(); await b.sit(code); b.record(true); await b.until(l => l.people[1].record, 'a yes');
  await a.sit(code); const l = await b.until(l => l.started_at, 'started');
  assert.deepEqual([l.recording, l.people.map(p => p.record)], [false, [false, true]]);
  a.record(true); await b.until(l => l.recording, 'two yeses');
  // A reload during the talk doesn't take it back.
  await a.away(); await a.join(code); assert.equal(yes(), 't|t');
});

test('the host can change the conversation until the partner sits down, and Invite never hands out the seat', async () => {
  for (const strangers of [false, true]) {
    const { a, b, id } = await talked({ strangers }), { code } = (await a.save(id)).data;
    const change = (p, mission_id) => p.call('PUT', `/calls/${code}/mission`, { mission_id });
    assert.equal((await change(a, 'weekend-trip')).data.mission_id, 'weekend-trip'); assert.equal((await b.home()).mission_id, 'weekend-trip');
    assert.ok((await change(b, 'movie-night')).status >= 400);
    const invite = await a.ok('POST', '/calls', {}); assert.notEqual(invite.code, code); assert.equal(invite.saved_for, null);
    await b.sit(code); assert.notEqual((await a.ok('POST', '/calls', {})).code, code, 'not even while they wait in it');
    assert.equal((await change(a, 'movie-night')).status, 409);
    assert.equal((await a.ok('GET', `/calls/${code}`)).guest, 'Theo');
  }
});

test('deleting your account ends your unused seats first, so nobody else can take them', async () => {
  for (const leaver of ['a', 'b']) {
    const t = await talked(), { code } = (await t.a.save(t.id)).data, stays = leaver === 'a' ? t.b : t.a, [c] = await people('Sam');
    if (stays === t.a) await t.a.sit(code);
    await t[leaver].ok('DELETE', '/me');
    if (stays === t.a) await t.a.until(l => l.ended, 'closed');
    assert.equal(sql(`SELECT ended_at IS NOT NULL FROM calls WHERE code = '${code}'`), 't');
    assert.equal(await stays.home(), null); assert.ok((await c.join(code)).status >= 400);
    assert.notEqual((await stays.ok('POST', '/calls', {})).code, code);
  }
  // Halfway through the talk, the empty seat isn't free either.
  const { a, b, id } = await talked(), { code } = (await a.save(id)).data, [c] = await people('Sam');
  await a.sit(code); await b.sit(code); await a.until(l => l.started_at, 'started'); await b.ok('DELETE', '/me');
  assert.equal((await c.join(code)).status, 409);
  // Deleting and saving at the same moment leaves nothing open.
  for (let i = 0; i < 8; i++) {
    const t = await talked(); const [r] = await Promise.all([t.a.save(t.id), t.b.call('DELETE', '/me')]);
    assert.ok([200, 403].includes(r.status), String(r.status)); assert.equal(sql(`SELECT count(*) FROM calls WHERE host = '${t.a.id}' AND guest IS NULL AND ended_at IS NULL`), '0');
  }
});

test('strangers need a yes from both, and stay voice only', async () => {
  for (const yes of [[null, null], [true, null], [null, true], [true, false]]) {
    const { a, b, id } = await talked({ strangers: true, yes });
    const r = await a.save(id); assert.equal(r.status, 403); assert.match(r.data.message, /both/); assert.equal(count(a, b), 0);
    // A block in the meantime doesn't change what they hear.
    sql(`INSERT INTO blocks VALUES ('${b.id}', '${a.id}')`); assert.deepEqual(said(await a.save(id)), said(r));
  }
  const { a, b, id } = await talked({ strangers: true }), { data: seat } = await a.save(id);
  assert.deepEqual([seat.matched, seat.mine, seat.saved_for], [true, true, 'Theo']);
  const [c] = await people('Sam'); assert.deepEqual(said(await c.join(seat.code)), TAKEN);
  await a.sit(seat.code);
  // Nothing about the line applies: it isn't over after 45 seconds, and nobody is owed a place.
  age(seat.code, HOUR); await sleep(11_000); assert.equal(a.live.ended, false);
  await b.sit(seat.code); await a.until(l => l.started_at, 'started');
  for (const p of [a, b]) assert.deepEqual(JSON.parse(Buffer.from(p.seat.token.split('.')[1], 'base64url')).video.canPublishSources, ['microphone']);
  await a.ok('POST', `/calls/${seat.code}/end`);
  // The next one takes two new yeses.
  const talk = a.seat.call_id; assert.match((await b.save(talk)).data.message, /both/);
  for (const p of [a, b]) await p.ok('PUT', `/recaps/${talk}/again`, { yes: true });
  assert.equal((await b.save(talk)).data.matched, true);
});

test('switching matching off closes strangers’ seats, not friends’', async () => {
  const s = await talked({ strangers: true }), f = await talked(), { code } = (await s.a.save(s.id)).data, friends = (await f.a.save(f.id)).data.code;
  const other = await talked({ strangers: true });
  await restart({ MATCHING: 'off' });
  assert.equal(await s.b.home(), null); assert.equal((await f.b.home()).code, friends);
  assert.equal((await s.a.call('GET', `/recaps/${s.id}/again`)).status, 404);
  assert.equal((await other.a.save(other.id)).status, 403); assert.equal((await s.a.save(s.id)).status, 403);
  assert.equal((await s.b.join(code)).status, 410); assert.equal((await f.b.join(friends)).status, 200);
  await restart();
  assert.equal(await s.b.home(), null, 'over for good');
});

test('the usual limits apply', async () => {
  const { a, b, id } = await talked();
  const invites = (p, n, more = '') => sql(`INSERT INTO calls (id, code, mission_id, host, ${more ? 'saved_for, ' : ''}created_at, ended_at) SELECT gen_random_uuid(), gen_random_uuid(), 'movie-night', '${p.id}', ${more}${Date.now()}, 1 FROM generate_series(1, ${n})`);
  const [c] = await people('Sam'); invites(a, 10); invites(a, 9, `'${c.id}', `);
  const r = await a.save(id); assert.equal(r.status, 429); assert.match(r.data.message, /a lot of invites/);
  assert.equal((await a.call('POST', '/calls', {})).status, 429);
  const seat = (await b.save(id)).data; assert.equal((await a.save(id)).data.code, seat.code, 'finding the seat you have is free');

  // Everyone's limit counts an old seat on the day it's used.
  const two = await talked(), old = (await two.a.save(two.id)).data.code;
  sql(`UPDATE calls SET created_at = 0, started_at = NULL WHERE code <> '${old}'`); sql(`UPDATE calls SET started_at = 1 WHERE id = '${two.id}'`); age(old, 3 * DAY);
  await restart({ ...ON, CALLS_PER_DAY: '1' });
  await two.a.sit(old); await two.b.sit(old); await two.a.until(l => l.started_at, 'started'); await two.a.ok('POST', `/calls/${old}/end`);
  const full = await two.a.save(two.id); assert.equal(full.status, 429); assert.match(full.data.message, /Every booth is taken/);
  await restart();
});

test('with several seats, Home shows one: where someone is waiting, then the oldest', async () => {
  const [b, ...hosts] = await people('Theo', 'Ana', 'Sam', 'Dan'), codes = [];
  for (const h of hosts) { const { id } = await talked({ pair: [h, b] }); codes.push((await h.save(id)).data.code); }
  assert.equal((await b.home()).host, 'Ana');
  await hosts[1].sit(codes[1]); assert.deepEqual([(await b.home()).host, (await b.home()).here], ['Sam', true]);
  await hosts[1].away(); await b.ok('POST', `/calls/${codes[0]}/end`);
  assert.equal((await b.home()).host, 'Sam');
});
