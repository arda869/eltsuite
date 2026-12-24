import {InternalLinks} from './InternalLinks';
import { Mark, mergeAttributes } from '@tiptap/core';
import type { Editor } from '@tiptap/react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useBankPages } from '../lib/notebookPages';
import { useEditorClass } from './context';
import { RefChip, useRefs } from '../components/Identity';
import { refSnap, resolveRef, type RefAttrs } from '../lib/identity';
import { leaveSelection } from './fromWords';

// A link inside the text that takes learners to another place in the lesson.
// "kind" leaves room for notebook pages and other places later.

export type LinkTarget = { kind: 'task'; taskId: string } | { kind: 'notebook'; entryId: string };
export type LinkPlace = { id: string; title: string; n: number };

export const LessonLink = Mark.create({
  name: 'lessonLink',
  inclusive: false,
  addAttributes: () => ({
    kind: { default: 'task', parseHTML: (el: HTMLElement) => el.getAttribute('data-kind') || 'task', renderHTML: (a: { kind: string }) => ({ 'data-kind': a.kind }) },
    taskId: { default: '', parseHTML: (el: HTMLElement) => el.getAttribute('data-task') || '', renderHTML: (a: { taskId: string }) => ({ 'data-task': a.taskId }) },
    entryId: { default: '', parseHTML: (el: HTMLElement) => el.getAttribute('data-entry') || '', renderHTML: (a: { entryId: string }) => ({ 'data-entry': a.entryId }) },
  }),
  parseHTML: () => [{ tag: 'span[data-lesson-link]' }],
  renderHTML: ({ HTMLAttributes }) => ['span', mergeAttributes(HTMLAttributes, { 'data-lesson-link': '', class: 'lesson-link' }), 0],
});

