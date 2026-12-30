import { useEffect, useMemo, useRef, useState } from 'react';
import type { Editor } from '@tiptap/react';
import { yUndoPluginKey } from 'y-prosemirror';
import { holdSelection } from '../editor/holdSelection';
import { textColor } from '../editor/TextColor';
import { highlightBg } from '../editor/Highlight';
import { onPhone } from '../lib/useMedia';
import { backToText, bringTo, SideWindow } from './SideWindow';
import { checkBlocks, reviewBlocks, type Issue } from './accessibilityCheck';

// Tools → Check accessibility: the checks (accessibilityCheck.ts) in a side window, each with Go to
// and a suggested fix. Anyone who can open the document can see the checks; only people who can
// edit can make the fixes, and that is checked again when a fix is chosen.
// A lesson has a text for each task: the open one is checked here with its fixes, the others are counted, each with
// a button that opens it.
export type OtherTasks = { list: { id: string; title: string; content: unknown }[]; open: (id: string) => void };
export function useAccessibilityCheck(editor: Editor | null, canFix: () => boolean, page: { colour?: string; pt?: number }, lesson?: OtherTasks) {
  const [open, setOpen] = useState(false);
  return {
    open: () => setOpen(true),
    close: () => setOpen(false),
    panel: open && editor && <AccessibilityPanel editor={editor} canFix={canFix} page={page} lesson={lesson} onClose={() => { setOpen(false); backToText(editor); }} />,
  };
}

// A colour the check can read: CSS variables are read from the page the text is on.
function resolve(c: string | undefined, el: Element): string | null {
  if (!c) return null;
  const v = /^var\((--[\w-]+)\)$/.exec(c.trim());
  if (!v) return c;
  return getComputedStyle(el).getPropertyValue(v[1]).trim() || null;
}

