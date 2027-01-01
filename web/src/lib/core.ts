// The shared rules from crates/core, running in the browser, so practice works without signal.
import init, * as wasm from './wasm/tong_wasm.js';
import type { Exercise } from './types/Exercise.ts';
import type { Grade } from './types/Grade.ts';
import type { Mission } from './types/Mission.ts';
import type { Moment } from './types/Moment.ts';
import type { Outcome } from './types/Outcome.ts';
import type { Situation } from './types/Situation.ts';

export let situations: Situation[] = [];
export let missions: Mission[] = [];

export async function load({ fetch }: { fetch: typeof globalThis.fetch }) {
	if (missions.length) return;
	await init({ module_or_path: fetch(new URL('./wasm/tong_wasm_bg.wasm', import.meta.url)) });
	situations = JSON.parse(wasm.situations());
	missions = JSON.parse(wasm.missions());
}
export const grade = (x: Exercise, answer: string): Grade => JSON.parse(wasm.grade(JSON.stringify(x), answer));
export const words = (phrase: string): string => wasm.words(phrase);
export const missed = (id: string, situation: string, now: number): Moment => JSON.parse(wasm.missed(id, situation, now));
export const answer = (m: Moment, o: Outcome, now: number): Moment => JSON.parse(wasm.answer(JSON.stringify(m), JSON.stringify(o), now));
