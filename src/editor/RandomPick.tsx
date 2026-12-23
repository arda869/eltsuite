import { changeWithUndo } from './rowKeys';
import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { newId } from '../lib/tasks';
import { Grip } from './nodes';
import { PickStage } from '../components/PickStage';
import { PICK_COLOURS, PICK_MOTIFS, motifBackground, pickMotif, type PickLook } from '../components/pickLooks';
import { useState } from 'react';
import type { JSONContent } from '@tiptap/core';
import { ItemGrid, type GridChange, type GridColumn } from '../communicative/ItemGrid';
import { ViewSwitch } from '../communicative/ActivityEditor';
import { fieldDoc, mainWords, wordsParagraph } from '../communicative/richFields';
import { CardField } from './RichAttrField';
import { moveChild } from '../communicative/moveChild';
import type { ActivityItem } from '../communicative/model';
import '../communicative/pieces.css';
import type { Node as PMNode } from '@tiptap/pm/model';
import { deleteWithUndo } from './deleteWithUndo';
import { withRest } from './AtRest';
import type { ElementProps } from './elementKinds';

// The cards as a table, the same one the communicative activities use: a name and the words on each card.
// The card text uses the card editor (words and marks). Pictures and questions go in the cards themselves (Cards).
// The name uses the card editor too (words and marks): the card shows them once it's drawn; the wheel
// and the boxes draw its plain words.
const PICK_COLUMNS = (mode: PickMode): GridColumn[] => [
  { key: 'title', label: mode === 'wheel' ? 'Label on the wheel' : 'Card name', width: '1fr', placeholder: mode === 'wheel' ? 'Optional' : 'Optional, shown after it’s drawn', rich: 'words', get: (i) => i.title ?? '', doc: (i) => fieldDoc(i, 'title') },
  { key: 'text', label: 'Card text', width: '2fr', placeholder: 'What learners read', rich: 'words', get: (i) => mainWords(i, true).text, doc: (i) => mainWords(i, true).doc },
];
// The card's words go where its first words were; a picture or question it holds stays where it is.
const withWords = (card: PMNode, words: JSONContent[]): JSONContent[] => {
  const old = (card.toJSON().content ?? []) as JSONContent[], out: JSONContent[] = [];
  let placed = false;
  for (const n of old) { if (wordsParagraph(n)) { if (!placed) out.push(...words); placed = true; } else out.push(n); }
  return placed ? out : [...words, ...out];
};

// A small, non-interactive preview of how learners will see it.
function PickPreview({ mode, look, motif, titles }: { mode: PickMode; look: PickLook; motif: string; titles: string[] }) {
  return (
    <div className="pick-preview-inner" aria-hidden="true">
      <PickStage mode={mode} look={look} motif={motif} repeat titles={titles} state={{ h: [], b: [] }} canDraw={false} onDraw={() => {}} renderCard={() => null} />
    </div>
  );
}

// "Draw a card": a pile of cards with rich text (and questions) on them. Learners draw one at random.
// The same cards can be shown as a spinning wheel or as boxes to open.

export type PickMode = 'cards' | 'wheel' | 'boxes';
export const PICK_MODES: { key: PickMode; label: string }[] = [
  { key: 'cards', label: 'Draw a card' },
  { key: 'wheel', label: 'Spin the wheel' },
  { key: 'boxes', label: 'Open a box' },
];

