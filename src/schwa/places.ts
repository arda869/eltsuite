import type { About } from './store';

// Where things are: how a step of an answer or a tip finds its button on the page as it is now. A step that finds
// nothing says so; Schwa never points at an empty place. test/schwa-journeys.mjs walks every written step.

export type Step = { kind: string; name: string; say: string; done?: 'press' | 'one' | 'more' | 'drag' | 'type' };

const plain = (t: string) => t.replace(/…$/, '').replace(/\s+/g, ' ').trim();
/** 'item:Share…  | words' as the parts Schwa needs. */
export function readStep(text: string): Step {
  const [what, own] = text.split(/ \| /), at = what.indexOf(':'), kind = what.startsWith('@') ? '@' : what.slice(0, at), name = kind === '@' ? what.slice(1).trim() : what.slice(at + 1).trim();
  const short = plain(name.split('|')[0].replace(/\*$/, ''));
  const say = own ?? (kind === 'menu' ? `Open ${short}.` : kind === 'lesson' ? 'Open the menu beside a lesson.' : kind === 'session' ? 'Open the session.' : kind === 'type' ? `Type “${name}”.` : kind === 'add' ? `Choose ${short}.` : kind === 'names' ? 'Write one name on each line.' : `Press ${short}.`);
  return { kind, name, say, done: kind === 'pick' ? (name as Step['done']) : kind === 'task' ? 'drag' : kind === 'type' ? 'type' : 'press' };
}

