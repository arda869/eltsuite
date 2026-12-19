import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type Editor, type NodeViewProps } from '@tiptap/react';
import { useEffect, useState } from 'react';
import { NodeSelection } from '@tiptap/pm/state';
import { openElementSettings, registerElement, type ElementProps } from './elementKinds';
import { ElementPanel, PHint } from './ElementPanel';
import { RefChip, useRefs } from '../components/Identity';
import { refSnap, refText, resolveRef, type RefAttrs } from '../lib/identity';

// A reference inside a sentence to another activity ("the words from Activation 2") or to a
// version of this one ("Learner A starts"). It sits on the line like a question number. The label
// comes from the lesson each time, by the target's stable anchor; a target that has gone is
// marked and the teacher is told.

function ActivityRefView({ node, updateAttributes, selected, editor, getPos }: NodeViewProps) {
  const a = node.attrs as RefAttrs & { fresh?: boolean };
  const { targets } = useRefs();
  const view = resolveRef(a, targets);
  // Keep the last label with the reference, for places that have no lesson to look at.
  useEffect(() => {
    if (!editor.isEditable || !targets) return;
    const s = refSnap(view);
    // After this render: updating the node while React renders it makes it flush in the middle.
    if (s && JSON.stringify(s) !== JSON.stringify(a.snap ?? null)) queueMicrotask(() => { try { updateAttributes({ snap: s }); } catch { /* removed meanwhile */ } });
  }, [view.label, view.n, view.icon, view.colour, view.version]); // eslint-disable-line react-hooks/exhaustive-deps
  // A new reference is selected with its Settings open, to choose what it refers to.
  useEffect(() => {
    if (!a.fresh) return;
    queueMicrotask(() => {
      try {
        const pos = getPos();
        if (typeof pos !== 'number') return;
        const tr = editor.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, fresh: false });
        tr.setSelection(NodeSelection.create(tr.doc, pos));
        editor.view.dispatch(tr);
        editor.view.focus();
        openElementSettings(editor, pos);
      } catch { /* removed meanwhile */ }
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <NodeViewWrapper as="span" className="aref-node">
      <span contentEditable={false}>
        <RefChip view={view} editing={selected} />
      </span>
    </NodeViewWrapper>
  );
}

// What a reference points at: another activity in the lesson, or a learner version.
function RefPanel({ node, update }: ElementProps) {
  const a = node.attrs as RefAttrs;
  const { targets, versions, here } = useRefs();
  const view = resolveRef(a, targets);
  const [q, setQ] = useState('');
  const tab = a.kind === 'version' ? 'version' : 'activity';
  const choose = (patch: RefAttrs) => update({ ...patch, snap: refSnap(resolveRef({ ...a, ...patch }, targets)) });
  const list = (targets ?? []).filter((t) => t.anchor !== here && `${t.n} ${t.title} ${t.identity?.name ?? ''}`.toLowerCase().includes(q.trim().toLowerCase()));
  const letters = versions.length ? versions : ['A', 'B'];
  return (
    <ElementPanel
      answer={
        <>
          {view.missing && a.anchor && <p className="aref-warn">“{refText(view)}” is no longer in this lesson. Choose another activity or delete the reference.</p>}
          {!a.anchor && tab === 'activity' && <PHint>Choose the activity this refers to.</PHint>}
          {tab === 'activity' && (
            <>
              {(targets?.length ?? 0) > 6 && <input className="link-search" type="search" aria-label="Find an activity" value={q} placeholder="Find an activity" onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />}
              <span className="link-list">
                {!targets && <span className="hint">Save this activity in a lesson to refer to its other activities.</span>}
                {targets && list.length === 0 && <span className="hint">No other activities in this lesson yet.</span>}
                {list.map((t) => (
                  <button key={t.anchor} type="button" className={'link-item' + (a.anchor === t.anchor ? ' on' : '')} onClick={() => choose({ kind: 'activity', anchor: t.anchor, version: '' })}>
                    <span className="n">{t.n}</span>
                    <span>
                      <RefChip view={resolveRef({ kind: 'activity', anchor: t.anchor }, targets)} />
                      {t.title && <span className="aref-title"> {t.title}</span>}
                    </span>
                  </button>
                ))}
              </span>
            </>
          )}
          {tab === 'version' && (
            <span className="link-list">
              {letters.map((v) => (
                <button key={v} type="button" className={'link-item' + (a.version === v ? ' on' : '')} onClick={() => choose({ kind: 'version', version: v, anchor: '' })}>
                  <RefChip view={resolveRef({ kind: 'version', version: v }, targets)} />
                </button>
              ))}
              <span className="hint">Shows only the sign and name. Learners never see another version’s content.</span>
            </span>
          )}
        </>
      }
    />
  );
}

registerElement('activityRef', {
  name: 'Reference',
  choices: ({ node, update }) => [
    {
      type: 'seg',
      label: 'Refer to',
      value: node.attrs.kind === 'version' ? 'version' : 'activity',
      options: [{ value: 'activity', label: 'An activity' }, { value: 'version', label: 'A learner version' }],
      set: (v) => update(v === 'version' ? { kind: 'version', version: node.attrs.version || 'A', anchor: '' } : { kind: 'activity', version: '' }),
    },
  ],
  Panel: RefPanel,
});

export const ActivityRefNode = Node.create({
  name: 'activityRef',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes: () => ({
    kind: { default: 'activity' },
    anchor: { default: '' },
    version: { default: '' },
    snap: { default: null, parseHTML: (el) => JSON.parse((el as HTMLElement).getAttribute('data-snap') || 'null'), renderHTML: (a) => ({ 'data-snap': JSON.stringify(a.snap) }) },
    fresh: { default: false, rendered: false },
  }),
  parseHTML: () => [{ tag: 'span[data-aref]' }],
  renderHTML: ({ HTMLAttributes }) => ['span', mergeAttributes(HTMLAttributes, { 'data-aref': '' })],
  addNodeView: () => ReactNodeViewRenderer(ActivityRefView),
});

export const insertActivityRef = (editor: Editor) => editor.chain().focus().insertContent({ type: 'activityRef', attrs: { fresh: true } }).run();

export const REF_TOOL_FACE = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="7" width="8" height="10" rx="2" />
    <path d="M14 12h7M18 8.5l3.5 3.5-3.5 3.5" />
  </svg>
);
