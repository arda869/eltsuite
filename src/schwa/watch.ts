import { collection, doc, getDocs, limit, query, updateDoc, where } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { callElsewhere, openCallNow } from '../lib/calls';
import { count, type Counts, type Heard } from './count';
import { first, maySay, NOTHING, notNow, over, PAUSE, seen, shown, STALE, used, type Kept } from './limits';
import { LEAST } from './giveWay';
import { find, PLACES, readStep, seenOn } from './places';
import { schwa, setSchwa, type About } from './store';
import { TIPS, type TipId } from './tips';

// What Schwa hears and when it speaks first. The counts are on this device; only which tips were seen, turned
// down or used go with the account (users/{uid}.schwa). One small count for each thing that happens, and a look
// at the page once a second only while a tip is waiting to be said.

type Waiting = { id: TipId; at: number; path: string; about: About };
let kept: Kept = NOTHING, ready = false, busyElsewhere = false, waiting: Waiting[] = [], timer = 0, lastInput = 0;
let lately: Waiting | null = null; // what was said last: clicking Schwa shows it again that day
const KEY = () => 'll.schwa.' + (auth.currentUser?.uid ?? '');
const VISIT = 'll.schwa.since';
const since = () => { try { const v = Number(sessionStorage.getItem(VISIT)); if (v) return v; sessionStorage.setItem(VISIT, String(Date.now())); } catch { /* fine */ } return Date.now(); };
since();

type OnDevice = Counts & { later?: Waiting[] };
const read = (): OnDevice => { try { return JSON.parse(localStorage.getItem(KEY()) ?? '{}') as OnDevice; } catch { return {}; } };
const write = (c: OnDevice) => { try { localStorage.setItem(KEY(), JSON.stringify(c)); } catch { /* fine */ } };

/** From the host: what the account says, whether anything else keeps Schwa quiet, and the last key or press. */
export function tellWatch(p: { kept?: Kept; busy?: boolean; input?: number }) {
  if (p.kept) { kept = p.kept; ready = true; }
  if (p.busy !== undefined) busyElsewhere = p.busy;
  if (p.input) lastInput = p.input;
}
function keep(next: Kept, id: TipId) {
  const was = kept;
  kept = next;
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  void updateDoc(doc(db, 'users', uid), { [`schwa.tips.${id}`]: next.tips[id] ?? {}, ...(next.nots !== was.nots ? { 'schwa.nots': next.nots } : {}), ...(next.quiet !== was.quiet ? { 'schwa.quiet': next.quiet } : {}) }).catch(() => {});
}

export function heard(what: Heard, about: About = {}) {
  const c = read(), { later, ...counts } = c, told = count(counts, what, Date.now());
  let after = later ?? [];
  if (told.used) {
    waiting = waiting.filter((w) => w.id !== told.used);
    after = after.filter((w) => w.id !== told.used);
    if (ready && !kept.tips[told.used]?.used) keep(used(kept, told.used, Date.now()), told.used);
  }
  if (told.tip && !over(kept, told.tip)) {
    const w: Waiting = { id: told.tip, at: Date.now(), path: location.pathname, about };
    if (TIPS[told.tip].where === 'class') after = [...after.filter((x) => x.about.cls !== about.cls), { ...w, about: { cls: about.cls, item: about.item } }].slice(-6);
    else wait(w);
  }
  write({ ...counts, ...(after.length ? { later: after } : {}) });
}
function wait(w: Waiting) {
  waiting = [...waiting.filter((x) => x.id !== w.id), w];
  if (!timer) timer = window.setInterval(look, 1000);
}
/** On a class's page again: a tip kept for this visit (a recap of the lesson that was taught). */
export function arrived(path: string) {
  const cls = path.match(/^\/class\/([^/]+)$/)?.[1], c = read(), w = c.later?.find((x) => x.about.cls === cls);
  if (!cls || !w || waiting.some((x) => x.id === w.id)) return;
  const drop = () => { const now = read(); write({ ...now, later: now.later?.filter((x) => x.at !== w.at) }); };
  if (over(kept, w.id) || Date.now() - w.at > 14 * 86_400_000) return drop();
  // Only when three learners really wrote something there.
  void getDocs(query(collection(db, 'classes', cls, 'answers'), where('itemId', '==', w.about.item), limit(60))).then((s) => {
    if (new Set(s.docs.map((d) => String(d.get('learnerUid') ?? ''))).size < 3) return drop();
    if (location.pathname === path) { drop(); wait({ ...w, at: Date.now(), path }); }
  }, () => {});
}

