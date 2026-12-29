// The buttons on headphones and a phone’s lock screen, for the one sound that is on.

type Buttons = { title: string; play: () => void; pause: () => void; /** Not where everyone hears the same. */ back?: () => void };
let who: object | null = null;
const session = () => (typeof navigator !== 'undefined' && 'mediaSession' in navigator ? navigator.mediaSession : null);
const hear = (name: MediaSessionAction, f: (() => void) | null) => { try { session()!.setActionHandler(name, f); } catch { /* this browser hasn’t that button */ } };

export function showPlaying(me: object, b: Buttons) {
  const s = session();
  if (!s) return;
  who = me;
  if (typeof MediaMetadata !== 'undefined') s.metadata = new MediaMetadata({ title: b.title, artist: 'ELT Suite' });
  s.playbackState = 'playing';
  hear('play', b.play); hear('pause', b.pause); hear('seekbackward', b.back ?? null);
  // Not the browser’s own, which would move a recording that everyone hears the same.
  for (const other of ['seekforward', 'seekto', 'previoustrack', 'nexttrack'] as const) hear(other, null);
}
export const showPaused = (me: object) => { const s = session(); if (s && who === me) s.playbackState = 'paused'; };
/** Done: the buttons are the phone’s own again. */
export function endPlaying(me: object) {
  const s = session();
  if (!s || who !== me) return;
  who = null; s.metadata = null; s.playbackState = 'none';
  for (const x of ['play', 'pause', 'seekbackward'] as const) hear(x, null);
}
