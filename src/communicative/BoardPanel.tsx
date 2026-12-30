import { tr } from '../lib/terms';
import { useState } from 'react';
import type { Editor } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';
import { Chevron } from '../components/Chevron';
import { PCheck, PField, PHint, PSeg } from '../editor/ElementPanel';
import { useElementChoice, type ElementProps } from '../editor/elementKinds';
import { newId } from '../lib/tasks';
import { setSquareSlot } from './boardSquarePart';
import { savedSettings, wayOfSettings } from './way';
import { useTaskInteraction } from './wayContext';
import { TEAMS_LABEL } from './wayWords';
import { ACTIVITY_COLOURS, BOARD_RULE, BOARD_SQUARES, boardMoverOf, boardSquares, boardStyleOf, configFromNode, type ActivitySettings, type BoardStyle } from './model';

/** The board's settings with a change, as they are saved. */
export const boardSettingsWith = (node: PMNode, patch: Partial<ActivitySettings>) => savedSettings({ ...configFromNode(node.toJSON()).settings, ...patch }, { ...node.attrs.settings, ...patch });
/** The squares a board of this shape takes, and how many it has. */
export const boardCount = (node: PMNode) => { const c = configFromNode(node.toJSON()); return { count: c.items.length, ...BOARD_SQUARES[boardStyleOf(c.settings.boardStyle)] }; };

// A board game's edit window (the one edit window, src/editor/ElementBar.tsx). The squares are typed on
// the board itself (BoardTyping in ActivityEditor.tsx); this holds the rest: the board's size, shape and
// colour, and its rules, folded. Who plays is the task's Interaction (Teach live); the turn order is changed
// there while the game runs.

export const BOARD_SHAPES: readonly (readonly [BoardStyle, string])[] = [['snake', 'Winding path'], ['ring', 'Circular ring'], ['ladders', 'Snakes and ladders']];

/** Gives the board at `pos` this many squares, as one step: squares are kept from the start, Finish stays last.
 * Returns what went wrong, or ''. */
export function resizeBoardAt(editor: Editor, pos: number, node: PMNode, count: number): string {
  const c = configFromNode(node.toJSON());
  const range = boardSquares(c.settings.boardStyle);
  if (!Number.isInteger(count) || count < range.min || (count > range.max && count > c.items.length)) return `This board style takes ${range.min} to ${range.max} squares.`;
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
  const c = configFromNode(node.toJSON(), useTaskInteraction());
  const s = c.settings, way = wayOfSettings(c.kind, s);
  const set = (patch: Partial<ActivitySettings>) => update({ settings: savedSettings({ ...s, ...patch }, { ...node.attrs.settings, ...patch }) });
  const style = boardStyleOf(s.boardStyle), range = BOARD_SQUARES[style], count = c.items.length;
  const [error, setError] = useState('');
  const [rules, setRules] = useState(false);
  const resize = (n: number) => setError(resizeBoardAt(editor, pos, node, n));
  const mover = boardMoverOf(s.mover);
  // “Add a square” and “Shape” are the element's choices (elementsMore.tsx): the small bar shows the same two.
  const choice = useElementChoice();
  return (
    <>
      {/* The chosen square's own settings come here from the board (boardSquarePart.tsx). */}
      <div className="ca-sq-slot" ref={setSquareSlot} />
      <section className="el-sec" aria-label="The whole board">
        <h4 className="el-sec-title">The whole board</h4>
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
            <div className="el-field">
              <span className="el-label" aria-hidden="true">Shape</span>
              {choice('Shape')}
            </div>
          </div>
          {choice('Add a square')}
          {error ? <p className="error small" role="alert">{error}</p> : <PHint>{range.min} to {range.max} squares for this shape, with Start and Finish.</PHint>}
          {style === 'ring' && <PField label="In the middle of the board" value={s.boardCentre ?? ''} placeholder="For example: Tell us about…" set={(v) => set({ boardCentre: v.trim() ? v.slice(0, 60) : undefined })} />}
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
            {way === 'class' && <PCheck on={!!s.teamScoring} set={(teamScoring) => set({ teamScoring })}>{TEAMS_LABEL}</PCheck>}
          </div>
        )}
      </section>
      <div className="ca-panel-foot">
        {choice(tr('As a learner'))}
        {choice('See it on paper')}
      </div>
    </>
  );
}