// Something open, or about to go: a menu, a window, a message, the Get started guide, something being dragged.
const OPEN = '.ctx-menu, .menu, .wn-back, .sp-back, .sel-list, .slash, .block-menu, .ttb-pop, [role=dialog], [role=menu], .gs-guide, .undo-toast, .toast, .wn-toast, .undo-toast-wrap > *, .dragging, .lifted, [data-still], .mk-stage';
const AWAY = /^\/(media\/.+|game|quiz|join|call|learn|writing-feedback\/read|pronunciation\/check|ai-conversation\/check|resource-hub\/lesson\/live|admin|org-admin)/;
export function quiet(): boolean {
  if (!ready || busyElsewhere || document.hidden || !document.hasFocus() || document.fullscreenElement || openCallNow() || callElsewhere()) return true;
  const { spot, now, on, first: may } = schwa();
  if (!on || !may || now.mode !== 'doze' || !seenOn(spot) || AWAY.test(location.pathname)) return true;
  if ([...document.querySelectorAll('[role=tab][aria-selected=true]')].some((t) => /^To mark/.test(t.textContent ?? ''))) return true;
  return [...document.querySelectorAll(OPEN)].some(seenOn);
}
/** Is there room in the bar for the line, left of Schwa, without covering a button? */
export function room(spot: HTMLElement): number {
  const bar = spot.closest('header'), at = spot.getBoundingClientRect();
  if (!bar) return 0;
  let left = bar.getBoundingClientRect().left + 8;
  // Search gives way while the line is there (giveWay.ts), but not to nothing.
  const search = bar.querySelector('.bar-search')?.getBoundingClientRect();
  if (search) left = Math.max(left, search.left + LEAST);
  bar.querySelectorAll('button, a, input, .suite-title, .suite-note, .document-menubar').forEach((e) => { const r = e.getBoundingClientRect(); if (!spot.contains(e) && !e.closest('.bar-search') && r.width && r.right <= at.left + 2) left = Math.max(left, r.right); });
  return at.left - left - 12;
}
/** How wide the line will be: its words as they are drawn, and its two buttons. */
let pen: CanvasRenderingContext2D | null = null;
export function widthOf(say: string) {
  pen ??= document.createElement('canvas').getContext('2d');
  if (!pen) return say.length * 7 + BUTTONS;
  pen.font = `500 14px ${getComputedStyle(document.body).getPropertyValue('--sans') || 'sans-serif'}`;
  return pen.measureText(say).width + BUTTONS;
}
const BUTTONS = 190;
const moved = (w: Waiting) => {
  const t = TIPS[w.id];
  if (Date.now() - w.at > STALE) return true;
  if (t.where === 'any') return false;
  return location.pathname !== w.path;
};
function look() {
  waiting = waiting.filter((w) => !moved(w) && !over(kept, w.id));
  if (!waiting.length) { window.clearInterval(timer); timer = 0; return; }
  const now = Date.now();
  if (now - lastInput < PAUSE || quiet()) return;
  const id = first(waiting.filter((w) => maySay(w.id, kept, now, since())).map((w) => w.id));
  if (!id) return;
  const w = waiting.find((x) => x.id === id)!;
  waiting = waiting.filter((x) => x !== w);
  // Is it still so, and is the thing there to show?
  if (w.about.check && !w.about.check()) return;
  const start = TIPS[id].show[0];
  if (start && !start.startsWith('@') && !find(readStep(start), w.about)) return;
  if (start?.startsWith('@') && !PLACES[start.slice(1)]) return;
  if (room(schwa().spot!) < widthOf(TIPS[id].say)) return void wait(w);
  keep(seen(kept, id, now), id);
  lately = w;
  setSchwa({ now: { mode: 'tip', id, about: w.about } });
}

export const saidToday = () => (lately && new Date(lately.at).toDateString() === new Date().toDateString() && !over(kept, lately.id) && !moved({ ...lately, at: Date.now() }) ? lately : null);
export const turnDown = (id: TipId) => keep(notNow(kept, id, Date.now()), id);
export const wantsIt = (id: TipId) => { if (kept.nots) keep(shown(kept), id); };
export const learned = (id: TipId) => keep(used(kept, id, Date.now()), id);
