/** What to do when the microphone doesn't start. */
export const noMic = (e: unknown) => (e as Error).name === 'NotAllowedError' ? 'Your browser is blocking the microphone. Allow it from the address bar, then try again.' : 'We can’t find a microphone. Plug one in, then try again.';
