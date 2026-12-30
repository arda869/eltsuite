// Cue cards: speaking prompts that look and behave like real cards on the table. On screen they lie a
// little crooked with a soft shadow; as a deck, learners take the top card and the next one comes up.
// On paper they print as calm boxes in place, or as cut-out cards on their own sheet.
import { RowRemove } from './rowKeys';
import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useOwnForm } from './elementTabCore';
import { newId } from '../lib/tasks';
import { blankCue, cueAttrs, type CueAttrs, type CueCard } from '../lib/cueCards';
import './cue-cards.css';
import { registerElement } from './elementKinds';
import { ElementPanel, PSeg } from './ElementPanel';
import { RichAttrField } from './RichAttrField';
import { AttrWords } from '../communicative/richText';
import { cueField } from '../lib/cueCards';
import './element-bar.css';
import './element-tab.css';

export * from '../lib/cueCards';

// ---- What learners see --------------------------------------------------------------------------

function Face({ c, n, attrs }: { c: CueCard; n: number; attrs: Record<string, unknown> }) {
  const lines = c.text.split('\n').filter((l) => l.trim());
  // A field's words with their marks, when the teacher formatted them.
  const w = (f: 'kicker' | 'title' | 'close' | 'note') => <AttrWords attrs={attrs} field={cueField(c.id, f)} text={c[f]} />;
  return (
    <>
      {(c.kicker || c.title) && (
        <header className="cue-top">
          {c.kicker && <span className="cue-kicker">{w('kicker')}</span>}
          {c.title && <strong className="cue-title">{w('title')}</strong>}
        </header>
      )}
      {lines.map((l, i) => <p key={i} className={i === 0 ? 'cue-lead' : ''}>{l}</p>)}
      {c.points.some((p) => p.trim()) && <ul className="cue-points">{c.points.filter((p) => p.trim()).map((p, i) => <li key={i}>{p}</li>)}</ul>}
      {c.close && <p className="cue-close">{w('close')}</p>}
      {c.note && <p className="cue-note">{w('note')}</p>}
      <span className="cue-n" aria-hidden="true">{n}</span>
    </>
  );
}

const TILT = [-1.6, 1.1, -0.6, 1.7, -1.2, 0.7];

/** The cards as learners see them, in a lesson, a document or the editor's preview. */
export function CueCardsView({ attrs }: { attrs: Record<string, unknown> }) {
  const a = cueAttrs(attrs);
  const [top, setTop] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [order, setOrder] = useState<number[] | null>(null);
  const ids = order ?? a.cards.map((_, i) => i);
  if (a.layout === 'deck' && a.cards.length > 1) {
    const at = top % ids.length;
    const next = () => {
      if (leaving) return;
      setLeaving(true);
      window.setTimeout(() => { setTop((t) => t + 1); setLeaving(false); }, 380);
    };
    const shuffle = () => { setOrder([...ids].sort(() => Math.random() - 0.5)); setTop(0); };
    const card = a.cards[ids[at]];
    return (
      <div className="cue-deck">
        <div className="cue-pile" aria-live="polite">
          {[2, 1].map((k) => ids.length > k && <div key={k} className={'cue-card cue-under u' + k} aria-hidden="true" />)}
          <article key={card.id + top} className={'cue-card cue-face' + (leaving ? ' leaving' : '')} aria-label={`Card ${at + 1} of ${ids.length}`}>
            <Face c={card} n={at + 1} attrs={attrs} />
          </article>
        </div>
        <div className="cue-deck-bar">
          <span className="hint">Card {at + 1} of {ids.length}</span>
          <button type="button" className="btn small ghost" onClick={shuffle}>Shuffle</button>
          <button type="button" className="btn small" onClick={next}>Next card</button>
        </div>
      </div>
    );
  }
  return (
    <div className={'cue-spread' + (a.cards.length === 1 ? ' one' : '')}>
      {a.cards.map((c, i) => (
        <article key={c.id} className="cue-card cue-face" style={{ ['--tilt' as string]: `${TILT[i % TILT.length]}deg` }}>
          <Face c={c} n={i + 1} attrs={attrs} />
        </article>
      ))}
    </div>
  );
}

// ---- Editing -------------------------------------------------------------------------------------

