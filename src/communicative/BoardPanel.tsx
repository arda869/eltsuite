import { useState } from 'react';
import type { Editor } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';
import { Chevron } from '../components/Chevron';
import { NSelect } from '../components/Select';
import { PCheck, PField, PHint, PSeg } from '../editor/ElementPanel';
import type { ElementProps } from '../editor/elementKinds';
import { newId } from '../lib/tasks';
import { ACTIVITY_COLOURS, BOARD_RULE, BOARD_SQUARES, boardMoverOf, boardSquares, boardStyleOf, configFromNode, type ActivitySettings, type BoardStyle } from './model';

// A board game's edit window (the one edit window, src/editor/ElementBar.tsx). The squares are typed on
// the board itself (BoardTyping in ActivityEditor.tsx); this holds the rest: who plays, the board's size,
// shape and colour, and its rules, folded. Pairs, dealing and the turn order are set in Teach live.

export const BOARD_SHAPES: readonly (readonly [BoardStyle, string])[] = [['snake', 'Winding path'], ['spiral', 'Spiral'], ['ladders', 'Snakes and ladders'], ['track', 'Race track'], ['ring', 'Circular ring'], ['circles', 'Ring of bubbles'], ['border', 'Squares round the edge']];
const FREE: BoardStyle[] = ['track', 'circles', 'ring', 'border'];

/** Gives the board at `pos` this many squares, as one step: squares are kept from the start, Finish stays last.
 * Returns what went wrong, or ''. */
export function resizeBoardAt(editor: Editor, pos: number, node: PMNode, count: number): string {
  const c = configFromNode(node.toJSON());
  const range = boardSquares(c.settings.boardStyle);
  if (!Number.isInteger(count) || count < range.min || count > range.max) return `This board style takes ${range.min} to ${range.max} squares.`;
  const original = node.toJSON().content ?? [];
  const cards = Array.from({ length: count }, (_, n) => {
    const card = structuredClone((n === count - 1 ? original.at(-1) : original[n] && n < original.length - 1 ? original[n] : null) ?? { type: 'pickCard', attrs: { title: '', activityItemId: newId() }, content: [{ type: 'paragraph' }] });
    if (card.attrs?.special === 'finish' && n !== count - 1) { card.attrs.special = null; if (card.attrs.title === 'Finish') card.attrs.title = ''; }
    if (n === count - 1) card.attrs = { ...card.attrs, special: 'finish', title: card.attrs?.title || 'Finish' };
    // A new square gets an id of its own, even when it copies the one before.
    if (n >= original.length - 1 && n !== count - 1) card.attrs = { ...card.attrs, activityItemId: newId() };
    return card;
  });
  editor.chain().insertContentAt({ from: pos + 1, to: pos + node.nodeSize - 1 }, cards).run();
  return '';
}

export function BoardPanel({ editor, node, pos, update }: ElementProps) {
  const c = configFromNode(node.toJSON());
  const s = c.settings;
  const set = (patch: Partial<ActivitySettings>) => update({ settings: { ...s, ...patch } });
  const style = boardStyleOf(s.boardStyle), range = BOARD_SQUARES[style], count = c.items.length;
  const [error, setError] = useState('');
  const [rules, setRules] = useState(false);
  const resize = (n: number) => setError(resizeBoardAt(editor, pos, node, n));
  const mover = boardMoverOf(s.mover);
  return (
    <>
      <section className="el-sec" aria-label="Who plays">
        <div className="el-sec-body">
          <PSeg label="Who plays" value={s.mode} options={[['class', 'Whole class'], ['groups', 'Pairs or groups'], ['individual', 'On their own']] as const} set={(mode) => set({ mode })} />
        </div>
      </section>
      <section className="el-sec" aria-label="Board">
        <div className="el-sec-body">
          <div className="el-row ca-board-size">
            <div className="el-field">
              <span className="el-label" id={`sq-${c.id}`}>Squares</span>
              <span className="ca-stepper" role="group" aria-labelledby={`sq-${c.id}`}>
                <button type="button" className="ne-btn" aria-label="One square fewer" disabled={count <= range.min} onClick={() => resize(count - 1)}>−</button>
                <input key={count} type="number" aria-label="Number of squares" min={range.min} max={range.max} defaultValue={count} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); (e.target as HTMLInputElement).blur(); } }} onBlur={(e) => { const n = Number(e.target.value); if (n !== count) resize(n); }} />
                <button type="button" className="ne-btn" aria-label="One square more" disabled={count >= range.max} onClick={() => resize(count + 1)}>+</button>
              </span>
            </div>
            <label className="el-field">
              <span className="el-label">Shape</span>
              <NSelect value={style} onChange={(e) => { const next = e.target.value as BoardStyle; set({ boardStyle: next }); }}>
                {BOARD_SHAPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </NSelect>
            </label>
          </div>
          {error ? <p className="error small" role="alert">{error}</p> : <PHint>{range.min} to {range.max} squares for this shape, with Start and Finish.</PHint>}
          {FREE.includes(style) && <PField label="In the middle of the board" value={s.boardCentre ?? ''} placeholder="For example: Tell us about…" set={(v) => set({ boardCentre: v.trim() ? v.slice(0, 60) : undefined })} />}
          <div className="el-field">
            <span className="el-label">Colour</span>
            <span className="ca-swatches" role="radiogroup" aria-label="Colours">
              {ACTIVITY_COLOURS.map((o) => <button key={o.v} type="button" role="radio" aria-checked={(s.colours ?? 'class') === o.v} aria-label={o.label} title={o.label} className={`ca-swatch ca-pal-${o.v} ${(s.colours ?? 'class') === o.v ? 'on' : ''}`} onClick={() => set({ colours: o.v })} />)}
            </span>
          </div>
          <PHint>Click any square on the board to type on it.</PHint>
        </div>
      </section>
      <section className="el-sec el-sec-more">
        <button type="button" className="el-more-toggle" aria-expanded={rules} onClick={() => setRules((v) => !v)}>
          Rules: {mover === 'die' ? 'roll' : 'flip'}, move and talk <Chevron open={rules} />
        </button>
        {rules && (
          <div className="el-sec-body">
            <PSeg label="How learners move" value={mover} options={[['die', 'Roll a die'], ['coin', 'Flip a coin']] as const} set={(m) => set({ mover: m })} />
            <PHint>{BOARD_RULE[mover]} Learners see this beside the board.</PHint>
            <PSeg label="Turn order" value={s.turnOrder ?? 'fixed'} options={[['fixed', 'Set order'], ['random', 'Random']] as const} set={(turnOrder) => set({ turnOrder })} />
            <PCheck on={!!s.teamScoring} set={(teamScoring) => set({ teamScoring })}>Score the current groups as teams</PCheck>
            {mover === 'die' && <PCheck on={!!s.printDie} set={(printDie) => set({ printDie })}>Include a die net in print</PCheck>}
          </div>
        )}
      </section>
    </>
  );
}
