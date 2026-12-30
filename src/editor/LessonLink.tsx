import {InternalLinks} from './InternalLinks';
import { Mark, mergeAttributes } from '@tiptap/core';
import type { Editor } from '@tiptap/react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useBankPages } from '../lib/notebookPages';
import { useEditorClass } from './context';
import { RefChip, useRefs } from '../components/Identity';
import { refSnap, resolveRef, type RefAttrs } from '../lib/identity';
import { leaveSelection } from './fromWords';
import { holdSelection } from './holdSelection';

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
// What a teacher types or pastes for a web page: “https://…”, “www.…” or just “bbc.co.uk/learningenglish”.
const looksWeb = (u: string) => /^(https?:\/\/|www\.)\S/i.test(u.trim()) || /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}([/?#:]\S*)?$/i.test(u.trim());
/** The address a link keeps: always https, added when it is missing. '' while there is no address yet. */
export const webAddress = (u: string) => { const t = u.trim(); return /^https:\/\/\S+$/i.test(t) ? t : looksWeb(t) && !/^http:/i.test(t) ? 'https://' + t : ''; };

// One window for every link. With words selected, the words become the link. With none, the link
// brings its own: the task's number (“Task 2”), “Learner A”, or the page's title.
export function LinkPop({ editor, open, onClose, places }: { editor: Editor; open: boolean; onClose: () => void; places: LinkPlace[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  // One box finds a task (or a notebook page) and takes a web address: typing or pasting an address opens Web page.
  const [q, setQ] = useState('');
  const [tab, setTab] = useState<LinkTab>('task');
  const boxRef = useRef<HTMLInputElement>(null);
  const { classId } = useEditorClass();
  const { targets, versions } = useRefs();
  const pages = useBankPages(classId, open);
  const [words, setWords] = useState('');
  const url = tab === 'web' ? webAddress(q) : '';
  const current = editor.getAttributes('lessonLink').taskId as string | undefined;
  const existing = editor.isActive('lessonLink');
  const own = editor.state.selection.empty && !existing && !editor.isActive('link'); // nothing selected: the link brings its words
  const refs = !!targets && !!editor.schema.nodes.activityRef;
  const inClass = !!classId && !classId.includes(':'); // a file of the teacher's own has no Notebook
  // Teacher’s notes hold links to web pages only: no tasks, learners or notebook pages.
  const inLesson = !!editor.schema.marks.lessonLink;
  const tabs: [LinkTab, string][] = [...(inLesson && (places.length || targets) ? [['task', 'Task'] as [LinkTab, string]] : []), ...(refs ? [['learner', 'Learner'] as [LinkTab, string]] : []), ['web', 'Web page'], ...(inLesson && (inClass || editor.getAttributes('lessonLink').kind === 'notebook') ? [['notebook', 'Notebook'] as [LinkTab, string]] : []), ['suite', 'ELT Suite']];

  useEffect(() => {
    if (open && existing) editor.chain().extendMarkRange('lessonLink').run();
    const web = editor.getAttributes('link').href as string | undefined;
    if (open && web) editor.chain().extendMarkRange('link').run();
    setWords('');
    setTab(web ? 'web' : editor.getAttributes('lessonLink').kind === 'notebook' ? 'notebook' : places.length ? 'task' : 'web');
    setQ(web ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // The cursor goes into the box, so typing never lands in the task, and the words stay marked behind the window.
  useEffect(() => (open ? holdSelection(editor) : undefined), [open, editor]);
  useEffect(() => { if (open && (tab === 'task' || tab === 'web')) boxRef.current?.focus(); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const type = (v: string) => { setQ(v); if (tab !== 'web' && looksWeb(v)) setTab('web'); };
  const toTab = (k: LinkTab) => { if (k !== tab && !(k === 'web' && looksWeb(q))) setQ(''); setTab(k); if (k === 'task' || k === 'web') window.requestAnimationFrame(() => boxRef.current?.focus()); };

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
    const u = url;
    if (own) editor.chain().focus().insertContent([{ type: 'text', text: words.trim() || u.replace(/^https:\/\/(www\.)?/i, '').replace(/\/$/, ''), marks: [{ type: 'link', attrs: { href: u } }] }]).run();
    else if (inLesson) editor.chain().extendMarkRange('lessonLink').unsetMark('lessonLink').setLink({ href: u }).run();
    else editor.chain().setLink({ href: u }).run();
  };

  useEffect(() => {
    if (!open) return;
    // A web address typed but not added yet is kept when the panel closes.
    const keepWeb = () => { if (tab === 'web' && url && url !== (editor.getAttributes('link').href ?? '')) web(); };
    const down = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && !(e.target as Element).closest?.('.sel-list, .pick-over') && (keepWeb(), onClose());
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
  const find = q.trim().toLowerCase();
  const list = places.filter((p) => (p.title || 'Untitled task').toLowerCase().includes(find));
  const found = pages.filter((p) => p.title.toLowerCase().includes(find));
  const pick = (p: LinkPlace) => { const r = refOf(p.id); if (r) refer(r); else mark({ kind: 'task', taskId: p.id, entryId: '' }, p.title || 'Untitled task'); };
  const pickPage = (p: (typeof pages)[number]) => mark({ kind: 'notebook', entryId: p.id, taskId: '' }, p.title);
  // Enter in the box: the address becomes the link, or the first thing found is chosen.
  const enter = () => {
    if (tab === 'web') { if (url) { web(); editor.commands.focus(); onClose(); } }
    else if (find && tab === 'task' && list[0]) pick(list[0]);
    else if (find && tab === 'notebook' && found[0]) pickPage(found[0]);
  };
  const boxName = tab === 'web' ? 'Web address' : tab === 'notebook' ? 'Find a page or type a web address' : 'Find a task or type a web address';
  const remove = (type: 'lessonLink' | 'link') => (
    <button type="button" className="btn link small link-remove" onClick={() => { const c = editor.chain().focus().extendMarkRange(type); (type === 'link' ? c.unsetLink() : c.unsetMark(type)).run(); onClose(); }}>
      Delete link
    </button>
  );

  return (
    <div ref={ref} className="def-pop link-pop" style={{ position: 'fixed', top: pos.top, left: pos.left }} role="dialog" aria-label="Link">
      <span className="pop-type">Link to</span>
      <div className="seg small-seg" role="tablist" aria-label="Link to">
        {tabs.map(([k, name]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => toTab(k)}>{name}</button>)}
      </div>
      {/* Not a form: the notes of a session stand in the form of its window, and Enter there would add the session. */}
      <div className="link-body" role="tabpanel" aria-label={tabs.find(([k]) => k === tab)?.[1]} onKeyDown={(e) => { if (e.key !== 'Enter' || !(e.target instanceof HTMLInputElement) || e.nativeEvent.isComposing) return; e.preventDefault(); e.stopPropagation(); enter(); }}>
        {(tab === 'task' || tab === 'web' || tab === 'notebook') && (
          <input ref={boxRef} className="link-search" aria-label={boxName} type="text" inputMode={tab === 'web' ? 'url' : undefined} autoComplete="off" autoCapitalize="off" spellCheck={false} enterKeyHint={tab === 'web' ? 'go' : 'search'} value={q} placeholder={tab === 'web' ? 'For example, bbc.co.uk/learningenglish' : tab === 'notebook' ? 'Find a page, or paste a web address' : 'Find a task, or paste a web address'} onChange={(e) => type(e.target.value)} />
        )}
        {tab === 'task' && (
          <>
            <span className="hint">{own ? 'Adds the task’s number at your cursor. Learners can tap it to open the task.' : 'Learners can tap your words to open the task.'}</span>
            <div className="link-list">
              {list.length === 0 && <span className="hint">{find ? 'No tasks match your search.' : 'No other tasks in this lesson yet.'}</span>}
              {list.map((p) => {
                const r = refOf(p.id);
                return (
                  <button key={p.id} type="button" className={'link-item' + (current === p.id ? ' on' : '')} onClick={() => pick(p)}>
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
          <>
            {own && <input className="link-search" aria-label="Words to show" value={words} placeholder="Link text (optional)" onChange={(e) => setWords(e.target.value)} />}
            {/^http:/i.test(q.trim()) && <span className="error">Use an address that starts with https://</span>}
            <span className="link-acts">
              <button type="button" className="btn small-btn primary" disabled={!url} onClick={enter}>Add link</button>
              {editor.isActive('link') && remove('link')}
            </span>
          </>
        )}
        {tab === 'notebook' && (
          <div className="link-list">
            {found.length === 0 && <span className="hint">{pages.length ? 'No pages match your search.' : 'No grammar or vocabulary pages yet. Add them in the class Notebook.'}</span>}
            {found.map((p) => (
              <button key={p.id} type="button" className={'link-item' + (editor.getAttributes('lessonLink').entryId === p.id ? ' on' : '')} onClick={() => pickPage(p)}>
                <span className="n">{p.bank === 'vocab' ? 'V' : 'G'}</span>
                <span>{p.title}</span>
              </button>
            ))}
          </div>
        )}
        {tab === 'suite' && <InternalLinks onPick={(url, title) => { const chain = (inLesson ? editor.chain().focus().unsetMark('lessonLink') : editor.chain().focus()).setLink({ href: url }); if (editor.state.selection.empty) chain.insertContent(title); chain.run(); onClose(); }} />}
      </div>
      {existing && (tab === 'task' || tab === 'notebook') && remove('lessonLink')}
    </div>
  );
}
