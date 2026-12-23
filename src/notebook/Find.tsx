import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { UiIcon } from '../components/UiIcon';
import type { Page, Tab } from './data';
import { fold, pageWords, placesOf } from './words';

// Find in the notebook: every place on the open page is marked, one after another, and the other pages that
// have the words are listed under it. The marks are the browser's own, so nothing in a note changes.
const ALL = 'cnb-find', NOW = 'cnb-find-now';
const marks = () => ('highlights' in CSS && typeof Highlight === 'function' ? CSS.highlights : null);

function rangesIn(sheet: HTMLElement, q: string): Range[] {
  const out: Range[] = [];
  for (const block of sheet.querySelectorAll<HTMLElement>('.cnb-head h2, .cnb-text :is(p, h1, h2, h3, td, th, [data-type])')) {
    if (block.querySelector('p, h1, h2, h3')) continue;
    const walk = document.createTreeWalker(block, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement?.closest('.cnb-caret, button, style') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
    const nodes: { n: Text; from: number }[] = [];
    let text = '';
    for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null) { nodes.push({ n, from: text.length }); text += n.data; }
    const spot = (at: number, end: boolean) => { let i = nodes.length - 1; while (i > 0 && !(end ? nodes[i].from < at : nodes[i].from <= at)) i--; return [nodes[i].n, at - nodes[i].from] as const; };
    for (const at of placesOf(text, q)) { const r = document.createRange(); r.setStart(...spot(at, false)); r.setEnd(...spot(at + q.length, true)); out.push(r); }
  }
  return out;
}

type Other = { p: Page; section: string; before: string; match: string; after: string; n: number };
export function Find({ classId, tabs, pages, pid, host, onOpen, onClose }: { classId: string; tabs: Tab[]; pages: Page[]; pid: string | null; host: RefObject<HTMLElement | null>; onOpen: (p: Page) => void; onClose: () => void }) {
  const [text, setText] = useState(''), q = fold(text.trim());
  const [at, setAt] = useState(0), [count, setCount] = useState(0);
  const [others, setOthers] = useState<Other[]>([]), [looking, setLooking] = useState(false);
  const found = useRef<Range[]>([]), input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.focus(); input.current?.select(); }, []);

  const show = useCallback((i: number, go: boolean) => {
    const all = found.current, r = all[i], m = marks();
    m?.set(ALL, new Highlight(...all.filter((x) => x !== r)));
    if (r) m?.set(NOW, new Highlight(r)); else m?.delete(NOW);
    if (!r || !go) return;
    const view = host.current?.querySelector<HTMLElement>('.cnb-scroll');
    if (!view) return;
    const a = r.getBoundingClientRect(), b = view.getBoundingClientRect();
    if (a.top < b.top + 40 || a.bottom > b.bottom - 40) view.scrollTop += a.top - b.top - b.height / 3;
    if (a.left < b.left + 16 || a.right > b.right - 16) view.scrollLeft += a.left - b.left - 80;
  }, [host]);

  // The page as it is now, and again when somebody writes on it.
  useEffect(() => {
    const el = host.current?.querySelector<HTMLElement>('.cnb-main');
    if (!el) return;
    let timer = 0, first = true;
    const look = () => {
      const sheet = el.querySelector<HTMLElement>('.cnb-sheet');
      found.current = q && sheet ? rangesIn(sheet, q) : [];
      setCount(found.current.length);
      setAt((i) => { const n = first ? 0 : Math.max(0, Math.min(i, found.current.length - 1)); show(n, first); if (found.current.length) first = false; return n; });
    };
    look();
    const o = new MutationObserver(() => { window.clearTimeout(timer); timer = window.setTimeout(look, 150); });
    o.observe(el, { childList: true, subtree: true, characterData: true });
    return () => { window.clearTimeout(timer); o.disconnect(); };
  }, [q, pid, host, show]);
  useEffect(() => () => { marks()?.delete(ALL); marks()?.delete(NOW); }, []);

  // The other pages, by their names and the words on them.
  useEffect(() => {
    if (q.length < 2) { setOthers([]); setLooking(false); return; }
    let on = true;
    const timer = window.setTimeout(async () => {
      setLooking(true);
      const rest = tabs.flatMap((t) => pages.filter((p) => p.sid === t.id && p.id !== pid).map((p) => ({ p, section: t.title }))), out: (Other | null)[] = rest.map(() => null);
      let i = 0;
      await Promise.all(Array.from({ length: 6 }, async () => {
        while (on && i < rest.length) {
          const n = i++, { p, section } = rest[n], notes = await pageWords(classId, p.id).then((w) => w.notes, () => '');
          const hits = placesOf(notes, q), title = placesOf(p.title, q).length;
          if (!hits.length && !title) continue;
          const a = hits[0] ?? -1, from = Math.max(0, a - 24);
          out[n] = { p, section, n: hits.length + title, before: a < 0 ? '' : (from ? '…' : '') + notes.slice(from, a), match: a < 0 ? '' : notes.slice(a, a + q.length), after: a < 0 ? '' : notes.slice(a + q.length, a + q.length + 48) };
        }
      }));
      if (on) { setOthers(out.filter((x): x is Other => !!x)); setLooking(false); }
    }, 250);
    return () => { on = false; window.clearTimeout(timer); };
  }, [classId, pages, pid, q, tabs]);

  const step = (d: 1 | -1) => { if (!count) return; const n = (at + d + count) % count; setAt(n); show(n, true); };
  return (
    <section className="cnb-find" role="search" aria-label="Find in the notebook" onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); } }}>
      <div className="cnb-find-row">
        <input ref={input} type="search" value={text} placeholder="Find in the notebook" aria-label="Find in the notebook" autoComplete="off" spellCheck={false} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); step(e.shiftKey ? -1 : 1); } }} />
        <span className="cnb-find-n" role="status">{!q ? '' : count ? `${at + 1} of ${count}` : 'Not on this page'}</span>
        <button type="button" className="icon-btn" aria-label="The one before" data-tip="The one before (Shift+Enter)" disabled={!count} onClick={() => step(-1)}><UiIcon name="moveUp" size={16} /></button>
        <button type="button" className="icon-btn" aria-label="The next one" data-tip="The next one (Enter)" disabled={!count} onClick={() => step(1)}><UiIcon name="moveDown" size={16} /></button>
        <button type="button" className="icon-btn" aria-label="Close" data-tip="Close (Escape)" onClick={onClose}><UiIcon name="close" size={16} /></button>
      </div>
      {q.length > 1 && (others.length > 0 || looking) && (
        <div className="cnb-find-more">
          <h3>{others.length ? `On ${others.length === 1 ? '1 other page' : `${others.length} other pages`}` : 'Looking at the other pages…'}</h3>
          <ul>{others.slice(0, 40).map((o) => (
            <li key={o.p.id}><button type="button" onClick={() => onOpen(o.p)}>
              <b>{o.p.title || 'Untitled page'}</b>{o.match && <span>{o.before}<mark>{o.match}</mark>{o.after}</span>}<small>{o.section}</small>
            </button></li>
          ))}</ul>
        </div>
      )}
    </section>
  );
}