// The cards keep the look learners see, chosen or not. Their form (each card's lines) is in the element's settings.
function CueCardsEditor({ node, updateAttributes, selected, editor, getPos }: NodeViewProps) {
  const a = cueAttrs(node.attrs);
  const form = useOwnForm(editor, getPos);
  const set = (p: Partial<CueAttrs>) => updateAttributes(p);
  const patch = (i: number, p: Partial<CueCard>) => set({ cards: a.cards.map((c, k) => (k === i ? { ...c, ...p } : c)) });
  const stop = (e: React.KeyboardEvent) => e.stopPropagation();
  // A short field of a card in the card editor: its words in the card, its marks in richWords.
  const field = (i: number, c: CueCard, f: 'kicker' | 'title' | 'close' | 'note', label: string, placeholder: string) => (
    <RichAttrField attrs={node.attrs} field={cueField(c.id, f)} text={c[f]} update={updateAttributes} className="el-field-box" label={label} name={`card ${i + 1} ${label.toLowerCase()}`} placeholder={placeholder}
      set={(words, richWords) => updateAttributes({ cards: a.cards.map((x, k) => (k === i ? { ...x, [f]: words } : x)), richWords })} />
  );
  const move = (i: number, d: number) => { const cards = [...a.cards]; const [c] = cards.splice(i, 1); cards.splice(i + d, 0, c); set({ cards }); };
  return (
    <NodeViewWrapper className={'block-node cue-node' + (selected ? ' is-selected' : '')} contentEditable={false}>
      <CueCardsView attrs={node.attrs} />
      {form && createPortal(
        <div className="cue-edit-list" data-rows role="group" aria-label="The cards">
          {a.cards.map((c, i) => (
            <fieldset key={c.id} className="cue-edit" data-row>
              <legend>Card {i + 1}</legend>
              <div className="cue-edit-row">
                <div className="cue-edit-f">Label{field(i, c, 'kicker', 'Label', 'Card A')}</div>
                <div className="cue-edit-f grow">Topic{field(i, c, 'title', 'Topic', 'A place you love')}</div>
              </div>
              <label>Prompt<textarea rows={2} value={c.text} placeholder={'Describe a place you love to visit.\nYou should say:'} onChange={(e) => patch(i, { text: e.target.value })} onKeyDown={stop} /></label>
              <label>Points, one on each line<textarea rows={3} value={c.points.join('\n')} placeholder={'where it is\nhow often you go there'} onChange={(e) => patch(i, { points: e.target.value.split('\n') })} onKeyDown={stop} /></label>
              <div className="cue-edit-f">Last line{field(i, c, 'close', 'Last line', 'and explain why you love it.')}</div>
              <div className="cue-edit-f">Small note{field(i, c, 'note', 'Small note', 'You have one minute to think.')}</div>
              <div className="cue-edit-tools">
                <button type="button" className="btn link small" tabIndex={-1} disabled={i === 0} onClick={() => move(i, -1)}>Move up</button>
                <button type="button" className="btn link small" tabIndex={-1} disabled={i === a.cards.length - 1} onClick={() => move(i, 1)}>Move down</button>
                <button type="button" className="btn link small" tabIndex={-1} onClick={() => set({ cards: [...a.cards.slice(0, i + 1), { ...c, id: newId() }, ...a.cards.slice(i + 1)] })}>Duplicate</button>
                <RowRemove name="card" className="btn link small danger" disabled={a.cards.length <= 1} onRemove={() => set({ cards: a.cards.filter((_, k) => k !== i) })}>Remove card</RowRemove>
              </div>
            </fieldset>
          ))}
          <button type="button" className="btn small" style={{ alignSelf: 'flex-start' }} onClick={() => set({ cards: [...a.cards, blankCue({ kicker: `Card ${String.fromCharCode(65 + a.cards.length)}` })] })}>Add a card</button>
        </div>,
        form,
      )}
    </NodeViewWrapper>
  );
}

export const CueCardsNode = Node.create({
  name: 'cueCards',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes: () => ({ id: { default: '' }, layout: { default: 'cards' }, print: { default: 'inline' }, cards: { default: [] } }),
  parseHTML: () => [{ tag: 'div[data-cue-cards]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-cue-cards': '' })],
  addNodeView: () => ReactNodeViewRenderer(CueCardsEditor),
});

registerElement('cueCards', {
  name: 'Cue cards',
  choices: ({ node, update }) => [
    { type: 'seg', label: 'On screen', value: cueAttrs(node.attrs).layout, options: [{ value: 'cards', label: 'All the cards' }, { value: 'deck', label: 'One card at a time' }], set: (v) => update({ layout: v }) },
  ],
  Panel: ({ node, update }) => (
    <ElementPanel paper={<PSeg label="On paper" value={cueAttrs(node.attrs).print} options={[['inline', 'Print in place'], ['cutout', 'Print as cut-out cards']] as const} set={(v) => update({ print: v })} />} />
  ),
});