export const seenOn = (el: Element | null | undefined): el is HTMLElement => {
  if (!el || !(el as HTMLElement).checkVisibility?.({ visibilityProperty: true, opacityProperty: true })) return false;
  const r = el.getBoundingClientRect();
  return r.width > 3 && r.height > 3 && r.right > 0 && r.left < innerWidth;
};
const nameOf = (el: Element) => plain(el.getAttribute('aria-label') || el.querySelector('.ctx-l')?.textContent || (el as HTMLElement).innerText || el.textContent || (el as HTMLInputElement).value || '');
const like = (name: string) => {
  const tests = name.split('|').map((n) => new RegExp('^' + plain(n).toLowerCase().split('*').map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$'));
  // A menu row can have a second line under its name (“Dense”, then what it does).
  return (el: Element) => { const n = nameOf(el).toLowerCase(), one = plain(((el as HTMLElement).innerText ?? '').trim().split('\n')[0]).toLowerCase(); return tests.some((t) => t.test(n) || t.test(one)); };
};
const first = (sel: string, ok: (e: Element) => boolean = () => true, within: ParentNode = document) => [...within.querySelectorAll(sel)].find((e): e is HTMLElement => seenOn(e) && ok(e)) ?? null;
// A window or a phone's sheet on top holds what can be pressed; under it, nothing can. One that is only fading away doesn't count.
const top = (): ParentNode => [...document.querySelectorAll('.wn-back, .pho-over')].filter((e) => !e.hasAttribute('data-leaving') && seenOn(e)).pop() ?? document;
const ITEM = '[role=menuitem], [role=menuitemradio], [role=menuitemcheckbox], .ctx-menu button, .menu a, .menu button';
const lessonRow = (about: About) => first(about.item ? `a[href*="/lesson/${CSS.escape(about.item)}"]` : 'a.title[href*="/lesson/"]');

// Which app a place, or a thing with this name in a menu, belongs to.
const APP_OF_PLACE: Record<string, string> = { classes: 'classes', class: 'classes', files: 'files', collab: 'collab', doc: 'collab', flashcards: 'files', cards: 'files', calendar: 'timetable', media: 'media', pdf: 'pdf', pdffile: 'pdf', hub: 'resourcehub', minigames: 'minigames', surveys: 'surveys', feedback: 'files' };
const APP_OF_NAME: [RegExp, string][] = [[/minigame/i, 'minigames'], [/^(new )?survey/i, 'surveys'], [/^collab/i, 'collab']];
/** The app these steps need that is off for this teacher, or ''. */
export function offFor(show: string[], on: (app: string) => boolean): string {
  for (const s of show.map(readStep)) {
    const app = s.kind === '@' ? APP_OF_PLACE[s.name] : APP_OF_NAME.find(([r]) => r.test(s.name))?.[1];
    if (app && !on(app)) return app;
  }
  return '';
}

/** The thing a step points at, or null when it isn't on the page. */
export function find(step: Step, about: About = {}): HTMLElement | null {
  const { kind, name } = step;
  if (kind === 'menu') return first('.document-menu-trigger', like(name));
  if (kind === 'item' || kind === 'option') return first(kind === 'item' ? ITEM : '[role=option], [role=menuitemradio], .sel-list button', like(name), top());
  if (kind === 'css') return first(name, undefined, top());
  if (kind === 'lesson') {
    for (let el = lessonRow(about)?.parentElement ?? null, up = 0; el && up < 6; el = el.parentElement, up++) { const b = first('button[aria-label^="More for"]', undefined, el); if (b) return b; }
    return null;
  }
  // In the Add window: the box to search, then the thing itself, in the list of matches or on its card.
  if (kind === 'type') return first('.add-bar input', undefined, top());
  if (kind === 'add') return first('.add-result, .gallery-card', like('Add ' + name), top());
  if (kind === 'names') return first('textarea', undefined, top());
  if (kind === 'session') return first(about.item ? `[data-occ^="${CSS.escape(about.item)}"]` : '[data-occ]');
  if (kind === 'task') return first('.task-row.on') ?? first('.task-row');
  if (kind === 'gap') return first('.ProseMirror .gap-node:not(.drop-node)');
  if (kind === 'pick') {
    const files = [...document.querySelectorAll('article[data-sel], li[data-sel]:not([data-sel^="f:"])')].filter(seenOn), on = files.filter(isPicked);
    if (name === 'one') return files[0] ?? null;
    if (name === 'more') return files.find((f) => !on.includes(f)) ?? null;
    return first('[data-sel^="f:"]:not([data-sel^="f:Classes"])') ?? on[0] ?? null;
  }
  const names = like(name);
  return first('button, a[href], [role=tab], [role=radio], [role=button], summary', names, top()) ?? (() => { const l = first('label', names, top()); return l; })();
}
const isPicked = (el: Element) => el.matches('.on, .sel, .is-sel, [aria-selected=true]') || !!el.querySelector('[aria-pressed=true], input:checked');
export const pickedCount = () => [...document.querySelectorAll('[data-sel]')].filter(isPicked).length;

// The places. `at`: are we there? `to`: where to go. `open`: what to press there when it is a thing of the
// teacher's own (a class, a lesson, a document), and what to press when there is none yet.
type Place = { at: () => boolean; to: (about: About) => string; open?: [target: string, say: string, none: string, noneSay: string] };
const path = () => location.pathname;
const bar = (label: string) => !!first(`[role=menubar][aria-label="${label}"]`);
const inFile = (menu: string) => () => /^\/doc\//.test(path()) && !!first('.document-menu-trigger', like(menu));
const page = (p: string): Place => ({ at: () => path() === p, to: () => p });
const tile = '[data-sel] [data-main], a[data-sel]';
export const PLACES: Record<string, Place> = {
  home: page('/'), classes: page('/classes'), files: page('/my-files'), collab: page('/collab'), flashcards: page('/flashcards'), calendar: page('/timetable'), people: page('/people'), media: page('/media'),
  pdf: page('/pdf'), hub: page('/resource-hub'), minigames: page('/minigames'), surveys: page('/surveys'), feedback: page('/language-feedback'),
  settings: page('/settings'),
  class: {
    at: () => /^\/class\/[^/]+$/.test(path()), to: (a) => (a.cls ?? path().match(/^\/class\/([^/]+)\//)?.[1] ? `/class/${a.cls ?? path().match(/^\/class\/([^/]+)\//)![1]}` : '/classes'),
    open: ['a[href^="/class/"]:not([href*="/lesson/"])', 'Open a class.', 'button:Make a class', 'Make a class first.'],
  },
  lesson: {
    at: () => bar('Lesson menus'), to: (a) => a.path ?? '/lessons',
    open: [tile, 'Double-click a lesson to open it.', 'button:+ New lesson', 'Make a lesson first.'],
  },
  doc: { at: inFile('Table'), to: (a) => a.path ?? '/collab', open: [tile, 'Double-click a document to open it.', 'button:Blank document*', 'Make a document first.'] },
  pdffile: { at: () => bar('PDF menus'), to: (a) => a.path ?? '/pdf', open: [tile, 'Double-click a PDF to open it.', 'button:Upload a PDF*', 'Upload a PDF first.'] },
  cards: { at: inFile('Practise'), to: (a) => a.path ?? '/flashcards', open: [tile, 'Double-click a set to open it.', 'button:Blank set*', 'Make a set first.'] },
};