export const LINK_ICON = (
  <svg className="ll-icon" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

export const LINK_LABEL = 'Link to a task, a learner or a web page';
type LinkTab = 'task' | 'learner' | 'web' | 'notebook' | 'suite';
const isWeb = (u: string) => /^https:\/\//i.test(u.trim());

// One window for every link. With words selected, the words become the link. With none, the link
// brings its own: the task's number (“Task 2”), “Learner A”, or the page's title.
export function LinkPop({ editor, open, onClose, places }: { editor: Editor; open: boolean; onClose: () => void; places: LinkPlace[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const [q, setQ] = useState('');
  const [tab, setTab] = useState<LinkTab>('task');
  const { classId } = useEditorClass();
  const { targets, versions } = useRefs();
  const pages = useBankPages(classId, open);
  const [url, setUrl] = useState(''), [words, setWords] = useState('');
  const current = editor.getAttributes('lessonLink').taskId as string | undefined;
  const existing = editor.isActive('lessonLink');
  const own = editor.state.selection.empty && !existing && !editor.isActive('link'); // nothing selected: the link brings its words
  const refs = !!targets && !!editor.schema.nodes.activityRef;
  const inClass = !!classId && !classId.includes(':'); // a file of the teacher's own has no Notebook
  const tabs: [LinkTab, string][] = [...(places.length || targets ? [['task', 'Task'] as [LinkTab, string]] : []), ...(refs ? [['learner', 'Learner'] as [LinkTab, string]] : []), ['web', 'Web page'], ...(inClass || editor.getAttributes('lessonLink').kind === 'notebook' ? [['notebook', 'Notebook'] as [LinkTab, string]] : []), ['suite', 'ELT Suite']];

  useEffect(() => {
    if (open && existing) editor.chain().extendMarkRange('lessonLink').run();
    const web = editor.getAttributes('link').href as string | undefined;
    if (open && web) editor.chain().extendMarkRange('link').run();
    setUrl(web ?? ''); setWords('');
    setTab(web ? 'web' : editor.getAttributes('lessonLink').kind === 'notebook' ? 'notebook' : places.length ? 'task' : 'web');
    setQ('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    const c = editor.view.coordsAtPos(editor.state.selection.from), box = ref.current, w = box?.offsetWidth ?? 380, h = box?.offsetHeight ?? 380;
    const below = c.bottom + 8, top = below + h <= window.innerHeight - 8 ? below : c.top - 8 - h;
    setPos({ top: Math.max(8, Math.min(top, window.innerHeight - h - 8)), left: Math.max(8, Math.min(c.left - 20, window.innerWidth - w - 8)) });
  }, [open, editor]);

  const mark = (attrs: Record<string, string>, title: string) => {
    const chain = editor.chain().focus();
    if (own) chain.insertContent([{ type: 'text', text: title, marks: [{ type: 'lessonLink', attrs }] }]).run();
    else chain.extendMarkRange('lessonLink').setMark('lessonLink', attrs).run();
    onClose();
  };
  const web = () => {
    const u = url.trim();
    if (own) editor.chain().focus().insertContent([{ type: 'text', text: words.trim() || u.replace(/^https:\/\/(www\.)?/i, '').replace(/\/$/, ''), marks: [{ type: 'link', attrs: { href: u } }] }]).run();
    else editor.chain().extendMarkRange('lessonLink').unsetMark('lessonLink').setLink({ href: u }).run();
  };

  useEffect(() => {
    if (!open) return;
    // A web address typed but not added yet is kept when the panel closes.
    const keepWeb = () => { if (tab === 'web' && isWeb(url) && url.trim() !== (editor.getAttributes('link').href ?? '')) web(); };
    const down = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && !(e.target as Element).closest?.('.sel-list') && (keepWeb(), onClose());
    // Escape closes this panel only, keeps the address, and the cursor goes back to the text.
    const key = (e: KeyboardEvent) => e.key === 'Escape' && (e.preventDefault(), e.stopPropagation(), keepWeb(), onClose(), editor.commands.focus());
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key, true);
    return () => {
      document.removeEventListener('mousedown', down);
      document.removeEventListener('keydown', key, true);
    };
  });

  if (!open) return null;
  const refer = (a: RefAttrs) => {
    leaveSelection(editor, 'ref');
    editor.chain().focus().insertContent({ type: 'activityRef', attrs: { ...a, snap: refSnap(resolveRef(a, targets)) } }).run();
    onClose();
  };
  const refOf = (id: string): RefAttrs | null => { const t = refs && own ? targets!.find((x) => x.id === id) : undefined; return t ? { kind: 'activity', anchor: t.anchor, version: '' } : null; };
  const list = places.filter((p) => (p.title || '').toLowerCase().includes(q.trim().toLowerCase()));
  const remove = (type: 'lessonLink' | 'link') => (
    <button type="button" className="btn link small link-remove" onClick={() => { const c = editor.chain().focus().extendMarkRange(type); (type === 'link' ? c.unsetLink() : c.unsetMark(type)).run(); onClose(); }}>
      Delete link
    </button>
  );

  return (
    <div ref={ref} className="def-pop link-pop" style={{ position: 'fixed', top: pos.top, left: pos.left }} role="dialog" aria-label="Link">
      <span className="pop-type">Link to</span>
      <div className="seg small-seg" role="tablist" aria-label="Link to">
        {tabs.map(([k, name]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{name}</button>)}
      </div>
      <div className="link-body" role="tabpanel" aria-label={tabs.find(([k]) => k === tab)?.[1]}>
        {tab === 'task' && (
          <>
            <span className="hint">{own ? 'Adds the task’s number at your cursor. Learners tap it to go there.' : 'Learners tap your words to go to the task.'}</span>
            {places.length > 6 && <input className="link-search" type="search" aria-label="Find a task" enterKeyHint="search" autoFocus value={q} placeholder="Find a task" onChange={(e) => setQ(e.target.value)} />}
            <div className="link-list">
              {list.length === 0 && <span className="hint">{q.trim() ? 'No task has that in its title.' : 'No other tasks in this lesson yet.'}</span>}
              {list.map((p) => {
                const r = refOf(p.id);
                return (
                  <button key={p.id} type="button" className={'link-item' + (current === p.id ? ' on' : '')} onClick={() => (r ? refer(r) : mark({ kind: 'task', taskId: p.id, entryId: '' }, p.title || 'Untitled task'))}>
                    {r ? <span className="link-ref"><RefChip view={resolveRef(r, targets)} /></span> : <span className="n">{p.n}</span>}
                    <span>{p.title || 'Untitled task'}</span>
                  </button>
                );
              })}
            </div>
          </>
        )}
        {tab === 'learner' && (
          <>
            <span className="hint">Adds the sign, such as Learner A, {own ? 'at your cursor' : 'after your words'}. Learners never see another version’s task.</span>
            <div className="link-list">
              {(versions.length ? versions : ['A', 'B']).map((v) => (
                <button key={v} type="button" className="link-item" onClick={() => refer({ kind: 'version', version: v, anchor: '' })}>
                  <RefChip view={resolveRef({ kind: 'version', version: v }, targets)} />
                </button>
              ))}
            </div>
          </>
        )}
        {tab === 'web' && (
          <form className="link-web" onSubmit={(e) => { e.preventDefault(); if (!isWeb(url)) return; web(); editor.commands.focus(); onClose(); }}>
            <input autoFocus className="link-search" aria-label="Web address" type="url" inputMode="url" autoComplete="off" autoCapitalize="off" spellCheck={false} enterKeyHint="go" value={url} placeholder="https://…" onChange={(e) => setUrl(e.target.value)} />
            {own && <input className="link-search" aria-label="Words to show" value={words} placeholder="Words to show" onChange={(e) => setWords(e.target.value)} />}
            {url.trim() && !isWeb(url) && <span className="error">The link must start with https://</span>}
            <span style={{ display: 'flex', gap: 8 }}>
              <button type="submit" className="btn small-btn primary" disabled={!isWeb(url)}>Add link</button>
              {editor.isActive('link') && remove('link')}
            </span>
          </form>
        )}
        {tab === 'notebook' && (
          <div className="link-list">
            {pages.length === 0 && <span className="hint">No grammar or vocabulary pages yet. Add them in the class Notebook.</span>}
            {pages.map((p) => (
              <button key={p.id} type="button" className={'link-item' + (editor.getAttributes('lessonLink').entryId === p.id ? ' on' : '')} onClick={() => mark({ kind: 'notebook', entryId: p.id, taskId: '' }, p.title)}>
                <span className="n">{p.bank === 'vocab' ? 'V' : 'G'}</span>
                <span>{p.title}</span>
              </button>
            ))}
          </div>
        )}
        {tab === 'suite' && <InternalLinks onPick={(url, title) => { const chain = editor.chain().focus().unsetMark('lessonLink').setLink({ href: url }); if (editor.state.selection.empty) chain.insertContent(title); chain.run(); onClose(); }} />}
      </div>
      {existing && (tab === 'task' || tab === 'notebook') && remove('lessonLink')}
    </div>
  );
}
