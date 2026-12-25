// Help loads just after the page. Asking for it before then (a press on a slow connection) is kept here,
// and Help opens as soon as it is ready.
export type HelpAsk = { topic?: string; ask?: string; toggle?: boolean; tips?: boolean };
let ready = false;
let kept: HelpAsk | null = null;
const keep = (ask: HelpAsk) => { if (!ready) kept = ask; };
window.addEventListener('elt-open-help', (e) => keep({ ...((e as CustomEvent).detail ?? {}), toggle: false }));
window.addEventListener('elt-open-discovery', () => keep({ tips: true }));

/** Help is on the page and listens for itself: what was asked for before that, once. */
export function helpIsReady(): HelpAsk | null { ready = true; const was = kept; kept = null; return was; }
export function helpIsGone() { ready = false; kept = null; }