// The cards as rows: what the table shows, and its edits written straight into the cards, in one step (one undo).
function usePickCards(editor: NodeViewProps['editor'], node: PMNode, here: () => number | undefined) {
  const items: ActivityItem[] = node.content.content.map((c, i) => ({ id: String(c.attrs.id ?? i), title: String(c.attrs.title ?? ''), content: c.toJSON().content ?? [], ...(c.attrs.titleDoc ? { rich: { title: c.attrs.titleDoc } } : {}) }));
  const applyGrid = (changes: GridChange[], add: number) => {
    const pos = here(); if (typeof pos !== 'number') return;
    editor.commands.command(({ tr, state }) => {
      const { pickCard, paragraph } = state.schema.nodes;
      const childAt = (n: number) => { const parent = tr.doc.nodeAt(pos); if (!parent || n >= parent.childCount) return null; let at = pos + 1; for (let i = 0; i < n; i++) at += parent.child(i).nodeSize; return { at, node: parent.child(n) }; };
      if (add > 0) { const parent = tr.doc.nodeAt(pos); if (!parent) return false; tr.insert(pos + parent.nodeSize - 1, Array.from({ length: add }, () => pickCard.create({ title: '' }, paragraph.create()))); }
      for (const ch of [...changes].sort((a, b) => b.row - a.row)) {
        const card = childAt(ch.row); if (!card) continue;
        if (ch.key === 'title') tr.setNodeMarkup(card.at, undefined, { ...card.node.attrs, title: ch.value, titleDoc: ch.doc === undefined ? null : ch.doc });
        else if (ch.key === 'text') {
          const words = ch.doc?.content?.length ? ch.doc.content : [ch.value ? { type: 'paragraph', content: [{ type: 'text', text: ch.value }] } : { type: 'paragraph' }];
          tr.replaceWith(card.at + 1, card.at + card.node.nodeSize - 1, withWords(card.node, words).map((n) => state.schema.nodeFromJSON(n)));
        }
      }
      return true;
    });
  };
  const removeRows = (rows: number[]) => {
    const pos = here(); if (typeof pos !== 'number') return;
    const drop = [...new Set(rows)].sort((a, b) => b - a).slice(0, Math.max(0, node.childCount - 1));
    editor.commands.command(({ tr }) => { for (const n of drop) { const parent = tr.doc.nodeAt(pos); if (!parent || n >= parent.childCount) continue; let at = pos + 1; for (let i = 0; i < n; i++) at += parent.child(i).nodeSize; tr.delete(at, at + parent.child(n).nodeSize); } return true; });
  };
  const grid = <ItemGrid columns={PICK_COLUMNS((node.attrs.mode ?? 'cards') as PickMode)} items={items} label="Cards" minRows={1} onChange={applyGrid} onRemove={rows => changeWithUndo(editor, rows.length > 1 ? 'Cards removed.' : 'Card removed.', () => removeRows(rows))} onMove={(from, to) => { const pos = here(); if (typeof pos === 'number') moveChild(editor, pos, from, to); }} noun="card" />;
  return { grid };
}

// How the pile is played and how it looks: in the element while it is new, and in its settings.
function PickSettings({ node, update }: { node: PMNode; update: (patch: Record<string, unknown>) => void }) {
  const repeat = !!node.attrs.repeat;
  const play = node.attrs.play === 'class' ? 'class' : 'own';
  const whoDraws = node.attrs.whoDraws === 'anyone' ? 'anyone' : 'teacher';
  return (
      <div className="pick-settings" contentEditable={false}>
        <span className="seg small-seg" role="radiogroup" aria-label="Repeats">
          <button type="button" role="radio" aria-checked={!repeat} className={!repeat ? 'on' : ''} onClick={() => update({ repeat: false })} title="Once a card is drawn it leaves the pile">
            Each card once
          </button>
          <button type="button" role="radio" aria-checked={repeat} className={repeat ? 'on' : ''} onClick={() => update({ repeat: true })} title="Every draw is from the full pile">
            Cards can repeat
          </button>
        </span>
        <span className="seg small-seg" role="radiogroup" aria-label="Who plays">
          <button type="button" role="radio" aria-checked={play === 'own'} className={play === 'own' ? 'on' : ''} onClick={() => update({ play: 'own' })} title="Every learner draws on their own screen">
            Each learner plays alone
          </button>
          <button type="button" role="radio" aria-checked={play === 'class'} className={play === 'class' ? 'on' : ''} onClick={() => update({ play: 'class' })} title="One pile for the class; every draw shows on everyone’s screen">
            Together, on every screen
          </button>
        </span>
        {play === 'class' && (
          <span className="seg small-seg" role="radiogroup" aria-label="Who can draw">
            <button type="button" role="radio" aria-checked={whoDraws === 'teacher'} className={whoDraws === 'teacher' ? 'on' : ''} onClick={() => update({ whoDraws: 'teacher' })}>
              Only I draw
            </button>
            <button type="button" role="radio" aria-checked={whoDraws === 'anyone'} className={whoDraws === 'anyone' ? 'on' : ''} onClick={() => update({ whoDraws: 'anyone' })}>
              Any learner can draw
            </button>
          </span>
        )}
        <span className="pick-look" role="radiogroup" aria-label="Motif">
          <span className="hint">Motif</span>
          {PICK_MOTIFS.map((m) => { const on = pickMotif(node.attrs.motif) === m.key, bg = motifBackground(m.key, '#975f40'); return (
            <button key={m.key} type="button" role="radio" aria-checked={on} title={m.label} aria-label={m.label} className={'motif-sw' + (on ? ' on' : '')} style={{ backgroundImage: bg.image, backgroundSize: bg.size === 'cover' ? 'cover' : '12px auto', backgroundRepeat: bg.repeat }} onClick={() => update({ motif: m.key })} />
          ); })}
        </span>
        <span className="pick-look" role="radiogroup" aria-label="Colour">
          <span className="hint">Colour</span>
          {PICK_COLOURS.map((c) => { const on = (node.attrs.look ?? 'graphite') === c.key; return (
            <button key={c.key} type="button" role="radio" aria-checked={on} title={c.label} aria-label={c.label} className={'colour-dot' + (on ? ' on' : '')} style={{ background: c.bg }} onClick={() => update({ look: c.key })}><i style={{ background: c.fg }} /></button>
          ); })}
        </span>
      </div>
  );
}

