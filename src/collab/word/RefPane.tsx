import { useEffect, useMemo, useState } from 'react';
import type { Editor } from '@tiptap/react';
import { Window } from '../../components/Window';
import { PSection, PSeg } from '../../editor/ElementPanel';
import { CAP_KINDS, GONE, isCap, REF_KINDS, refText, showsFor, type RefKind, type Show, type Target } from '../refs';
import { Pick } from '../paneFields';
import { goTo, insertRef, pagesOf, refsNow, selectedNode, setAt, setCap, useRefs, type RefAttrs } from './refNodes';

// What stands in the text and refers to something else, in the document's pane: a cross-reference, an index entry, a
// footnote or endnote, a contents list. And, for a caption, what kind of thing it is about.
const field = 'el-field';
export function RefPane({ editor, onPick }: { editor: Editor; onPick: () => void }) {
  const x = selectedNode(editor, 'crossRef', 'indexEntry', 'footnote', 'toc'), refs = refsNow(editor);
  if (!x) return null;
  const set = (attrs: Record<string, unknown>) => setAt(editor, x.from, x.node.type.name, attrs);
  const remove = (label: string) => <button type="button" className="btn small-btn ghost tp-clear" onClick={() => { editor.chain().focus().deleteSelection().run(); }}>{label}</button>;
  if (x.node.type.name === 'crossRef') {
    const a = x.node.attrs as RefAttrs, t = refs.byId.get(a.target);
    return (
      <PSection title="Cross-reference">
        {t ? <p className="tp-say">{REF_KINDS.find((k) => k.k === t.kind)!.label.replace(/s$/, '')}: <b>{[t.num, t.text].filter(Boolean).join(t.kind === 'caption' ? '. ' : ' ').slice(0, 90)}</b></p>
          : <p className="tp-say is-gone" role="status"><b>{GONE}.</b> {a.last ? `“${a.last}”` : 'The item'} is no longer in the document. Choose something else, or remove the cross-reference.</p>}
        {t && <Pick label="Show" value={a.show} options={showsFor(t.kind, !!t.num).map((s) => [s.k, s.label] as [string, string])} set={(show) => set({ show })} />}
        <div className="tp-acts">
          {t && <button type="button" className="btn small-btn" onClick={() => goTo(editor, t.node)}>Go to it</button>}
          <button type="button" className="btn small-btn" onClick={onPick}>Choose something else…</button>
        </div>
        {remove('Remove cross-reference')}
      </PSection>
    );
  }
  if (x.node.type.name === 'indexEntry') return (
    <PSection title="Index entry">
      <Words label="Word in the index" value={String(x.node.attrs.term ?? '')} set={(term) => set({ term })} at={x.from} />
      <Words label="Subentry" value={String(x.node.attrs.sub ?? '')} hint="Optional. “Fruit” with “apples” under it." set={(sub) => set({ sub })} at={x.from} />
      <p className="tp-say">Only people who can edit can see the marker. It doesn’t print.</p>
      {remove('Remove index entry')}
    </PSection>
  );
  if (x.node.type.name === 'footnote') {
    const end = x.node.attrs.kind === 'end', n = [...refs.notes.values()].find((r) => r.node.pos === x.from);
    return (
      <PSection title={end ? 'Endnote' : 'Footnote'}>
        <Words key={x.from} label={`${end ? 'Endnote' : 'Footnote'} ${n?.label ?? ''}`} value={String(x.node.attrs.text ?? '')} long set={(text) => set({ text })} at={x.from} />
        <PSeg label="Position" value={end ? 'end' : 'foot'} options={[['foot', 'Footnote'], ['end', 'Endnote']]} set={(kind) => set({ kind })} />
        {remove(end ? 'Remove endnote' : 'Remove footnote')}
      </PSection>
    );
  }
  const of = String(x.node.attrs.of ?? '');
  return (
    <PSection title={of === 'index' ? 'Index' : of ? `List of ${of.toLowerCase()}s` : 'Table of contents'}>
      {of !== 'index' && <Pick label="Lists" value={of} options={[['', 'Headings'], ...CAP_KINDS.map((k) => [k, k + 's'] as [string, string])]} set={(v) => set({ of: v || null })} />}
      {of !== 'index' && <label className="el-check"><input type="checkbox" checked={!!x.node.attrs.pages} onChange={(e) => set({ pages: e.target.checked || null })} /><span>Page numbers</span></label>}
      <p className="tp-say">This list updates by itself. You can see page numbers in Pages view and in print.</p>
      {remove('Remove it')}
    </PSection>
  );
}
function Words({ label, value, set, hint, long, at }: { label: string; value: string; set: (v: string) => void; hint?: string; long?: boolean; at: number }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value, at]);
  const save = () => { if (v !== value) set(v.trim()); };
  const props = { value: v, 'aria-label': label, onBlur: save };
  return <label className={field}><span className="el-label">{label}</span>
    {long ? <textarea className="tp-start tp-long" rows={4} {...props} onChange={(e) => setV(e.target.value)} /> : <input className="tp-start" maxLength={120} {...props} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } }} />}
    {hint && <span className="el-hint">{hint}</span>}</label>;
}
/** A caption's kind, when the cursor is in one. */
export function CaptionSection({ editor }: { editor: Editor }) {
  const n = editor.state.selection.$from.parent, cap = n.type.name === 'paragraph' ? n.attrs.cap : null, label = refsNow(editor).caps, at = editor.state.selection.$from.depth ? editor.state.selection.$from.before() : -1;
  if (!cap && n.attrs.pstyle !== 'caption') return null;
  const now = [...label].find(([x]) => x.pos === at)?.[1];
  return (
    <PSection title="Caption">
      <Pick label="Label" value={isCap(cap) ? cap : ''} options={[...CAP_KINDS.map((k) => [k, k] as [string, string]), ['', 'No label or number']]} set={(v) => setCap(editor, isCap(v) ? v : null)} />
      {now && <p className="tp-say">This is {now}. The number updates by itself.</p>}
    </PSection>
  );
}

