import { writable, get } from 'svelte/store'
import { initial, modes } from './data'
const key = 'tong.diner.v1'
function restore() {
  try {
    return { ...initial, ...JSON.parse(localStorage.getItem(key) || '{}') }
  } catch {
    return { ...initial }
  }
}
export const profile = writable(restore())
profile.subscribe((value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* Private windows can still use session state. */
  }
})
export const page = writable('Play'),
  mode = writable(0),
  popup = writable(''),
  note = writable(''),
  target = writable(1),
  lesson = writable('Second Chance'),
  focus = writable(0),
  rated = writable(false)
export const arriving = writable(false)
export const reveal = writable(0)
export function go(to = 'Play', fromFlight = false) {
  arriving.set(to === 'Lobby' && fromFlight)
  window.speechSynthesis?.cancel()
  clearTimeout(timer)
  note.set('')
  popup.set('')
  page.set(to)
  window.scrollTo(0, 0)
  document.title = 'Tong · ' + (to === 'Play' ? modes[get(mode)][0] : to)
}
let timer
export function toast(text) {
  note.set(text)
  clearTimeout(timer)
  timer = setTimeout(() => note.set(''), 2700)
}
export function save(id) {
  profile.update((v) => ({
    ...v,
    saved: [...new Set([id, ...v.saved])],
    done: v.done.filter((i) => i !== id),
  }))
}
export function practice(name, id = 0) {
  focus.set(id)
  lesson.set(name)
  go('Practice')
}
export function queue(rank = false) {
  rated.set(rank)
  const v = get(profile),
    peer = [1, 2, 3].find((i) => !v.blocked.includes(i))
  target.set(peer ?? 1)
  go(peer ? 'Queue' : 'Unavailable')
}
export function score(xp = 10) {
  profile.update((v) => ({ ...v, xp: v.xp + xp }))
  toast('+' + xp + ' XP')
}