// Random pick's settings: the same choices, then its cards as a table. The element keeps the look learners see.
export function RandomPickPanel({ editor, node, pos, update }: ElementProps) {
  const { grid } = usePickCards(editor, node, () => pos);
  return (
    <div className="pick-panel">
      <PickSettings node={node} update={update} />
      <div className="ca-grid-wrap"><div className="ca-grid-head"><b>Cards</b><span className="hint">{node.childCount} {node.childCount === 1 ? 'card' : 'cards'}</span></div>{grid}</div>
      <p className="el-hint">For a picture or a question on a card, choose Cards in the element when you add it, or type in the table here.</p>
    </div>
  );
}

function RandomPickView(props: NodeViewProps) {
  const { node, updateAttributes, deleteNode, editor, getPos, selected } = props;
  const mode = (node.attrs.mode ?? 'cards') as PickMode;
  const [view, setView] = useState<'cards' | 'table'>(() => { try { return localStorage.getItem('ca.itemView') === 'cards' ? 'cards' : 'table'; } catch { return 'table'; } });
  const showView = (v: 'cards' | 'table') => { setView(v); try { localStorage.setItem('ca.itemView', v); } catch { /* fine */ } };
  const showCards = view === 'cards';
  const here = () => (typeof getPos === 'function' ? getPos() : undefined);
  const { grid } = usePickCards(editor, node, here);
  const addCard = () => {
    const pos = typeof getPos === 'function' ? getPos() : undefined;
    if (typeof pos !== 'number') return;
    const end = pos + node.nodeSize - 1;
    editor.chain().insertContentAt(end, newPickCard(node.childCount)).focus(end + 2).run();
  };
  return (
    <NodeViewWrapper className={'pick-node block-node mode-' + mode + (selected ? ' is-selected' : '') + (showCards ? '' : ' pick-cards-hidden')}>
      <div className="mcq-tools pick-tools" contentEditable={false}>
        <Grip editor={editor} getPos={getPos} />
        <span className="block-label">Random pick</span>
        <span className="seg small-seg" role="radiogroup" aria-label="Show as">
          {PICK_MODES.map((m) => (
            <button key={m.key} type="button" role="radio" aria-checked={mode === m.key} className={mode === m.key ? 'on' : ''} onClick={() => updateAttributes({ mode: m.key })}>
              {m.label}
            </button>
          ))}
        </span>
        <button type="button" className="remove" onClick={() => deleteWithUndo(deleteNode, editor)}>
          Delete
        </button>
      </div>
      <PickSettings node={node} update={updateAttributes} />
      <div className={'pick-preview pick-preview-' + mode} contentEditable={false}>
        <PickPreview mode={mode} look={(node.attrs.look ?? 'graphite') as PickLook} motif={pickMotif(node.attrs.motif)} titles={node.content.content.map((c) => c.attrs.title as string)} />
      </div>
      <div className="ca-grid-wrap" contentEditable={false}>
        <div className="ca-grid-head"><b>Cards</b><span className="hint">{node.childCount} {node.childCount === 1 ? 'card' : 'cards'}</span><ViewSwitch view={view} onView={showView} /></div>
        {!showCards && grid}
      </div>
      <NodeViewContent className="pick-cards" />
      {showCards && <div className="pick-foot" contentEditable={false}>
        <button type="button" className="btn small-btn dashed" onClick={addCard}>
          Add a card
        </button>
        <span className="hint">Cards can hold text, pictures and questions. Questions only count once their card is drawn.</span>
      </div>}
    </NodeViewWrapper>
  );
}

