import { useState } from 'react';
import { UiIcon } from '../components/UiIcon';
import { ask, tell } from '../lib/ask';
import { DAYS_KEPT, daysLeft, purgePages, restorePage, restoreSection, type Page, type Section, type Tab, type Tree } from './data';

// The notebook's bin, for teachers: pages and sections deleted in the last 30 days. The scheduled clean-up
// (scripts/file-bin-cleanup.mjs) takes them away for good after that, or at its next run when a teacher asks.
export function Bin({ classId, tree, tabs, writes, onOpen, onClose }: { classId: string; tree: Tree; tabs: Tab[]; writes: boolean; onOpen: (sid: string, pid: string | null) => void; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const run = async (f: () => Promise<unknown>) => { setBusy(true); try { await f(); } catch (e) { console.error('notebook bin', e); void tell('Something went wrong. Check your connection and try again. Your notes are still here.'); } finally { setBusy(false); } };
  // A deleted section is one line, with the pages that went with it.
  const { pages, sections } = tree.bin;
  const withIt = (s: Section) => pages.filter((p) => p.sid === s.id && p.deletedAt === s.deletedAt);
  const nameOf = (sid: string) => tabs.find((t) => t.id === sid)?.title ?? sections.find((s) => s.id === sid)?.title ?? 'A deleted section';
  const by = (x: Page | Section, learner?: string) => { const name = x.deletedByName || learner; return name ? `Deleted by ${name} · ` : ''; };
  const rows = [
    ...sections.map((s) => { const own = withIt(s); return { id: s.id, icon: 'notebook', name: s.title, about: `${by(s)}Section · ${own.length === 1 ? '1 page' : `${own.length} pages`}`, at: s.deletedAt!, what: `the section “${s.title}”${own.length ? ' and its pages' : ''}`,
      back: async () => { await restoreSection(classId, s, own); onOpen(s.id, own[0]?.id ?? null); }, purge: () => purgePages(classId, pages.filter((p) => p.sid === s.id), s) }; }),
    ...pages.filter((p) => !sections.some((s) => s.id === p.sid && s.deletedAt === p.deletedAt)).map((p: Page) => ({ id: p.id, icon: 'page', name: p.title || 'Untitled page', about: `${by(p, p.deletedBy === p.by ? p.byName : undefined)}In ${nameOf(p.sid)}`, at: p.deletedAt!, what: `“${p.title || 'Untitled page'}”`,
      back: async () => { const s = sections.find((x) => x.id === p.sid); if (s) await restoreSection(classId, s, []); const t = tabs.find((x) => x.id === p.sid); await restorePage(classId, p, s ? !s.hidden : !t?.hidden); onOpen(p.sid, p.id); }, purge: () => purgePages(classId, [p]) })),
  ].sort((a, b) => b.at - a.at);
  return (
    <section className="cnb-bin" aria-labelledby="cnb-bin-title">
      <button type="button" className="cnb-to-task" onClick={onClose}><UiIcon name="back" size={16} /><span>Back to the notebook</span></button>
      <h2 id="cnb-bin-title" tabIndex={-1} ref={(el) => { if (el && !el.dataset.seen) { el.dataset.seen = '1'; el.focus({ preventScroll: true }); } }}>Notebook bin</h2>
      <p className="hint">Deleted pages stay here for {DAYS_KEPT} days, then we delete them for good. Only teachers see them. Their pictures and files still use your storage.</p>
      {!rows.length ? <p className="cnb-bin-none">Nothing in the bin. Pages and sections you delete stay here for {DAYS_KEPT} days.</p> : (
        <ul className="file-bin-list">
          {rows.map((r) => (
            <li key={r.id}>
              <UiIcon name={r.icon} size={20} />
              <span className="file-bin-title"><b>{r.name}</b><span className="hint">{r.about} · {daysLeft(r.at) === 1 ? '1 day left' : `${daysLeft(r.at)} days left`}</span></span>
              {writes && <>
                <button type="button" className="btn small-btn" disabled={busy} aria-label={`Restore ${r.what}`} onClick={() => void run(r.back)}>Restore</button>
                <button type="button" className="btn small-btn danger" disabled={busy} aria-label={`Delete ${r.what} for good`} onClick={async () => { if (await ask(`Delete ${r.what} for good? The notes, pictures and files will be deleted too. You can’t undo this.`, { ok: 'Delete for good', danger: true })) await run(r.purge); }}>Delete for good</button>
              </>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
