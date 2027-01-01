import { get, writable } from 'svelte/store';

const key = 'tong.haptics';
const pulses = {
	step: 8,
	press: 14,
	success: [9, 42, 14],
	match: [12, 62, 20]
};
export type Touch = keyof typeof pulses;

const web = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function'
	&& navigator.maxTouchPoints > 0;
let native: ((kind: Touch) => Promise<void>) | undefined;
export const hasHaptics = writable(web);

export function useNativeHaptics(play: (kind: Touch) => Promise<void>) {
	native = play;
	hasHaptics.set(true);
}

function preference() {
	try {
		const stored = localStorage.getItem(key);
		if (stored !== null) return stored === 'on';
	} catch { /* Preferences can remain in memory. */ }
	return typeof window !== 'undefined' && !matchMedia('(prefers-reduced-motion: reduce)').matches;
}
export const hapticsOn = writable(preference());

export function setHaptics(on: boolean) {
	hapticsOn.set(on);
	try { localStorage.setItem(key, on ? 'on' : 'off'); } catch { /* Private browsing. */ }
	if (on) haptic('step');
}

export function syncHaptics(event: StorageEvent) {
	if (event.key === key || event.key === null) hapticsOn.set(preference());
}

// Never wait for a motor, repeat a delayed sound, or buzz on every keystroke.
let last = -Infinity;
export function haptic(kind: Touch) {
	if ((!native && !web) || document.hidden || !get(hapticsOn)) return;
	const now = performance.now();
	if (now - last < 55 && (kind === 'step' || kind === 'press')) return;
	last = now;
	try {
		if (native) void native(kind).catch(() => {});
		else navigator.vibrate(pulses[kind]);
	} catch { /* The browser or OS may deny vibration. */ }
}

export function touchControl(control: Element) {
	if (control.matches('[data-haptic=none], [aria-current=page], .dock [aria-pressed=true], .tabs [aria-pressed=true]')) return;
	if (control.matches('[data-haptic=press], .start, [data-cue=press]')) haptic('press');
	else if (control.matches('[data-haptic=step], nav a, nav button, .dock button, .tabs button, .scrub button, [aria-pressed], [role=switch], input[type=checkbox]')) haptic('step');
}
