import { changeWithUndo } from './rowKeys';
import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { newId } from '../lib/tasks';
import { Grip } from './nodes';
import { PickStage } from '../components/PickStage';
import { PICK_COLOURS, PICK_MOTIFS, motifBackground, pickMotif, type PickLook } from '../components/pickLooks';
import { useContext, useEffect, useState } from 'react';
import type { JSONContent } from '@tiptap/core';
import { ItemGrid, type GridChange, type GridColumn } from '../communicative/ItemGrid';
import { fieldDoc, mainWords, wordsParagraph } from '../communicative/richFields';
import { CardField } from './RichAttrField';
import { moveChild } from '../communicative/moveChild';
import type { ActivityItem } from '../communicative/model';
import '../communicative/pieces.css';
import type { Node as PMNode } from '@tiptap/pm/model';
import { deleteWithUndo } from './deleteWithUndo';
import { InPlace, withRest } from './AtRest';
import { useElementAct, type ElementProps } from './elementKinds';
import { PHint, PSeg } from './ElementPanel';
import { INTERACTION_NAME } from '../lib/interaction';
import { usePickWay } from '../lib/pickWay';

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

// Random pick's settings, beside the page: how it's played, the card back, then its cards as a table. Nothing of
// this is drawn on the page, which shows what learners see.
export function RandomPickPanel({ editor, node, pos, update }: ElementProps) {
  const { grid } = usePickCards(editor, node, () => pos);
  const play = node.attrs.play === 'class' ? 'class' : 'own';
  const task = usePickWay();
  return (
    <div className="pick-panel">
      <section className="el-sec" aria-label="How it’s played">
        <h4 className="el-sec-title">How it’s played</h4>
        <PSeg label="Cards" value={node.attrs.repeat ? 'repeat' : 'once'} options={[['once', 'Each card once'], ['repeat', 'Cards can repeat']] as const} set={(v) => update({ repeat: v === 'repeat' })} />
        {task ? <>
          {/* In a lesson, who plays is the task's own choice: the same one as under Teach live. */}
          <PSeg label="Who plays" value={task.way} options={task.allowed.map((w) => [w, INTERACTION_NAME[w]] as const)} set={task.set} />
          <PHint>{task.way === 'class' ? 'One pile for the class. Every draw shows on everyone’s screen.' : task.way === 'groups' ? 'Each group has its own pile.' : 'Every learner draws on their own screen.'}</PHint>
          {task.way === 'class' && <PSeg label="Who can draw" value={node.attrs.whoDraws === 'anyone' ? 'anyone' : 'teacher'} options={[['teacher', 'Only I draw'], ['anyone', 'Any learner']] as const} set={(v) => update({ whoDraws: v })} />}
        </> : <>
          <PSeg label="Who plays" value={play} options={[['own', 'Each learner alone'], ['class', 'Together']] as const} set={(v) => update({ play: v })} />
          <PHint>{play === 'class' ? 'One pile for the class. Every draw shows on everyone’s screen.' : 'Every learner draws on their own screen.'}</PHint>
          {play === 'class' && <PSeg label="Who can draw" value={node.attrs.whoDraws === 'anyone' ? 'anyone' : 'teacher'} options={[['teacher', 'Only I draw'], ['anyone', 'Any learner']] as const} set={(v) => update({ whoDraws: v })} />}
        </>}
      </section>
      <section className="el-sec" aria-label="Card back">
        <h4 className="el-sec-title">Card back</h4>
        <div className="el-field">
          <span className="el-label">Pattern</span>
          <span className="pick-look" role="radiogroup" aria-label="Pattern">
            {PICK_MOTIFS.map((m) => { const on = pickMotif(node.attrs.motif) === m.key, bg = motifBackground(m.key, '#975f40'); return (
              <button key={m.key} type="button" role="radio" aria-checked={on} title={m.label} aria-label={m.label} className={'motif-sw' + (on ? ' on' : '')} style={{ backgroundImage: bg.image, backgroundSize: bg.size === 'cover' ? 'cover' : '12px auto', backgroundRepeat: bg.repeat }} onClick={() => update({ motif: m.key })} />
            ); })}
          </span>
        </div>
        <div className="el-field">
          <span className="el-label">Colour</span>
          <span className="pick-look" role="radiogroup" aria-label="Colour">
            {PICK_COLOURS.map((c) => { const on = (node.attrs.look ?? 'graphite') === c.key; return (
              <button key={c.key} type="button" role="radio" aria-checked={on} title={c.label} aria-label={c.label} className={'colour-dot' + (on ? ' on' : '')} style={{ background: c.bg }} onClick={() => update({ look: c.key })}><i style={{ background: c.fg }} /></button>
            ); })}
          </span>
        </div>
      </section>
      <section className="el-sec" aria-label="Cards">
        <h4 className="el-sec-title">Cards <span className="hint">{node.childCount}</span></h4>
        {grid}
        <PHint>For a picture or a question on a card, choose Edit the cards.</PHint>
      </section>
    </div>
  );
}

// On the page: what learners see. “Edit the cards” (its small bar and settings) opens the cards under it, to
// type on them and put pictures and questions on them; they close again when the element is left.
function RandomPickView(props: NodeViewProps) {
  const { node, updateAttributes, deleteNode, editor, getPos, selected } = props;
  const mode = (node.attrs.mode ?? 'cards') as PickMode;
  const asked = useContext(InPlace);
  const [cards, setCards] = useState(asked);
  useEffect(() => { if (!asked) setCards(false); }, [asked]);
  useElementAct(getPos, { cards: () => setCards((c) => !c) });
  // A reader's page, and editors with no small bar, have nothing to ask with: there the cards are always open.
  const showCards = cards || !editor.isEditable || !editor.view.dom.classList.contains('has-el-bar');
  const addCard = () => {
    const pos = typeof getPos === 'function' ? getPos() : undefined;
    if (typeof pos !== 'number') return;
    const end = pos + node.nodeSize - 1;
    editor.chain().insertContentAt(end, newPickCard(node.childCount)).focus(end + 2).run();
  };
  return (
    <NodeViewWrapper className={'pick-node block-node mode-' + mode + (selected ? ' is-selected' : '') + (showCards ? ' pick-cards-open' : ' pick-cards-hidden')} data-el-cards={showCards ? 'on' : undefined} data-in-place={cards ? '' : undefined}>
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
      <div className={'pick-preview pick-preview-' + mode} contentEditable={false}>
        <PickPreview mode={mode} look={(node.attrs.look ?? 'graphite') as PickLook} motif={pickMotif(node.attrs.motif)} titles={node.content.content.map((c) => c.attrs.title as string)} />
      </div>
      <NodeViewContent className="pick-cards" />
      {showCards && editor.isEditable && <div className="pick-foot" contentEditable={false}>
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
  addNodeView: () => ReactNodeViewRenderer(withRest(RandomPickView, 'Random pick', { holdsContent: true, ownPanel: true, inPlaceAct: 'cards' })),
});

export const newPickCard = (_i = 0) => ({ type: 'pickCard', attrs: { title: '' }, content: [{ type: 'paragraph' }] });
export const newRandomPick = (mode: PickMode = 'cards') => ({
  type: 'randomPick',
  attrs: { id: newId(), mode, repeat: false, play: 'own', whoDraws: 'teacher' },
  content: [newPickCard(), newPickCard(), newPickCard()],
});
