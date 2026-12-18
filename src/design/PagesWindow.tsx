import { useRef, useState } from 'react';
import { doc, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { ask } from '../lib/ask';
import { newId } from '../lib/tasks';
import { NSelect } from '../components/Select';
import type { Ctx } from './Editor';
import { DzWindow, PagePreview } from './DzWindow';
import { elsCol, pagesCol } from './model';
import { copyPages, movePages } from './pageOrder';
import { addPages } from './saveCopy';

// Every page at once (D07): choose several, then move them together, copy them or delete them. A
// copy is its own: its things, groups and locks have new ids, so changing it never changes the page
// it came from. What changes is said aloud, and the keyboard stays on the pages chosen.

export function PagesWindow({ cx, onClose }: { cx: Ctx; onClose: () => void }) {
  const [chosen, setChosen] = useState<string[]>([cx.page.id]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [to, setTo] = useState('0');
  const grid = useRef<HTMLUListElement>(null);
  const env = { imgs: cx.imgs, view: 'all' as const, accent: cx.accent };
  const n = chosen.length;
  const what = n === 1 ? '1 page' : `${n} pages`;
  const toggle = (id: string, on: boolean) => setChosen((c) => (on ? [...new Set([...c, id])] : c.filter((x) => x !== id)));
  const keepFocus = (id: string) => window.setTimeout(() => grid.current?.querySelector<HTMLInputElement>(`input[data-page="${id}"]`)?.focus(), 60);
  const run = async (work: () => Promise<string>) => {
    setBusy(true);
    setError('');
    try {
      setStatus(await work());
    } catch {
      setError('We couldn’t change the pages just now. Check your connection and try again. Your design is unchanged.');
    } finally {
      setBusy(false);
    }
  };
  const order = async (ids: string[]) => {
    const b = writeBatch(db);
    ids.forEach((id, k) => b.update(doc(pagesCol(cx.d.id), id), { order: k }));
    await b.commit();
  };
  const move = (how: { dir: -1 | 1 } | { to: number }) =>
    run(async () => {
      const next = movePages(cx.pages, chosen, how);
      await order(next);
      keepFocus(chosen[0]);
      const places = chosen.map((id) => next.indexOf(id) + 1).sort((a, b) => a - b);
      return `Moved ${what}. ${places.length === 1 ? `It is page ${places[0]} now.` : `They are pages ${places.join(', ')} now.`}`;
    });
  const copy = () =>
    run(async () => {
      const c = copyPages(cx.pages, cx.els, chosen, () => newId() + newId());
      await addPages(cx.d.id, c.pages, c.els, c.order.map((id, k) => ({ id, order: k })));
      setChosen(c.pages.map((p) => p.id));
      keepFocus(c.pages[0].id);
      return `Copied ${what}. The ${n === 1 ? 'copy is' : 'copies are'} chosen now.`;
    });
  const remove = async () => {
    if (n >= cx.pages.length) return setError('A design needs at least one page. Leave one page unchosen.');
    if (!(await ask(`Delete ${n === 1 ? 'this page' : `these ${n} pages`}? Everything on ${n === 1 ? 'it' : 'them'} goes too. You can’t undo this.`, { ok: n === 1 ? 'Delete the page' : 'Delete the pages' }))) return;
    await run(async () => {
      // The pages go in one step; their things follow in parts (a save holds up to 500 changes).
      // A thing whose page has gone is never shown, so a part that fails leaves nothing on screen.
      const b = writeBatch(db);
      chosen.forEach((id) => b.delete(doc(pagesCol(cx.d.id), id)));
      await b.commit();
      const gone = cx.els.filter((e) => chosen.includes(e.page));
      for (let i = 0; i < gone.length; i += 400) {
        const part = writeBatch(db);
        gone.slice(i, i + 400).forEach((e) => part.delete(doc(elsCol(cx.d.id), e.id)));
        await part.commit().catch(() => {});
      }
      const left = cx.pages.filter((p) => !chosen.includes(p.id));
      await order(left.map((p) => p.id));
      cx.goPage(left[0].id);
      setChosen([]);
      return `Deleted ${what}.`;
    });
  };
  const first = Math.min(...chosen.map((id) => cx.pages.findIndex((p) => p.id === id)).filter((i) => i >= 0));
  const last = Math.max(...chosen.map((id) => cx.pages.findIndex((p) => p.id === id)).filter((i) => i >= 0));
  const rest = cx.pages.filter((p) => !chosen.includes(p.id));
  return (
    <DzWindow
      id="dz-pages-h"
      title="All pages"
      sub="Choose pages to move, copy or delete together. Open one to work on it."
      onClose={onClose}
      busy={busy}
      className="dz-pagesw"
      status={error ? <p className="error" role="alert">{error}</p> : <p role="status">{status}</p>}
      actions={<button type="button" className="btn primary" onClick={onClose} disabled={busy}>Done</button>}
    >
      <div className="dz-pagesw-bar" role="group" aria-label={`With the ${what} chosen`}>
        <span className="dz-pagesw-n">{n ? `${what} chosen` : 'No pages chosen'}</span>
        <button type="button" className="btn small-btn" onClick={() => setChosen(n === cx.pages.length ? [] : cx.pages.map((p) => p.id))}>{n === cx.pages.length ? 'Choose none' : 'Choose all'}</button>
        <span className="dz-grow" />
        <button type="button" className="btn small-btn" onClick={() => void move({ dir: -1 })} disabled={busy || !n || first === 0}>Move earlier</button>
        <button type="button" className="btn small-btn" onClick={() => void move({ dir: 1 })} disabled={busy || !n || last === cx.pages.length - 1}>Move later</button>
        <span className="dz-pagesw-to">
          <NSelect value={to} onChange={(e) => setTo(e.target.value)} aria-label="Where to move them" disabled={busy || !n}>
            <option value="0">To the start</option>
            {rest.map((p, i) => <option key={p.id} value={String(i + 1)}>After {p.name || `page ${cx.pages.indexOf(p) + 1}`}</option>)}
          </NSelect>
          <button type="button" className="btn small-btn" onClick={() => void move({ to: Number(to) })} disabled={busy || !n}>Move</button>
        </span>
        <button type="button" className="btn small-btn" onClick={() => void copy()} disabled={busy || !n}>Copy</button>
        <button type="button" className="btn small-btn danger" onClick={() => void remove()} disabled={busy || !n}>Delete</button>
      </div>
      <ul ref={grid} className="dz-thumbs dz-pagesw-grid" aria-label="Pages">
        {cx.pages.map((p, i) => {
          const on = chosen.includes(p.id);
          const label = `Page ${i + 1}${p.name ? `, ${p.name}` : ''}`;
          return (
            <li key={p.id} className={on ? 'on' : ''}>
              <label>
                <input type="checkbox" data-page={p.id} checked={on} onChange={(e) => toggle(p.id, e.target.checked)} aria-label={label} />
                <span aria-hidden="true" className="dz-pagesw-pv"><PagePreview page={p} els={cx.els} env={env} max={120} label="" /></span>
                <span className="dz-thumb-name">{i + 1}{p.name ? ` · ${p.name}` : ''}</span>
              </label>
              <button type="button" className="btn link small" onClick={() => (cx.goPage(p.id), cx.select([]), onClose())} aria-label={`Open ${label}`}>Open</button>
            </li>
          );
        })}
      </ul>
    </DzWindow>
  );
}
