import { useState, type ReactNode } from 'react';
import type { JSONContent } from '@tiptap/core';
import { ask } from '../lib/ask';
import { ElementPanel, PCheck, PField, PSeg } from './ElementPanel';
import type { ElementProps } from './elementKinds';
import { PictureDialog } from './Picture';
import { addPiece, piecesIn, removePiece, setCurrency, setPiece, type PieceAt } from './ReadingPart';
import { headType, isBlank, moreOf, plainWords, ratingOf, READING, TYPE_NAMES, type BoxMore, type HeadType, type ReadingStyle } from './readingLooks';

// Settings for the reading looks: only what the chosen look needs, always in the same order. The text
// itself is typed on the page.

/** Whether learners see something beside a look’s name: on unless it was turned off. */
const isOn = (v: boolean | undefined) => v !== false;

export function ReadingPanel({ editor, node, pos, space, update, colour }: ElementProps & { colour: ReactNode }) {
  const style = node.attrs.style as ReadingStyle;
  const look = READING[style];
  const m = moreOf(node.attrs);
  const set = (patch: BoxMore) => update({ more: { ...m, ...patch } });
  const photo = String(node.attrs.src ?? '');
  const numbering = String(node.attrs.numbering ?? 'none');
  const [picking, setPicking] = useState<PieceAt | 'box' | null>(null);
  const parts = look.part ? piecesIn(node) : [];
  const results = piecesIn(node, 'result');
  const words = (p: PieceAt) => plainWords((p.node.firstChild?.toJSON() ?? {}) as JSONContent).trim();
  const drop = async (p: PieceAt, what: string) => {
    if (!isBlank(p.node.toJSON() as JSONContent) && !(await ask(`Remove ${words(p) ? `“${words(p)}”` : `this ${what}`}? Its text${p.node.attrs.src ? ' and photo go' : ' goes'} too.`, { ok: 'Remove' }))) return;
    removePiece(editor, pos, p.pos);
  };
  const typed = <PSeg<HeadType> label={look.typeName} value={headType(style, m)} options={look.types.map((t) => [t, TYPE_NAMES[t]] as const)} set={(type) => set({ type })} />;
  const max = m.scale === 'ten' ? 10 : 5;

  return (
    <>
      <ElementPanel
        look={
          <>
            {colour}
            {typed}
            {style === 'feature' && <PSeg label="Columns" value={numbering === 'lines' ? '1' : String(m.cols ?? 2)} options={[['1', '1'], ['2', '2']] as const} set={(v) => update({ more: { ...m, cols: Number(v) as 1 | 2 }, ...(v !== '1' && numbering === 'lines' ? { numbering: 'none' } : {}) })} />}
            {style === 'cutting' && (
              <>
                <PSeg label="Columns" value={numbering === 'lines' ? '1' : String(m.cols ?? 2)} options={[['1', '1'], ['2', '2'], ['3', '3']] as const} set={(v) => update({ more: { ...m, cols: Number(v) as 1 | 2 | 3 }, ...(v !== '1' && numbering === 'lines' ? { numbering: 'none' } : {}) })} />
                <PSeg label="Edges" value={m.edges ?? 'torn'} options={[['torn', 'Torn'], ['scissors', 'Scissors'], ['straight', 'Straight']] as const} set={(edges) => set({ edges })} />
              </>
            )}
            {style === 'interview' && (
              <>
                <PSeg label="Speakers" value={m.speakers ?? 'qa'} options={[['qa', 'Q and A'], ['names', 'Names']] as const} set={(speakers) => set({ speakers })} />
                {m.speakers === 'names' && <PField label="Who asks" value={m.asks ?? ''} placeholder="Sam" set={(asks) => set({ asks })} />}
                {m.speakers === 'names' && <PField label="Who answers" value={m.answersName ?? ''} placeholder="Marta" set={(answersName) => set({ answersName })} />}
              </>
            )}
            {style === 'profiles' && <PSeg label="Photos" value={m.shape ?? 'round'} options={[['round', 'Round'], ['square', 'Square'], ['snapshot', 'Snapshot']] as const} set={(shape) => set({ shape })} />}
            {style === 'quiz' && <PSeg label="Answers" value={m.answers ?? 'letters'} options={[['letters', 'Letters'], ['bubbles', 'Bubbles']] as const} set={(answers) => set({ answers })} />}
            {style === 'review' && (
              <>
                <PSeg label="Rating" value={m.scale ?? 'stars'} options={[['stars', 'Stars'], ['ten', 'Out of 10']] as const} set={(scale) => set({ scale, rating: scale === (m.scale ?? 'stars') ? m.rating : scale === 'ten' ? ratingOf(m) * 2 : Math.round(ratingOf(m) / 2) })} />
                <div className="el-field">
                  <span className="el-label">{m.scale === 'ten' ? 'Mark' : 'Number of stars'}</span>
                  <Stepper less="Lower" more="Higher" value={ratingOf(m) ? `${ratingOf(m)} out of ${max}` : 'None'} down={ratingOf(m) > 0 ? () => set({ rating: ratingOf(m) - 1 }) : undefined} up={ratingOf(m) < max ? () => set({ rating: ratingOf(m) + 1 }) : undefined} />
                </div>
              </>
            )}
            {style === 'guide' && (
              <>
                <PSeg label="Numbers" value={m.numbers ?? 'circles'} options={[['circles', 'Circles'], ['big', 'Big']] as const} set={(numbers) => set({ numbers })} />
                <PSeg label="Photo side" value={m.photo ?? 'right'} options={[['left', 'Left'], ['right', 'Right']] as const} set={(photo) => set({ photo })} />
              </>
            )}
            {style === 'ads' && <PSeg label="Board" value={m.board ?? 'cork'} options={[['cork', 'Cork'], ['plain', 'Plain']] as const} set={(board) => set({ board })} />}
            {style === 'menu' && <PSeg label="Prices" value={(m.currency ?? '£') || 'none'} options={[['£', '£'], ['€', '€'], ['$', '$'], ['none', 'No sign']] as const} set={(v) => setCurrency(editor, pos, v === 'none' ? '' : v)} />}
            {look.numbering && <PSeg label="Numbering" value={numbering} options={style === 'interview' ? ([['none', 'None'], ['paras', 'Letters']] as const) : ([['none', 'None'], ['paras', 'Paragraph letters'], ['lines', 'Line numbers']] as const)} set={(v) => update({ numbering: v, ...(v === 'lines' && (style === 'feature' || style === 'cutting') ? { more: { ...m, cols: 1 } } : {}) })} />}
            {(style === 'cutting' || style === 'postcard') && <PCheck on={isOn(m.tilt)} set={(tilt) => set({ tilt })}>At an angle</PCheck>}
            {style === 'profiles' && <PCheck on={isOn(m.abouts)} set={(abouts) => set({ abouts })}>Line under each name</PCheck>}
            {style === 'quiz' && <PCheck on={isOn(m.results)} set={(on) => set({ results: on })}>Results</PCheck>}
            {style === 'review' && <PCheck on={isOn(m.verdictOn)} set={(verdictOn) => set({ verdictOn })}>Verdict</PCheck>}
            {style === 'guide' && <PCheck on={isOn(m.tips)} set={(tips) => set({ tips })}>Tips</PCheck>}
            {style === 'postcard' && <PCheck on={isOn(m.stamp)} set={(stamp) => set({ stamp })}>Stamp and postmark</PCheck>}
            {style === 'ads' && <PCheck on={!!m.strips} set={(strips) => set({ strips })} tip="They repeat the last line of the ad">Tear-off strips</PCheck>}
            {style === 'menu' && <PCheck on={isOn(m.descs)} set={(descs) => set({ descs })}>Descriptions</PCheck>}
            {look.photo && (
              <div className="el-field">
                <span className="el-label">{look.photo}</span>
                <span className="bx-set-row">
                  <button type="button" className="btn small-btn" onClick={() => setPicking('box')}>{photo ? 'Change' : 'Add'}</button>
                  {photo && <button type="button" className="btn small-btn" onClick={() => update({ src: '', more: { ...m, alt: '', credit: '' } })}>Remove</button>}
                </span>
              </div>
            )}
            {look.photo && photo && <PField label="Photo description" value={m.alt ?? ''} placeholder="For learners who can’t see it" set={(alt) => set({ alt })} />}
            {look.photo && photo && <PField label="Photo credit" value={m.credit ?? ''} placeholder="Photo by…" set={(credit) => set({ credit })} />}
            {look.part && (
              <div className="el-field">
                <span className="el-label">{look.part.many}</span>
                <ul className="bx-set-list" aria-label={look.part.many}>
                  {parts.map((p, i) => (
                    <li key={i}>
                      <span className="bx-set-name">{words(p) || `${look.part!.one.charAt(0).toUpperCase()}${look.part!.one.slice(1)} ${i + 1}`}</span>
                      {style === 'profiles' && <button type="button" className="btn small-btn" onClick={() => setPicking(p)}>{p.node.attrs.src ? 'Change photo' : 'Add photo'}</button>}
                      {style === 'profiles' && p.node.attrs.src && <button type="button" className="btn small-btn" onClick={() => setPiece(editor, pos + p.pos, { src: '', alt: '' })}>Remove photo</button>}
                      <button type="button" className="btn small-btn" disabled={parts.length < 2} aria-label={`Remove ${words(p) || `${look.part!.one} ${i + 1}`}`} onClick={() => void drop(p, look.part!.one)}>Remove</button>
                    </li>
                  ))}
                </ul>
                <button type="button" className="btn small-btn" disabled={parts.length >= look.part.max} onClick={() => addPiece(editor, pos)}>{look.part.add}</button>
              </div>
            )}
            {style === 'quiz' && isOn(m.results) && (
              <div className="el-field">
                <span className="el-label">Number of results</span>
                <Stepper less="One fewer result" more="One more result" value={String(results.length)} down={results.length > 1 ? () => void drop(results[results.length - 1], 'result') : undefined} up={results.length < 6 ? () => addPiece(editor, pos, 'result') : undefined} />
              </div>
            )}
          </>
        }
      />
      {picking && (
        <PictureDialog
          classId={space}
          onClose={() => setPicking(null)}
          pick={{
            title: picking === 'box' ? `${photo ? 'Change' : 'Add'} the ${look.photo!.toLowerCase()}` : 'Choose a photo',
            options: null,
            open: true,
            onPick: (src, about) => {
              if (picking === 'box') update({ src, more: { ...m, alt: about.alt ?? '', credit: about.credit ?? '' } });
              else setPiece(editor, pos + picking.pos, { src, alt: about.alt ?? '' });
              setPicking(null);
            },
          }}
        />
      )}
    </>
  );
}

function Stepper({ value, up, down, less, more }: { value: string; up?: () => void; down?: () => void; less: string; more: string }) {
  return (
    <span className="bx-set-row bx-step">
      <button type="button" className="btn small-btn" aria-label={less} disabled={!down} onClick={down}>−</button>
      <span aria-live="polite">{value}</span>
      <button type="button" className="btn small-btn" aria-label={more} disabled={!up} onClick={up}>+</button>
    </span>
  );
}