function PickCardView({ node, updateAttributes, deleteNode, editor, getPos }: NodeViewProps) {
  const pos = typeof getPos === 'function' ? getPos() : undefined;
  const parent = typeof pos === 'number' ? editor.state.doc.resolve(pos).parent : null;
  const only = parent?.type.name === 'randomPick' && parent.childCount <= 1;
  const mode = parent?.attrs.mode ?? 'cards';
  const activity = parent?.type.name === 'communicativeActivity';
  const titleLabel = activity ? (parent?.attrs.kind === 'spot' ? 'Text with the picture (optional)' : 'Item text (optional with a picture)') : mode === 'wheel' ? 'Label on the wheel (optional)' : 'Card name (optional, shown after it’s drawn)';
  return (
    <NodeViewWrapper className="pick-card-node">
      <div className="pick-card-head" contentEditable={false}>
        <span className="pick-card-n" />
        {/* An activity's cards are typed in the activity's own cards and table, with their marks there. */}
        {activity ? <input aria-label={titleLabel} className="pick-card-title" value={node.attrs.title ?? ''} placeholder={titleLabel} onChange={(e) => updateAttributes({ title: e.target.value })} />
          : <CardField tools="words" className="pick-card-title" label={titleLabel} placeholder={titleLabel} name={typeof pos === 'number' ? `card ${editor.state.doc.resolve(pos).index() + 1}` : 'the card'}
            doc={node.attrs.titleDoc ?? null} text={node.attrs.title ?? ''}
            onChange={(doc, text) => updateAttributes({ title: text, titleDoc: doc })} />}
        {!only && (
          <button type="button" className="icon-btn" aria-label="Delete card" title="Delete card" onClick={() => deleteWithUndo(deleteNode, editor)}>
            ×
          </button>
        )}
      </div>
      <NodeViewContent className="pick-card-body" />
    </NodeViewWrapper>
  );
}

export const PickCard = Node.create({
  name: 'pickCard',
  content: 'block+',
  defining: true,
  isolating: true,
  addAttributes: () => ({
    title: { default: '' },
    // The name's words with their marks (src/communicative/richFields.ts); null when plain. `title` keeps the plain words.
    titleDoc: { default: null, parseHTML: (el: HTMLElement) => { try { return JSON.parse(el.getAttribute('data-title-doc') || 'null'); } catch { return null; } }, renderHTML: (a: { titleDoc?: unknown }) => (a.titleDoc ? { 'data-title-doc': JSON.stringify(a.titleDoc) } : {}) },
  }),
  parseHTML: () => [{ tag: 'div[data-pick-card]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-pick-card': '' }), 0],
  addNodeView: () => ReactNodeViewRenderer(PickCardView),
});

export const RandomPick = Node.create({
  name: 'randomPick',
  group: 'block',
  content: 'pickCard+',
  defining: true,
  isolating: true,
  draggable: true,
  addAttributes: () => ({
    id: { default: null },
    mode: { default: 'cards' },
    repeat: { default: false },
    play: { default: 'own' }, // 'own': each learner plays alone · 'class': one pile, the same on every screen
    whoDraws: { default: 'teacher' },
    look: { default: 'graphite' },
    motif: { default: 'lattice' },
    symbol: { default: '✦' }, // no longer shown: the motif replaced it
  }),
  parseHTML: () => [{ tag: 'div[data-random-pick]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-random-pick': '' }), 0],
  addNodeView: () => ReactNodeViewRenderer(withRest(RandomPickView, 'Random pick', { holdsContent: true, ownPanel: true })),
});

export const newPickCard = (_i = 0) => ({ type: 'pickCard', attrs: { title: '' }, content: [{ type: 'paragraph' }] });
export const newRandomPick = (mode: PickMode = 'cards') => ({
  type: 'randomPick',
  attrs: { id: newId(), mode, repeat: false, play: 'own', whoDraws: 'teacher' },
  content: [newPickCard(), newPickCard(), newPickCard()],
});
