import { writable } from 'svelte/store'
import { contact } from './contact.js'
import { syncHaptics, touchControl } from './haptics'

// The app and demo share this one preference. No personal or practice data
// crosses the boundary between a rehearsal and a call.
const KEY = 'tong.sound'
function read() {
  try {
    const value = localStorage.getItem(KEY)
    if (value !== null) return value === 'on'
    return JSON.parse(localStorage.getItem('tong.diner.v1') || '{}').sound !== false
  } catch {
    return true
  }
}
let enabled = read()
export const audible = writable(enabled)
// A direct link into the flight can have sound enabled in preferences
// without a playback gesture. Track the audio device separately.
export const playback = writable('idle')
let ctx, output, opening, quiet = false, last = -1
const samples = new Map()
const level = () => enabled && !quiet ? 0.43 : 0
function adjust() {
  if (!ctx) return
  const now = ctx.currentTime
  const current = output.gain.value
  output.gain.cancelScheduledValues(now)
  output.gain.setValueAtTime(current, now)
  output.gain.linearRampToValueAtTime(level(), now + (quiet ? 0.008 : 0.018))
}
function stateChanged() {
  if (!ctx) return
  // Offline renderers own their clock, including the pauses between frames.
  playback.set(ctx.startRendering ? 'running' : ctx.state)
  if (ctx.state === 'running' && output.gain.value !== Math.fround(level())) adjust()
}
function resume() {
  if (!enabled || quiet || !ctx || ctx.startRendering) return
  if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
    ctx.resume().catch(stateChanged)
  }
}
// Opening the default speaker synchronously can block the first navigation
// for hundreds of milliseconds. Start silent and attach that same output
// asynchronously when the browser supports it.
function createContext(deferOutput) {
  const options = { latencyHint: 'interactive' }
  if (deferOutput && AudioContext.prototype.setSinkId) {
    try {
      return new AudioContext({ ...options, sinkId: { type: 'none' } })
    } catch { /* The browser may only support a physical output. */ }
  }
  return new AudioContext(options)
}
async function connectSpeaker(device) {
  const pending = {}
  opening = pending
  try {
    await device.setSinkId('')
  } catch {
    device.close().catch(() => {})
    ctx = output = undefined
  }
  opening = undefined
  unlock()
  if (pending.kind) cue(pending.kind)
}
export function unlock(deferOutput = false) {
  if (opening || !enabled || quiet || !window.AudioContext) return
  if (!ctx || ctx.state === 'closed') {
    try {
      last = -1
      ctx = createContext(deferOutput)
      output = ctx.createGain()
      output.gain.value = level()
      output.connect(ctx.destination)
      ctx.addEventListener('statechange', stateChanged)
      stateChanged()
      if (ctx.sinkId?.type === 'none') {
        void connectSpeaker(ctx)
        return
      }
    } catch {
      ctx = output = undefined
      playback.set('blocked')
      return
    }
  }
  resume()
}
export function bus() {
  return !opening && level() && ctx && (ctx.state === 'running' || ctx.startRendering) ? { ctx, output } : null
}
// LiveKit owns the speakers during a conversation. This graph connects only
// to the browser output. It has no access to the mic, tracks or recorder.
export function conversation(on) {
  if (quiet === on) return
  quiet = on
  adjust()
}
function apply(on) {
  enabled = on
  audible.set(on)
  adjust()
}
export function sound(on) {
  apply(on)
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off')
  } catch { /* Session preference still works. */ }
  if (on) {
    unlock()
    cue('on')
  }
}
export function cue(kind = 'tap') {
  if (!ctx || !level() || kind === 'none' || document.hidden) return
  if (opening) {
    // A rapid series of taps should never play back as a burst.
    opening.kind = kind
    return
  }
  const now = ctx.currentTime
  if (now - last < 0.046 && kind === 'tap') return
  last = now
  if (!samples.has(kind)) samples.set(kind, contact(ctx, kind))
  const shot = ctx.createBufferSource()
  shot.buffer = samples.get(kind)
  if (kind === 'reel') {
    // A fast tab change can interrupt the motor between samples. Taper
    // just this source without muting the next navigation sound.
    const motor = ctx.createGain()
    shot.connect(motor).connect(output)
    shot.start(now)
    return () => {
      const end = ctx.currentTime + 0.008
      motor.gain.setValueAtTime(1, ctx.currentTime)
      motor.gain.linearRampToValueAtTime(0, end)
      shot.stop(end)
    }
  }
  shot.connect(output)
  shot.start(now)
}
export const bell = () => cue('bell')

export function listenToControls() {
  // Navigation can render while audio connects. Dedicated sound gestures
  // and the flight still need their normal synchronous unlock.
  const navigation = 'a[href]:not([data-cue])'
  // Waking the hardware can take longer than the press itself on a cold
  // mobile browser. Touch may only grant activation on release. Leave the
  // sound control to its own click so unlocking can't turn it into a mute.
  function prime(e) {
    if (ctx?.state === 'running' || e.defaultPrevented || !(e.target instanceof Element)) return
    if (e.target.closest('[data-cue=none], :disabled, [aria-disabled=true]')) return
    const control = e.target.closest('button, a[href], summary, input[type=checkbox], [data-soundstage]')
    if (control) unlock(control.matches(navigation))
  }
  function press(e) {
    if (e.defaultPrevented || !(e.target instanceof Element)) return
    const target = e.target.closest('button, a[href], summary, input[type=checkbox]')
    if (!target) return prime(e)
    if (target.matches(':disabled, [aria-disabled=true], [inert] *')) return
    // Touch feedback works with sound muted. Keep a live conversation quiet.
    if (!quiet && e.isTrusted) touchControl(target)
    if (target.matches('[data-cue=none]')) return
    unlock(target.matches(navigation))
    const name = target.dataset.cue
    if (name === 'unlock') return
    if (name) cue(name)
    else if (target.matches('input')) cue(target.checked ? 'on' : 'off')
    else if (target.hasAttribute('aria-checked')) cue(target.ariaChecked === 'true' ? 'off' : 'on')
    else if (target.matches('nav a, nav button, .dock button, .tabs button, .scrub button')) cue('step')
    else if (target.matches('.cta, .primary, .start')) cue('press')
    else cue()
  }
  function sync(e) {
    syncHaptics(e)
    if (e.key === KEY) apply(read())
  }
  function back() {
    if (!document.hidden) resume()
  }
  document.addEventListener('pointerdown', prime, true)
  document.addEventListener('pointerup', prime, true)
  document.addEventListener('click', press, true)
  document.addEventListener('visibilitychange', back)
  window.addEventListener('pageshow', back)
  window.addEventListener('storage', sync)
  return () => {
    document.removeEventListener('pointerdown', prime, true)
    document.removeEventListener('pointerup', prime, true)
    document.removeEventListener('click', press, true)
    document.removeEventListener('visibilitychange', back)
    window.removeEventListener('pageshow', back)
    window.removeEventListener('storage', sync)
  }
}

export function speak(text) {
  if (!window.speechSynthesis || quiet) return
  speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'es-ES'
  u.rate = 0.88
  speechSynthesis.speak(u)
}
