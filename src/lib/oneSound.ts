// One sound at a time across the app. Whatever is about to make a sound somebody listens to (a recording, a voice note, a
// video, a flashcard, a sample) claims it first, and what was playing stops. Short game sounds and calls don’t.

type Holder = { who: object; stop: () => void };
let holder: Holder | null = null;

/** who: the same one each time it starts. stop: how to quieten it when another one starts. */
export function claimSound(who: object, stop: () => void) {
  watch();
  const was = holder;
  holder = { who, stop };
  if (was && was.who !== who) was.stop();
}
/** It has stopped, or gone. */
export const releaseSound = (who: object) => { if (holder?.who === who) holder = null; };
/** Everything goes quiet, as when a recording starts. */
export const quietSounds = () => { const was = holder; holder = null; was?.stop(); };
export const soundIsOn = () => holder !== null;

/** Play a sound that has no player of its own: a card, a sample. The one before it stops. */
let small: HTMLAudioElement | null = null;
export function playShort(a: HTMLAudioElement) {
  if (small && small !== a) small.pause();
  small = a;
  claimSound(a, () => a.pause());
  a.addEventListener('ended', () => releaseSound(a), { once: true });
  return a.play();
}

// A file shown with the browser’s own controls (a video in a page) takes its turn too.
let watching = false;
function watch() {
  if (watching || typeof document === 'undefined') return;
  watching = true;
  document.addEventListener('play', (e) => { const el = e.target; if (el instanceof HTMLMediaElement && el.controls && !el.srcObject && !el.muted) claimSound(el, () => el.pause()); }, true);
}
watch();
