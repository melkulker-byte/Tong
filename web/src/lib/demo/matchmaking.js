// Stand-in for a live subscription. The renderer never decides if a partner exists.
export function subscribeToMatch(policy, onMatch, onEmpty) {
  const controller = new AbortController()
  const { signal } = controller
  let timer
  function settle(complete) {
    if (signal.aborted) return
    controller.abort()
    clearTimeout(timer)
    complete()
  }
  const found = () => settle(onMatch)
  const empty = () => settle(onEmpty)
  // The local demo can trigger a result at any time, even during the approach.
  window.addEventListener('tong:match', found, { signal })
  window.addEventListener('tong:unavailable', empty, { signal })
  if (policy !== 'Wait') {
    const delay = { Auto: 10600, Quick: 1500, Empty: 6800 }[policy] ?? 10600
    timer = setTimeout(policy === 'Empty' ? empty : found, delay)
  }
  return {
    found,
    cancel() {
      controller.abort()
      clearTimeout(timer)
    },
  }
}