/** Insert → Cross-reference: what to point to, and what it says. */
export function CrossRefDialog({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const refs = useRefs(editor, () => refsNow(editor).all.map((t) => [t.kind, t.num, t.text, t.node.pos])), all = useMemo(() => refsNow(editor).all, [refs]); // eslint-disable-line react-hooks/exhaustive-deps
  const old = selectedNode(editor, 'crossRef')?.node.attrs as RefAttrs | undefined, was = old && all.find((t) => t.id === old.target);
  const [kind, setKind] = useState<RefKind>(() => was?.kind ?? REF_KINDS.find((k) => all.some((t) => t.kind === k.k))?.k ?? 'heading');
  const [chosen, setChosen] = useState<number | undefined>(was?.node.pos), [show, setShow] = useState<Show | null>(old?.show ?? null);
  const list = all.filter((t) => t.kind === kind), t = list.find((x) => x.node.pos === chosen), shows = showsFor(kind, t ? !!t.num : list.some((x) => x.num)), as = shows.some((s) => s.k === show) ? show! : shows[0].k;
  const say = (x: Target) => [x.num, x.text || (x.kind === 'footnote' || x.kind === 'endnote' ? 'Empty note' : '')].filter(Boolean).join(x.kind === 'caption' ? '. ' : '  ');
  const NONE: Record<RefKind, string> = {
    caption: 'No captions yet. Add one to a table or picture with Insert, Caption.', heading: 'No headings yet. Give a line a heading style to add it here.', item: 'No numbered lists yet. Add one to the text first.',
    bookmark: 'No bookmarks yet. Add one with Insert, Bookmark.', footnote: 'No footnotes yet. Add one with Insert, Footnote.', endnote: 'No endnotes yet. Add one with Insert, Endnote.',
  };
  const preview = t && refText(t, as, () => pagesOf(editor.view, [t.node]) ?? null);
  return (
    <Window title={old ? 'Change cross-reference' : 'Cross-reference'} size="md" steady className="xr-win" onClose={onClose} onSubmit={() => { if (!t) return; insertRef(editor, t, as); onClose(); }}
      note={t ? <>It says “{preview === '–' ? 'the page number' : preview}”</> : 'Choose an item to link'}
      actions={<><button type="button" className="btn" onClick={onClose}>Cancel</button><button type="submit" className="btn primary" disabled={!t}>{old ? 'Change it' : 'Add cross-reference'}</button></>}>
      <div className="xr-body">
        <div className="xr-top">
          <Pick label="Linked item" value={kind} options={REF_KINDS.map((k) => [k.k, k.label] as [string, string])} set={(v) => { setKind(v as RefKind); setChosen(undefined); }} />
          <Pick label="Show" value={as} options={shows.map((s) => [s.k, s.label] as [string, string])} set={(v) => setShow(v as Show)} />
        </div>
        {list.length ? <div className="xr-list" role="radiogroup" aria-label="Choose an item to link">
          {list.map((x, i) => <button key={x.node.pos} type="button" role="radio" aria-checked={x === t} tabIndex={x === t || (!t && !i) ? 0 : -1} className={x === t ? 'on' : ''} onClick={() => setChosen(x.node.pos)} onKeyDown={(e) => { const by = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0; if (!by) return; e.preventDefault(); const next = list[i + by]; if (next) { setChosen(next.node.pos); ((e.currentTarget.parentElement as HTMLElement).children[i + by] as HTMLElement).focus(); } }}>{say(x)}</button>)}
        </div> : <p className="xr-none">{NONE[kind]}</p>}
      </div>
    </Window>
  );
}