function AccessibilityPanel({ editor, canFix, page, lesson, onClose }: { editor: Editor; canFix: () => boolean; page: { colour?: string; pt?: number }; lesson?: OtherTasks; onClose: () => void }) {
  const [revision, setRevision] = useState(0);
  const [writing, setWriting] = useState<{ id: string; text: string } | null>(null);
  const [done, setDone] = useState('');
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    const update = () => setRevision((n) => n + 1);
    editor.on('update', update);
    return () => { editor.off('update', update); };
  }, [editor]);
  useEffect(() => { if (!onPhone()) box.current?.querySelector<HTMLElement>('button, [tabindex]')?.focus(); }, []);
  const check = (doc: unknown) => {
    const dom = editor.view.dom;
    return reviewBlocks(checkBlocks(doc as never, {
      colour: (k) => resolve(textColor(k), dom),
      highlight: (k) => resolve(highlightBg(k), dom),
      page: page.colour && /^#[0-9a-f]{6}$/i.test(page.colour) ? page.colour : '#ffffff',
      pt: page.pt,
    }));
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const issues = useMemo<Issue[]>(() => check(editor.state.doc), [editor, revision, page.colour, page.pt]);
  const others = useMemo(() => (lesson?.list ?? []).flatMap((t) => {
    try { const n = check(editor.schema.nodeFromJSON(t.content)).length; return n ? [{ id: t.id, title: t.title, n }] : []; } catch { return []; } // a task this editor can't read is left out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [editor, lesson?.list]);
  const where = lesson ? 'task' : 'tab';
  const editable = canFix();
  const goTo = (i: Issue) => {
    if (i.from === undefined) return;
    const node = editor.state.doc.nodeAt(i.from);
    const chain = onPhone() ? editor.chain() : editor.chain().focus();
    if (node && !node.isText && (node.isAtom || node.type.name === 'table')) chain.setNodeSelection(i.from); else chain.setTextSelection({ from: i.from + (node?.isTextblock ? 1 : 0), to: i.to !== undefined ? i.to - (node?.isTextblock ? 1 : 0) : i.from });
    if (!onPhone()) return void chain.scrollIntoView().run();
    chain.run(); holdSelection(editor); bringTo(editor, i.from, 0.2);
  };
  // Every fix is one step to undo, and checked against who can edit when it is chosen.
  const fix = (change: () => boolean | void, said: string) => {
    if (!canFix() || !editor.isEditable) { setDone(`Only people who can edit this ${lesson ? 'lesson' : 'document'} can make changes.`); return; }
    const undo = yUndoPluginKey.getState(editor.state)?.undoManager;
    undo?.stopCapturing();
    if (change() !== false) setDone(said);
    undo?.stopCapturing();
    setWriting(null);
  };
  const setAttrs = (pos: number, attrs: Record<string, unknown>) => { const n = editor.state.doc.nodeAt(pos); if (!n) return false; editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...n.attrs, ...attrs })); return true; };
  const describe = (i: Issue, text: string) => fix(() => setAttrs(i.from!, { alt: text.trim().slice(0, 300), decorative: false }), 'Description added.');
  const relink = (i: Issue, text: string) => fix(() => {
    const t = text.trim();
    if (!t || i.from === undefined || i.to === undefined) return false;
    const marks = editor.state.doc.resolve(i.from + 1).marks();
    editor.view.dispatch(editor.state.tr.replaceWith(i.from, i.to, editor.schema.text(t, marks)));
  }, 'Link words changed.');
  const headingRow = (i: Issue) => fix(() => {
    const table = editor.state.doc.nodeAt(i.from!);
    if (!table) return false;
    const tr = editor.state.tr, row = table.child(0);
    let pos = i.from! + 2;
    row.forEach((cell) => { tr.setNodeMarkup(pos, editor.schema.nodes.tableHeader, cell.attrs); pos += cell.nodeSize; });
    editor.view.dispatch(tr);
  }, 'The first row is now headings.');
  const level = (i: Issue) => fix(() => setAttrs(i.from!, { level: i.level }), `Changed to heading ${i.level}.`);
  const plainColour = (i: Issue) => fix(() => { editor.view.dispatch(editor.state.tr.removeMark(i.from!, i.to!, editor.schema.marks.textColor).removeMark(i.from!, i.to!, editor.schema.marks.highlight)); }, 'Text colour set back to the usual colour.');
  const count = issues.length;
  return <SideWindow ref={box} editor={editor} title="Accessibility check" close="Close accessibility check" className="document-check" onClose={onClose} onKeyDown={(e) => { if (e.key === 'Escape' && !(e.target as HTMLElement).closest('input')) { e.preventDefault(); onClose(); } }}>
    <p className="document-check-summary" role="status">{count ? `${count} ${count === 1 ? 'thing' : 'things'} to check in this ${where}.` : `Nothing to fix in this ${where}. Pictures have descriptions, headings are in order, links say what they open, tables have headings and the text is easy to read.`}</p>
    {!editable && count > 0 && <p className="document-check-note">You can see what to check, but only people who can edit can make the changes.</p>}
    {done && <p className="document-check-done" role="status">{done}</p>}
    <ul className="document-check-list">
      {issues.map((i) => (
        <li key={i.id} className={'document-check-item rule-' + i.rule}>
          <strong>{i.title}</strong>
          <span>{i.fix}</span>
          {i.text && i.rule !== 'link' && <q>{i.text.length > 60 ? i.text.slice(0, 60) + '…' : i.text}</q>}
          {writing?.id === i.id ? (
            <form className="document-check-write" onSubmit={(e) => { e.preventDefault(); (i.rule === 'image' ? describe : relink)(i, writing.text); }}>
              <label>{i.rule === 'image' ? 'Describe the picture' : 'Link text'}<input autoFocus value={writing.text} maxLength={300} onChange={(e) => setWriting({ id: i.id, text: e.target.value })} onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setWriting(null); } }} /></label>
              <span className="document-check-actions"><button type="button" onClick={() => setWriting(null)}>Cancel</button><button type="submit" className="primary" disabled={!writing.text.trim()}>Save</button></span>
            </form>
          ) : (
            <span className="document-check-actions">
              <button type="button" onClick={() => goTo(i)}>Show me</button>
              {editable && i.rule === 'image' && <><button type="button" onClick={() => setWriting({ id: i.id, text: '' })}>Describe it…</button><button type="button" onClick={() => fix(() => setAttrs(i.from!, { decorative: true, alt: '' }), 'Marked as decorative. Screen readers will skip it.')}>Mark as decorative</button></>}
              {editable && i.rule === 'heading' && i.level && <button type="button" onClick={() => level(i)}>Make it heading {i.level}</button>}
              {editable && i.rule === 'table' && <button type="button" onClick={() => headingRow(i)}>Make the first row headings</button>}
              {editable && i.rule === 'link' && <button type="button" onClick={() => setWriting({ id: i.id, text: '' })}>Change the words…</button>}
              {editable && i.rule === 'contrast' && <button type="button" onClick={() => plainColour(i)}>Use the usual colour</button>}
            </span>
          )}
        </li>
      ))}
    </ul>
    {lesson && <div className="document-check-others">
      <strong>The other tasks</strong>
      {others.length ? <ul className="document-check-list">{others.map((t) => <li key={t.id} className="document-check-item"><strong>{t.title || 'Untitled task'}</strong><span>{t.n} {t.n === 1 ? 'thing' : 'things'} to check.</span><span className="document-check-actions"><button type="button" onClick={() => lesson.open(t.id)}>Open this task</button></span></li>)}</ul>
        : <p className="document-check-summary">Nothing to fix in the other tasks.</p>}
    </div>}
  </SideWindow>;
}
