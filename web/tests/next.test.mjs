// What Home puts first, as a plain function. Run with: npm run test:next
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextThing } from '../src/lib/next.ts';

const DAY = 86_400_000, NOW = 100 * DAY;
const seat = { code: 'abc' };
const recap = (call_id, more) => ({ call_id, status: 'ready', started_at: NOW - DAY, fixes: [], turns: [], ...more });
const moment = (id, due_at, misses = 0, closed_at = null) => ({ id, closed_at, review: { due_at, misses } });
/** What Home would show: its kind, and which one. */
const pick = known => { const n = nextThing({ seat: null, recaps: [], opened: [], moments: [], ...known }, NOW); return n && `${n.kind} ${n.seat?.code ?? n.recap?.call_id ?? n.moment.id}`; };

test('a saved seat, then a recap, then a moment, then nothing', () => {
 const all = { seat, recaps: [recap('r')], moments: [moment('m', NOW)] };
 assert.equal(pick(all), 'seat abc');
 assert.equal(pick({ ...all, seat: null }), 'recap r');
 assert.equal(pick({ ...all, seat: null, opened: ['r'] }), 'moment m');
 assert.equal(pick({}), null);
});

test('only a finished recap with something in it', () => {
 const fixes = [{}], turns = [{}];
 assert.equal(pick({ recaps: [recap('a', { status: 'working', fixes })] }), null);
 for (const status of ['help_only', 'failed']) {
  assert.equal(pick({ recaps: [recap('a', { status })] }), null);
  assert.equal(pick({ recaps: [recap('a', { status, fixes })] }), 'recap a');
  assert.equal(pick({ recaps: [recap('a', { status, turns })] }), 'recap a');
 }
});

test('several unopened recaps come one at a time, the newest first, for a week', () => {
 const recaps = [recap('c', { status: 'working' }), recap('b'), recap('a', { started_at: NOW - 6 * DAY }), recap('old', { started_at: NOW - 7 * DAY })];
 assert.equal(pick({ recaps }), 'recap b');
 assert.equal(pick({ recaps, opened: ['b'] }), 'recap a');
 assert.equal(pick({ recaps, opened: ['b', 'a'] }), null);
});

test('the moment you miss most, then the one that has waited longest', () => {
 const moments = [moment('later', NOW + 1, 9), moment('closed', NOW - DAY, 9, NOW), moment('new', NOW), moment('old', NOW - DAY), moment('hard', NOW, 2)];
 assert.equal(pick({ moments }), 'moment hard');
 assert.equal(pick({ moments: moments.slice(0, 4) }), 'moment old');
 assert.equal(pick({ moments: moments.slice(0, 2) }), null);
});
