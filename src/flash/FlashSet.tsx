import { NSelect } from '../components/Select';
import { Fragment, lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import type { JSONContent } from '@tiptap/react';
import { TaskRenderer } from '../components/TaskRenderer';
import { TaskEditor } from '../editor/TaskEditor';
import { IpaField } from '../editor/Ipa';
import { tell } from '../lib/ask';
import { fileToData } from '../lib/phonAudio';
import type { SharedDoc } from '../lib/sharedDocs';
import { doc, updateDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { StudyHub } from './Modes';
import { ImportCards, printCards } from './ImportPrint';
import { AlsoRight, AnswerNotice } from './AnswerCheck';
import { ModeTiles, SetHead, ShareDialog, StartSet, useSharedIn, WordList } from './SetPage';
import { useProgress, useVoice } from './study';
import { InstrEditor } from '../editor/InstrEditor';
import { CueLine, Words } from './CardText';
import { cutDoc, findWords, gapOf, lineOf, listening, revealed, rolesOf, sidesOf, wordy, type Cue, type Sides } from './sides';
import { isDoc } from './text';
import type { Mode } from './Modes';
import { UiIcon } from '../components/UiIcon';
import { sizeOfCards, addCard, addRows, configOf, FIELD_TYPES, imageToData, patchCards, plainOf, removeCard, reorder, saveConfig, setCell, setGap, STYLES, tagsOf, useCards, type Card, type CardValue, type Field, type FieldType, type FlashConfig, type FlashLook } from '../lib/flash';
import { newId } from '../lib/tasks';
import '../lib/extras.css';
import { Chevron } from '../components/Chevron';
import { useAiPilot } from '../ai/pilot';

// Ask AI and Fill with AI, loaded when one is opened.
const AskAi = lazy(() => import('./AiCards').then((m) => ({ default: m.AskAi })));
const FillAi = lazy(() => import('./AiCards').then((m) => ({ default: m.FillAi })));

// A flashcard set: cards to flip, a table to type into like a spreadsheet, and ways to study
// (Flashcards, Learn, Test, Match, Spell and Review, in Modes.tsx).

type View = 'words' | 'cards' | 'table' | 'study';

function Value({ field, v, big }: { field: Field; v: CardValue; big?: boolean }) {
  if (v === null || v === undefined || v === '') return null;
  if (field.type === 'image') return typeof v === 'string' ? <img className="fc-img" src={v} alt="" draggable={false} /> : null;
  if (field.type === 'audio')
    return typeof v === 'string' ? (
      <button type="button" className="fc-audio" onClick={(e) => (e.stopPropagation(), void new Audio(v).play().catch(() => {}))} aria-label="Listen">
        <svg width={big ? 20 : 15} height={big ? 20 : 15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 9v6h4l5 4V5L8 9H4z" />
          <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />
        </svg>
      </button>
    ) : null;
  if (field.type === 'tag') return <span className="fc-tags">{tagsOf(v).map((t) => <span key={t} className="fc-tag">{t}</span>)}</span>;
  if (field.type === 'ipa') return <span className="fc-ipa">/{String(v).replace(/^\/|\/$/g, '')}/</span>;
  if (field.type === 'rich' && typeof v === 'object') return <span className="fc-rich"><TaskRenderer content={v as JSONContent} responses={{}} disabled /></span>;
  // Words with language marks (word stress, weak forms, linking…), as the lesson shows them.
  if (field.type === 'text' && isDoc(v)) return <span className={'fc-text fc-marked f-' + field.id}><TaskRenderer content={v} responses={{}} disabled /></span>;
  return <span className={'fc-text f-' + field.id}>{plainOf(v)}</span>;
}

// cue is the example as this side shows it: with the gap on the side that asks for the expression, with
// the expression in bold on the side that shows it. A gap the teacher chose shows even when the
// example is kept on the other side.
function Face({ cfg, card, side, big, cue, exId }: { cfg: FlashConfig; card: Card; side: 'front' | 'back'; big?: boolean; cue?: Cue; exId?: string }) {
  const ids = side === 'front' ? cfg.front : cfg.back;
  const fields = ids.map((id) => cfg.fields.find((f) => f.id === id)).filter(Boolean) as Field[];
  const pic = fields.find((f) => f.type === 'image' && card.f[f.id]);
  const rest = fields.filter((f) => f !== pic);
  const first = rest.find((f) => f.type === 'text' && card.f[f.id]);
  return (
    <span className={'fc-face ' + side + (pic ? ' has-pic' : '')}>
      {pic && <span className="fc-pic">{<Value field={pic} v={card.f[pic.id]} big={big} />}</span>}
      <span className="fc-body">
        {rest.map((f) => (
          <span key={f.id} className={'fc-field t-' + f.type + (f === first ? ' lead' : '') + (f.id === exId && cue ? ' fc-ex' : '')}>
            {f.id === exId && cue ? <CueLine cue={cue} /> : <Value field={f} v={card.f[f.id]} big={big} />}
          </span>
        ))}
        {cue && exId && !ids.includes(exId) && <span className="fc-field t-text fc-ex"><CueLine cue={cue} /></span>}
      </span>
    </span>
  );
}

// sides and exId are given when the card is shown the other way round (Flashcards with “Answer with
// the front”): the faces swap, the example and its gap stay with the card's own roles.
export function FlashCard({ cfg, card, flipped, onFlip, big, sides, exId }: { cfg: FlashConfig; card: Card; flipped: boolean; onFlip?: () => void; big?: boolean; sides?: Sides; exId?: string }) {
  const l = cfg.look;
  const s = sides ?? sidesOf(cfg, card);
  const ex = exId ?? rolesOf(cfg).example;
  return (
    <span className={`fc s-${l.style} font-${l.font} size-${l.size} pic-${l.pic} al-${l.align}` + (flipped ? ' flipped' : '') + (big ? ' big' : '')} onClick={onFlip} role="button" tabIndex={0} aria-label={flipped ? 'Back of the card. Show the front' : 'Front of the card. Turn it over'} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onFlip?.())}>
      <span className="fc-in">
        <Face cfg={cfg} card={card} side="front" big={big} cue={s.frontCue} exId={ex} />
        {/* The back is seen after the front: a gap there would hide words the learner has just read. */}
        <Face cfg={cfg} card={card} side="back" big={big} cue={revealed(s.backCue)} exId={ex} />
      </span>
    </span>
  );
}

// ------------------------------------------------------------------ editing one value

function MediaInput({ field, v, onSave }: { field: Field; v: CardValue; onSave: (v: CardValue) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [rec, setRec] = useState<MediaRecorder | null>(null);
  const pick = async (f: File) => {
    try {
      onSave(field.type === 'image' ? await imageToData(f) : await fileToData(f));
    } catch {
      void tell(field.type === 'image' ? 'We couldn’t use that picture. Try another one.' : 'That recording is too big. Keep it under 650 KB.');
    }
  };
  const record = async () => {
    if (rec) return rec.stop();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      const parts: Blob[] = [];
      mr.ondataavailable = (e) => parts.push(e.data);
      mr.onstop = () => (stream.getTracks().forEach((t) => t.stop()), setRec(null), void pick(new File(parts, 'rec.webm', { type: mr.mimeType })));
      mr.start();
      setRec(mr);
      window.setTimeout(() => mr.state === 'recording' && mr.stop(), 10000);
    } catch {
      void tell('We couldn’t open your microphone. Check that this site is allowed to use it.');
    }
  };
  return (
    <span className="fs-media">
      {v ? <Value field={field} v={v} /> : <span className="hint">None</span>}
      {field.type === 'audio' && (
        <button type="button" className={'btn small-btn' + (rec ? ' snd-rec' : '')} onClick={() => void record()}>
          {rec ? 'Stop' : 'Record'}
        </button>
      )}
      <button type="button" className="btn small-btn" onClick={() => ref.current?.click()}>
        Upload
      </button>
      {field.type === 'image' && (
        <button type="button" className="btn small-btn" onClick={() => { const u = window.prompt('Picture address (https://…)'); if (u && /^https:\/\//.test(u)) onSave(u); }}>
          Web address
        </button>
      )}
      {v && (
        <button type="button" className="btn link small" onClick={() => onSave(null)}>
          Remove
        </button>
      )}
      <input ref={ref} type="file" hidden accept={field.type === 'image' ? 'image/*' : 'audio/*'} onChange={(e) => (e.target.files?.[0] && void pick(e.target.files[0]), (e.target.value = ''))} />
    </span>
  );
}

// A text field with the lesson editor's language marks (src/editor/InstrEditor.tsx, its marks only).
// The value stays plain text until a mark is added; then it is the marked document, and its words
// are still what learners type.
function MarkedInput({ field, v, onSave, autoFocus }: { field: Field; v: CardValue; onSave: (v: CardValue) => void; autoFocus?: boolean }) {
  const pending = useRef<CardValue | undefined>(undefined);
  const timer = useRef(0);
  const save = useRef(onSave);
  save.current = onSave;
  const flush = () => {
    window.clearTimeout(timer.current);
    if (pending.current === undefined) return;
    const x = pending.current;
    pending.current = undefined;
    save.current(x);
  };
  useEffect(() => () => flush(), []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <span className="fs-marked">
      <InstrEditor tools="marks" label={field.name} autoFocus={autoFocus} doc={isDoc(v) ? v : null} text={typeof v === 'string' ? v : ''} placeholder="Write here. Select words to mark stress, weak forms, linking…" onBlur={flush}
        onChange={(d, text) => { pending.current = d ?? text; window.clearTimeout(timer.current); timer.current = window.setTimeout(flush, 700); }} />
    </span>
  );
}

function FieldInput({ field, v, onSave, autoFocus }: { field: Field; v: CardValue; onSave: (v: CardValue) => void; autoFocus?: boolean }) {
  const [t, setT] = useState(typeof v === 'string' ? v : plainOf(v));
  useEffect(() => setT(typeof v === 'string' ? v : plainOf(v)), [v]);
  if (field.type === 'image' || field.type === 'audio') return <MediaInput field={field} v={v} onSave={onSave} />;
  if (field.type === 'text') return <MarkedInput field={field} v={v} onSave={onSave} autoFocus={autoFocus} />;
  if (field.type === 'ipa') return <IpaField value={t} onChange={(x) => (setT(x), onSave(x))} />;
  if (field.type === 'rich')
    return (
      <span className="fs-rich">
        <TaskEditor content={(typeof v === 'object' && v) || { type: 'doc', content: [{ type: 'paragraph', content: typeof v === 'string' && v ? [{ type: 'text', text: v }] : [] }] }} onChange={(c) => onSave(c)} handles={false} compact textOnly placeholder="Write here. Bold, colour, word stress, IPA…" />
      </span>
    );
  return <input className="fs-in" value={t} autoFocus={autoFocus} placeholder={field.type === 'tag' ? 'Unit 3, verbs' : undefined} onChange={(e) => setT(e.target.value)} onBlur={() => t !== (typeof v === 'string' ? v : '') && onSave(t)} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />;
}

// A field's name and its input. A text field has a toolbar of its own, so it is a group, not a label:
// a click on the name must not press a button in it.
function FieldRow({ f, small, children }: { f: Field; small?: boolean; children: React.ReactNode }) {
  const cls = 'fs-ce-field' + (small ? ' small' : '');
  if (f.type === 'text' || f.type === 'rich') return <div className={cls} role="group" aria-label={f.name}><span>{f.name}</span>{children}</div>;
  return <label className={cls}><span>{f.name}</span>{children}</label>;
}

// A card's picture changed by hand is no longer the Wikimedia Commons one: its credit goes with it.
const saveCell = (set: string, card: Card, f: Field, v: CardValue) =>
  f.type === 'image' && card.credit ? patchCards(set, [{ id: card.id, f: { [f.id]: v }, credit: '' }]) : setCell(set, card.id, f.id, v);
// Who made a picture from Wikimedia Commons, under the picture it belongs to.
function CreditLine({ card, f }: { card: Card; f: Field }) {
  if (f.type !== 'image' || !card.credit || !card.f[f.id]) return null;
  return <span className="hint fs-credit">{card.credit}</span>;
}

// The gap in the example: the teacher selects words in the sentence and hides them. Learners asked for
// the expression see the sentence with that gap and write the words. What they see is shown before
// the gap is saved. Without a gap, the expression is hidden wherever it is in the example.
function GapPicker({ set, cfg, card }: { set: string; cfg: FlashConfig; card: Card }) {
  const r = rolesOf(cfg);
  const ex = r.example!;
  const line = lineOf(card.f[ex]);
  const g = gapOf(card, ex);
  const target = r.target ? plainOf(card.f[r.target] ?? null) : '';
  const auto = !g && target ? findWords(line, target) : null;
  const [draft, setDraft] = useState<{ text: string; at?: number } | null>(null);
  if (!line.trim()) return null;
  const hit = draft ? findWords(line, draft.text, draft.at) : g ? { start: g.start, end: g.end } : auto;
  const preview = hit ? cutDoc(card.f[ex], hit.start, hit.end, 'gap') : null;
  const seen = preview ? <span className="fs-gap-line"><Words t={lineOf(preview)} doc={preview} /></span> : null;
  const pick = () => {
    const sel = window.getSelection();
    const text = sel?.toString().replace(/\s+/g, ' ').trim() ?? '';
    if (!sel || !text) return void tell('Select the words in the example first, then hide them.');
    // Where the selected words start in the sentence, so the right ones are hidden when they come twice.
    let at: number | undefined;
    const root = (sel.anchorNode instanceof Element ? sel.anchorNode : sel.anchorNode?.parentElement)?.closest('.ProseMirror');
    if (root && sel.rangeCount) {
      const before = document.createRange();
      before.selectNodeContents(root);
      before.setEnd(sel.getRangeAt(0).startContainer, sel.getRangeAt(0).startOffset);
      at = before.toString().length;
    }
    setDraft({ text, at });
  };
  const save = () => {
    if (!draft || !hit) return;
    void setGap(set, card.id, { field: ex, text: line.slice(hit.start, hit.end), at: hit.start });
    setDraft(null);
  };
  return (
    <div className="fs-gap" role="group" aria-label="The gap in the example">
      {draft ? (
        <>
          <label className="fs-gap-words"><span>Words to hide</span><input className="fs-in" value={draft.text} onChange={(e) => setDraft({ text: e.target.value })} /></label>
          <span className="fs-gap-see"><span className="hint">Learners see</span>{seen ?? <span className="hint">Those words aren’t in the example.</span>}</span>
          <span className="fs-gap-acts">
            <button type="button" className="btn small-btn" onClick={() => setDraft(null)}>Cancel</button>
            <button type="button" className="btn small-btn primary" disabled={!hit} onClick={save}>Save the gap</button>
          </span>
        </>
      ) : (
        <>
          <span className="fs-gap-see"><span className="hint">{g ? <>Gap: <b>{g.text}</b>. Learners see</> : auto ? 'The expression is hidden in the example. Learners see' : 'No gap yet'}</span>{seen}</span>
          <span className="fs-gap-acts">
            <button type="button" className="btn small-btn" onMouseDown={(e) => e.preventDefault()} onClick={pick}>Hide the selected words</button>
            {g && <button type="button" className="btn link small" onClick={() => void setGap(set, card.id, null)}>Remove the gap</button>}
          </span>
          {!g && <span className="hint">Select words in the example, then hide them. Learners asked for the expression see the sentence with that gap.</span>}
        </>
      )}
    </div>
  );
}

// Editing a card right where it is: the card opens up with its fields, front or back, in place.
function CardEditor({ set, cfg, card, n, onClose }: { set: string; cfg: FlashConfig; card: Card; n: number; onClose: () => void }) {
  const [side, setSide] = useState<'front' | 'back'>('front');
  const ids = side === 'front' ? cfg.front : cfg.back;
  const on = ids.map((id) => cfg.fields.find((f) => f.id === id)).filter(Boolean) as Field[];
  const off = cfg.fields.filter((f) => !cfg.front.includes(f.id) && !cfg.back.includes(f.id));
  const ex = rolesOf(cfg).example;
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, []);
  return (
    <div ref={ref} className={'fs-cardedit side-' + side} role="group" aria-label={`Card ${n}, ${side}`} onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <span className="fs-ce-top">
        <span className="fs-ce-sides" role="tablist" aria-label="Side">
          {(['front', 'back'] as const).map((k) => (
            <button key={k} type="button" role="tab" aria-selected={side === k} className={side === k ? 'on' : ''} onClick={() => setSide(k)}>
              {k === 'front' ? 'Front' : 'Back'}
            </button>
          ))}
        </span>
        <span className="hint">Card {n}</span>
      </span>
      <div className="fs-ce-face" key={side}>
        {on.length ? (
          on.map((f, i) => (
            <Fragment key={f.id}>
              <FieldRow f={f}>
                <FieldInput field={f} v={card.f[f.id] ?? null} onSave={(v) => void saveCell(set, card, f, v)} autoFocus={i === 0} />
              </FieldRow>
              <CreditLine card={card} f={f} />
              {f.type === 'text' && f.id !== ex && <AlsoRight set={set} cfg={cfg} card={card} field={f.id} />}
              {f.id === ex && <GapPicker set={set} cfg={cfg} card={card} />}
            </Fragment>
          ))
        ) : (
          <span className="hint">Nothing on this side yet: choose in Design the cards, or in the table.</span>
        )}
      </div>
      {off.length > 0 && (
        <div className="fs-ce-more">
          {off.map((f) => (
            <Fragment key={f.id}>
              <FieldRow f={f} small>
                <FieldInput field={f} v={card.f[f.id] ?? null} onSave={(v) => void saveCell(set, card, f, v)} />
              </FieldRow>
              <CreditLine card={card} f={f} />
              {f.id === ex && <GapPicker set={set} cfg={cfg} card={card} />}
            </Fragment>
          ))}
        </div>
      )}
      <span className="fs-ce-acts">
        <button type="button" className="btn link small set-danger" onClick={() => (void removeCard(set, card.id), onClose())}>
          Delete
        </button>
        <span style={{ flex: 1 }} />
        <button type="button" className="btn small-btn" onClick={() => setSide(side === 'front' ? 'back' : 'front')}>
          Turn over
        </button>
        <button type="button" className="btn small-btn primary" onClick={onClose}>
          Done
        </button>
      </span>
    </div>
  );
}

// ------------------------------------------------------------------ the table

// The table: like a list in SharePoint. Each column is a field; its header says whether it is on
// the front or the back, and its menu renames it, changes its kind or moves it. + Column adds one.
function Table({ set, cfg, cards, canEdit, onChange }: { set: string; cfg: FlashConfig; cards: Card[]; canEdit: boolean; onChange: (c: FlashConfig) => void }) {
  const textual = (f: Field) => f.type === 'text' || f.type === 'ipa' || f.type === 'tag';
  const [edit, setEdit] = useState<{ card: Card; field: Field } | null>(null);
  const [colMenu, setColMenu] = useState<{ id: string | null; r: DOMRect } | null>(null);
  const sideOf = (id: string) => (cfg.front.includes(id) ? 'front' : cfg.back.includes(id) ? 'back' : 'none');
  // Pasting rows from a spreadsheet fills the table from this cell, adding cards as needed.
  const paste = async (e: React.ClipboardEvent, row: number, col: number) => {
    const t = e.clipboardData.getData('text/plain');
    if (!/[\t\n]/.test(t.trim())) return;
    e.preventDefault();
    const rows = t.replace(/\r/g, '').replace(/\n$/, '').split('\n').map((r) => r.split('\t'));
    const cols = cfg.fields.slice(col);
    const updates: Promise<unknown>[] = [];
    const fresh: Record<string, CardValue>[] = [];
    rows.forEach((r, i) => {
      const c = cards[row + i];
      const vals = Object.fromEntries(cols.map((f, k) => [f.id, r[k] ?? '']).filter(([, v], k) => v !== '' && textual(cols[k]))) as Record<string, CardValue>;
      if (c) for (const [k, v] of Object.entries(vals)) updates.push(setCell(set, c.id, k, v));
      else fresh.push(vals);
    });
    await Promise.all(updates);
    if (fresh.length) await addRows(set, cards.length, fresh);
  };
  const editCard = edit ? cards.find((c) => c.id === edit.card.id) ?? edit.card : null;
  return (
    <div className="fs-table-wrap">
      <table className="fs-table">
        <thead>
          <tr>
            <th className="fs-n">#</th>
            {cfg.fields.map((f) => (
              <th key={f.id}>
                <button type="button" className="fs-col" disabled={!canEdit} onClick={(e) => setColMenu({ id: f.id, r: e.currentTarget.getBoundingClientRect() })}>
                  <span className="fs-col-n">{f.name}</span>
                  <span className={'fs-side s-' + sideOf(f.id)}>{sideOf(f.id) === 'front' ? 'Front' : sideOf(f.id) === 'back' ? 'Back' : 'Hidden'}</span>
                  {canEdit && <Chevron className="fs-col-chev" />}
                </button>
              </th>
            ))}
            {canEdit && cfg.fields.length < 12 && (
              <th className="fs-addcol">
                <button type="button" className="fs-col add" onClick={(e) => setColMenu({ id: null, r: e.currentTarget.getBoundingClientRect() })}>
                  + Column
                </button>
              </th>
            )}
            <th className="fs-x" />
          </tr>
        </thead>
        <tbody>
          {cards.map((c, r) => (
            <tr key={c.id}>
              <td className="fs-n">{r + 1}</td>
              {cfg.fields.map((f, k) => (
                <td key={f.id} className={'t-' + f.type}>
                  {textual(f) && canEdit && !isDoc(c.f[f.id]) ? (
                    <Cell v={plainOf(c.f[f.id] ?? null)} ipa={f.type === 'ipa'} onSave={(v) => void setCell(set, c.id, f.id, v)} onPaste={(e) => void paste(e, r, k)} />
                  ) : (
                    <button type="button" className="fs-cell-btn" onClick={() => canEdit && setEdit({ card: c, field: f })}>
                      {f.type === 'rich' ? plainOf(c.f[f.id] ?? null) || <span className="hint">{canEdit ? '+ Add' : ''}</span> : <Value field={f} v={c.f[f.id] ?? null} />}
                      {!c.f[f.id] && f.type !== 'rich' && <span className="hint">{canEdit ? '+ Add' : ''}</span>}
                    </button>
                  )}
                </td>
              ))}
              {canEdit && cfg.fields.length < 12 && <td className="fs-addcol" />}
              <td className="fs-x">
                {canEdit && (
                  <button type="button" className="fs-del" onClick={() => void removeCard(set, c.id)} aria-label={`Delete card ${r + 1}`} title="Delete the card">
                    ×
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {canEdit && (
        <span className="fs-table-foot">
          <button type="button" className="btn small-btn" onClick={() => void addCard(set, cards.length)}>
            + Add a card
          </button>
          <span className="hint">Paste rows from Excel or Google Sheets into any cell: each column fills one field.</span>
        </span>
      )}
      {colMenu && (
        <ColumnMenu
          at={colMenu.r}
          field={colMenu.id ? cfg.fields.find((f) => f.id === colMenu.id) ?? null : null}
          side={colMenu.id ? sideOf(colMenu.id) : 'back'}
          onClose={() => setColMenu(null)}
          onSave={(f, side) => {
            const exists = cfg.fields.some((x) => x.id === f.id);
            const next = { ...cfg, fields: exists ? cfg.fields.map((x) => (x.id === f.id ? f : x)) : [...cfg.fields, f] };
            onChange({ ...next, front: side === 'front' ? [...next.front.filter((x) => x !== f.id), f.id] : next.front.filter((x) => x !== f.id), back: side === 'back' ? [...next.back.filter((x) => x !== f.id), f.id] : next.back.filter((x) => x !== f.id) });
            setColMenu(null);
          }}
          onMove={(dir) => {
            const i = cfg.fields.findIndex((x) => x.id === colMenu.id);
            const j = i + dir;
            if (i < 0 || j < 0 || j >= cfg.fields.length) return;
            const fields = [...cfg.fields];
            [fields[i], fields[j]] = [fields[j], fields[i]];
            onChange({ ...cfg, fields });
          }}
          onRemove={() => {
            const id = colMenu.id;
            onChange({ ...cfg, fields: cfg.fields.filter((x) => x.id !== id), front: cfg.front.filter((x) => x !== id), back: cfg.back.filter((x) => x !== id) });
            setColMenu(null);
          }}
        />
      )}
      {edit && editCard && (
        <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && setEdit(null)}>
          <div className="dialog fs-celldlg" role="dialog" aria-label={edit.field.name}>
            <b>
              {edit.field.name} <span className="hint">· card {cards.findIndex((c) => c.id === editCard.id) + 1}</span>
            </b>
            <FieldInput field={edit.field} v={editCard.f[edit.field.id] ?? null} onSave={(v) => void saveCell(set, editCard, edit.field, v)} autoFocus />
            <span className="pe-actions">
              <span style={{ flex: 1 }} />
              <button type="button" className="btn primary" onClick={() => setEdit(null)}>
                Done
              </button>
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

function ColumnMenu({ at, field, side, onClose, onSave, onMove, onRemove }: { at: DOMRect; field: Field | null; side: 'front' | 'back' | 'none'; onClose: () => void; onSave: (f: Field, side: 'front' | 'back' | 'none') => void; onMove: (d: number) => void; onRemove: () => void }) {
  const [name, setName] = useState(field?.name ?? '');
  const [type, setType] = useState<FieldType>(field?.type ?? 'text');
  const [sd, setSd] = useState(side);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && onClose();
    document.addEventListener('pointerdown', close, true);
    return () => document.removeEventListener('pointerdown', close, true);
  }, [onClose]);
  const done = () => onSave({ id: field?.id ?? 'f' + newId().slice(0, 6), name: name.trim() || 'Column', type }, sd);
  return (
    <div ref={ref} className="fs-colmenu" role="dialog" aria-label={field ? 'Column' : 'New column'} style={{ top: at.bottom + 6, left: Math.max(8, Math.min(at.left, window.innerWidth - 290)) }}>
      <label className="field">
        <span>Name</span>
        <input aria-label="Name" value={name} autoFocus placeholder="For example: Example sentence" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && done()} />
      </label>
      <label className="field">
        <span>Kind</span>
        <NSelect value={type} onChange={(e) => setType(e.target.value as FieldType)}>
          {FIELD_TYPES.map((t) => (
            <option key={t.k} value={t.k}>
              {t.label}
            </option>
          ))}
        </NSelect>
      </label>
      <span className="field">
        <span>On the card</span>
        <span className="seg small-seg" role="radiogroup" aria-label="On the card">
          {(['front', 'back', 'none'] as const).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={sd === k} className={sd === k ? 'on' : ''} onClick={() => setSd(k)}>
              {k === 'front' ? 'Front' : k === 'back' ? 'Back' : 'Hidden'}
            </button>
          ))}
        </span>
      </span>
      <span className="fs-colmenu-acts">
        {field && (
          <>
            <button type="button" className="btn small-btn" onClick={() => onMove(-1)} aria-label="Move left">
              ←
            </button>
            <button type="button" className="btn small-btn" onClick={() => onMove(1)} aria-label="Move right">
              →
            </button>
            <button type="button" className="btn link small set-danger" onClick={onRemove}>
              Delete column
            </button>
          </>
        )}
        <span style={{ flex: 1 }} />
        <button type="button" className="btn small-btn primary" onClick={done}>
          {field ? 'Save' : 'Add column'}
        </button>
      </span>
    </div>
  );
}

function Cell({ v, ipa, onSave, onPaste }: { v: string; ipa?: boolean; onSave: (v: string) => void; onPaste: (e: React.ClipboardEvent) => void }) {
  const [t, setT] = useState(v);
  useEffect(() => setT(v), [v]);
  return (
    <input
      className={'fs-cell' + (ipa ? ' ipa' : '')}
      value={t}
      onChange={(e) => setT(e.target.value)}
      onBlur={() => t !== v && onSave(t)}
      onPaste={onPaste}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          const td = (e.target as HTMLElement).closest('td')!;
          const tr = td.parentElement as HTMLTableRowElement;
          const next = tr.nextElementSibling?.children[td.cellIndex]?.querySelector('input') as HTMLInputElement | null;
          (e.target as HTMLInputElement).blur();
          next?.focus();
        }
      }}
    />
  );
}

// ------------------------------------------------------------------ design: fields, sides, look

// What learners are asked: which field is the expression they write, its meaning and the example. IPA
// and recordings are explained, with what this device can do for listening.
function Asks({ cfg, onChange, cards }: { cfg: FlashConfig; onChange: (c: FlashConfig) => void; cards: Card[] }) {
  const r = rolesOf(cfg);
  const voice = useVoice();
  const heard = listening(cfg, cards, voice);
  const texts = cfg.fields.filter((f) => wordy(f));
  // Firestore keeps no undefined: a role set back to the default is left out.
  const setRole = (k: 'target' | 'meaning' | 'example', id: string) => {
    const roles: Record<string, string | null> = { ...(cfg.roles ?? {}) };
    if (id) roles[k] = id;
    else if (k === 'example') roles[k] = null;
    else delete roles[k];
    onChange({ ...cfg, roles });
  };
  const pick = (k: 'target' | 'meaning' | 'example', label: string, none?: string) => (
    <label className="fs-ask">
      <span>{label}</span>
      <NSelect value={r[k] ?? ''} onChange={(e) => setRole(k, e.target.value)} aria-label={label}>
        {none !== undefined && <option value="">{none}</option>}
        {texts.filter((f) => k === 'target' || f.id !== r.target).map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
      </NSelect>
    </label>
  );
  const ipa = cfg.fields.find((f) => f.id === r.ipa);
  const audio = cfg.fields.find((f) => f.id === r.audio);
  const addExample = () => {
    const id = cfg.fields.some((f) => f.id === 'example') ? 'f' + newId().slice(0, 6) : 'example';
    onChange({ ...cfg, fields: [...cfg.fields, { id, name: 'Example', type: 'text' }], back: [...cfg.back, id], roles: { ...(cfg.roles ?? {}), example: id } });
  };
  return (
    <section className="fs-asks" aria-label="What learners are asked">
      <div className="fs-panel-head"><b>What learners are asked</b></div>
      {texts.length ? pick('target', 'The expression learners write') : <span className="hint">Add a text field for the words learners write.</span>}
      {texts.length > 1 && pick('meaning', 'Its meaning')}
      {texts.length > 1 ? pick('example', 'Example sentence', 'No example') : null}
      {cfg.fields.length < 12 && !r.example && <button type="button" className="btn small-btn" onClick={addExample}>+ Add an example field</button>}
      <ul className="fs-ask-notes">
        <li>{r.example ? 'When the expression is the answer, learners see the example with a gap. Choose the words to hide on each card.' : 'With an example sentence, learners can see the expression in use and fill a gap.'}</li>
        <li>{ipa ? <><b>{ipa.name}</b> shows the IPA beside the expression. It’s never the answer to write.</> : 'Add a Phonemic script field to show IPA. It’s never the answer to write.'}</li>
        <li>{audio ? <><b>{audio.name}</b>: {heard.recorded === 1 ? '1 card has' : `${heard.recorded} cards have`} a recording. </> : 'No recording field. '}
          {voice ? 'Cards without a recording are read by a voice on this device in Listen and write.' : <>This device has no English voice, so Listen and write uses recordings only{heard.on ? '' : <> and is off for this set</>}.</>}</li>
      </ul>
    </section>
  );
}

function Design({ cfg, onChange, sample, cards = [] }: { cfg: FlashConfig; onChange: (c: FlashConfig) => void; sample?: Card; cards?: Card[] }) {
  const setField = (id: string, p: Partial<Field>) => onChange({ ...cfg, fields: cfg.fields.map((f) => (f.id === id ? { ...f, ...p } : f)) });
  const side = (id: string, s: 'front' | 'back' | 'none') =>
    onChange({ ...cfg, front: s === 'front' ? [...cfg.front.filter((x) => x !== id), id] : cfg.front.filter((x) => x !== id), back: s === 'back' ? [...cfg.back.filter((x) => x !== id), id] : cfg.back.filter((x) => x !== id) });
  const look = (p: Partial<FlashLook>) => onChange({ ...cfg, look: { ...cfg.look, ...p } });
  const demo: Card = sample ?? { id: 'demo', order: 0, f: { word: 'reluctant', meaning: 'not wanting to do something', ipa: 'rɪˈlʌktənt' } };
  const seg = <K extends string>(cur: K, list: [K, string][], set: (k: K) => void, label: string) => (
    <span className="fs-look-row">
      <span className="hint">{label}</span>
      <span className="seg small-seg" role="radiogroup" aria-label={label}>
        {list.map(([k, l]) => (
          <button key={k} type="button" role="radio" aria-checked={cur === k} className={cur === k ? 'on' : ''} onClick={() => set(k)}>
            {l}
          </button>
        ))}
      </span>
    </span>
  );
  return (
    <aside className="fs-panel fs-design" aria-label="Design the cards">
      <div className="fs-panel-head">
        <b>What each card holds</b>
      </div>
      {cfg.fields.map((f) => (
        <div key={f.id} className="fs-def">
          <input value={f.name} onChange={(e) => setField(f.id, { name: e.target.value })} aria-label="Field name" />
          <NSelect value={f.type} onChange={(e) => setField(f.id, { type: e.target.value as FieldType })} aria-label="Kind">
            {FIELD_TYPES.map((t) => (
              <option key={t.k} value={t.k}>
                {t.label}
              </option>
            ))}
          </NSelect>
          <span className="seg small-seg fs-sides" role="radiogroup" aria-label="Where it shows">
            {(['front', 'back', 'none'] as const).map((s) => {
              const on = s === 'none' ? !cfg.front.includes(f.id) && !cfg.back.includes(f.id) : cfg[s].includes(f.id);
              return (
                <button key={s} type="button" role="radio" aria-checked={on} className={on ? 'on' : ''} onClick={() => side(f.id, s)}>
                  {s === 'front' ? 'Front' : s === 'back' ? 'Back' : 'Hidden'}
                </button>
              );
            })}
          </span>
          <button type="button" className="icon-btn" aria-label={`Remove ${f.name}`} onClick={() => onChange({ ...cfg, fields: cfg.fields.filter((x) => x.id !== f.id), front: cfg.front.filter((x) => x !== f.id), back: cfg.back.filter((x) => x !== f.id) })}>
            ×
          </button>
        </div>
      ))}
      {cfg.fields.length < 12 && (
        <button type="button" className="btn small-btn" onClick={() => onChange({ ...cfg, fields: [...cfg.fields, { id: 'f' + newId().slice(0, 6), name: 'New field', type: 'text' }] })}>
          + Add a field
        </button>
      )}
      <span className="hint">Hidden fields stay in the set for games and the table, but not on the cards.</span>
      <Asks cfg={cfg} onChange={onChange} cards={cards} />
      <div className="fs-panel-head">
        <b>How the cards look</b>
      </div>
      <div className="fs-styles" role="radiogroup" aria-label="Card style">
        {STYLES.map((s) => (
          <button key={s.k} type="button" role="radio" aria-checked={cfg.look.style === s.k} className={'fs-style' + (cfg.look.style === s.k ? ' on' : '')} onClick={() => look({ style: s.k })}>
            <FlashCard cfg={{ ...cfg, look: { ...cfg.look, style: s.k, size: 's' } }} card={demo} flipped={false} />
            <span>{s.label}</span>
          </button>
        ))}
      </div>
      {seg(cfg.look.font, [['serif', 'Serif'], ['sans', 'Sans'], ['rounded', 'Rounded']], (k) => look({ font: k }), 'Font')}
      {seg(cfg.look.size, [['s', 'Small'], ['m', 'Medium'], ['l', 'Large']], (k) => look({ size: k }), 'Text size')}
      {seg(cfg.look.pic, [['top', 'Above'], ['side', 'Beside'], ['full', 'Fills the card']], (k) => look({ pic: k }), 'Picture')}
      {seg(cfg.look.align, [['center', 'Centred'], ['left', 'Left']], (k) => look({ align: k }), 'Text')}
    </aside>
  );
}

// ------------------------------------------------------------------ the set

export function FlashSet({ d, canEdit }: { d: SharedDoc & { flash?: Partial<FlashConfig> }; canEdit: boolean }) {
  const cards = useCards(d.id);
  const legacy = !!cards?.some((c) => ['pic', 'ipa', 'example', 'audio'].some((k) => c.f[k] !== undefined && c.f[k] !== null && c.f[k] !== ''));
  const cfg = configOf(d.flash, legacy);
  const [view, setView] = useState<View>('words');
  const [sharing, setSharing] = useState(false);
  const [quizlet, setQuizlet] = useState(false);
  const shared = useSharedIn(d.id);
  const { progress } = useProgress(d.id);
  const [open, setOpen] = useState<string | null>(null);
  const [design, setDesign] = useState(false);
  const [flipped, setFlipped] = useState<Record<string, boolean>>({});
  const [q, setQ] = useState('');
  const [local, setLocal] = useState<FlashConfig | null>(null);
  const [importing, setImporting] = useState(false);
  // AI drafts and suggestions, where AI is offered to this teacher.
  const aiOn = useAiPilot();
  const [ai, setAi] = useState<'' | 'ask' | 'fill'>('');
  const [printMenu, setPrintMenu] = useState(false);
  const [start, setStart] = useState<{ mode: Mode | null; n: number }>({ mode: null, n: 0 });
  const study = (mode: Mode) => (setStart((x) => ({ mode, n: x.n + 1 })), setView('study'), setDesign(false));
  const add = async () => { const id = await addCard(d.id, cards?.length ?? 0); if (view === 'words') setView('cards'); if (view === 'cards' || view === 'words') setOpen(id); };
  const cur = local ?? cfg;
  const saveT = useRef(0);
  const change = (c: FlashConfig) => {
    setLocal(c);
    window.clearTimeout(saveT.current);
    saveT.current = window.setTimeout(() => void saveConfig(d.id, c).then(() => setLocal(null)), 500);
  };
  const shown = useMemo(() => (cards ?? []).filter((c) => !q.trim() || Object.values(c.f).some((v) => plainOf(v).toLowerCase().includes(q.trim().toLowerCase()))), [cards, q]);
  // The space the set takes, for the owner's storage.
  useEffect(() => {
    if (!cards || !canEdit) return;
    const t = window.setTimeout(() => {
      const size = sizeOfCards(cards);
      if (Math.abs(size - (d.size ?? 0)) > 1024) void updateDoc(doc(db, 'sharedDocs', d.id), { size }).catch(() => {});
    }, 4000);
    return () => window.clearTimeout(t);
  }, [cards, canEdit, d.id, d.size]);
  if (!cards) return <div className="dp-msg">Opening the cards…</div>;
  return (
    <div className={'fs v-' + view + (view === 'cards' && design ? ' with-panel' : '')}>
      {view !== 'study' && !design && (
        <>
          <SetHead set={d.id} title={d.title} cards={cards} canEdit={canEdit} shared={shared} starred={cards.filter((c) => progress[c.id]?.star).length}
            onShare={() => setSharing(true)} onImport={() => setImporting(true)} onAdd={() => void add()}
            onAsk={aiOn ? () => setAi('ask') : undefined} onFill={aiOn ? () => setAi('fill') : undefined}
            onPrint={cards.length > 0 ? (
          <span className="fs-print" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setPrintMenu(false)}>
            <button type="button" className="btn" aria-haspopup="menu" aria-expanded={printMenu} onClick={() => setPrintMenu((v) => !v)}><UiIcon name="print" size={15} /> Print <svg className={'fs-chev' + (printMenu ? ' on' : '')} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg></button>
            {printMenu && (
              <span className="menu fs-print-pop" role="menu" onKeyDown={(e) => e.key === 'Escape' && setPrintMenu(false)}>
                <button type="button" role="menuitem" onClick={() => (setPrintMenu(false), printCards(cur, shown, d.title || 'Flashcards', 'cards'))}><strong>Cut-out cards</strong><span>Fronts, then backs to print on both sides</span></button>
                <button type="button" role="menuitem" onClick={() => (setPrintMenu(false), printCards(cur, shown, d.title || 'Flashcards', 'list'))}><strong>Word list</strong><span>Every card on one numbered list</span></button>
              </span>
            )}
          </span>
            ) : null} />
          {canEdit && <AnswerNotice set={d.id} cfg={cur} cards={cards} />}
          {cards.length > 0 && <ModeTiles set={d.id} cfg={cur} cards={cards} onStudy={study} />}
        </>
      )}
      <div className="fs-bar">
        <span className="seg" role="tablist" aria-label="View">
          {([
            ['words', 'Words'],
            ['cards', 'Cards'],
            ['table', 'Table'],
            ['study', 'Study'],
          ] as const).map(([k, l]) => (
            <button key={k} type="button" role="tab" aria-selected={view === k} className={view === k ? 'on' : ''} onClick={() => (setView(k), k !== 'cards' && setDesign(false))}>
              {l}
            </button>
          ))}
        </span>
        <span className="fs-count">
          {cards.length} {cards.length === 1 ? 'card' : 'cards'}
        </span>
        {view !== 'study' && <input aria-label="Search the cards" className="ma-search fs-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the cards" />}
        <span style={{ flex: 1 }} />
        {canEdit && view === 'cards' && (
          <button type="button" className={'btn' + (design ? ' on' : '')} onClick={() => (setDesign((v) => !v), setOpen(null))}>
            Design the cards
          </button>
        )}
      </div>
      <div className="fs-body">
        <div className="fs-main">
          {view === 'words' && (!cards.length ? (canEdit ? <StartSet onPaste={() => setImporting(true)} onQuizlet={() => (setQuizlet(true), setImporting(true))} onAsk={aiOn ? () => setAi('ask') : undefined} /> : <div className="ma-empty"><strong>No cards yet</strong><span className="hint">Cards appear here when the set’s owner adds them.</span></div>)
            : shown.length ? <WordList set={d.id} cfg={cur} cards={shown} onOpen={canEdit ? (id) => (setView('cards'), setOpen(id)) : undefined} />
            : <div className="ma-empty"><strong>Nothing matches</strong><span className="hint">Try another search.</span></div>)}
          {view === 'cards' &&
            (shown.length ? (
              <Board set={d.id} cfg={cur} cards={shown} all={cards} canEdit={canEdit} onAdd={!q.trim() ? () => void add() : undefined} flipped={flipped} onFlip={(id) => setFlipped((f) => ({ ...f, [id]: !f[id] }))} open={open} setOpen={(id) => (setOpen(id), id && setDesign(false))} />
            ) : (
              <div className="ma-empty">
                <strong>{cards.length ? 'Nothing matches' : 'No cards yet'}</strong>
                <span className="hint">{cards.length ? 'Try another search.' : 'Add cards one by one, import a list you already have, or paste rows from a spreadsheet into the table.'}</span>
                {!cards.length && canEdit && <button type="button" className="btn" onClick={() => setImporting(true)}><UiIcon name="import" size={15} /> Import cards</button>}
              </div>
            ))}
          {view === 'table' && <Table set={d.id} cfg={cur} cards={shown} canEdit={canEdit} onChange={change} />}
          {view === 'study' && <StudyHub key={start.n} start={start.mode} set={d.id} cfg={cur} cards={cards} owner={d.owner === auth.currentUser?.uid} />}
        </div>
        {view === 'cards' && design && <Design cfg={cur} onChange={change} sample={cards[0]} cards={cards} />}
      </div>
      {importing && <ImportCards set={d.id} cfg={cur} count={cards.length} quizlet={quizlet} onClose={() => (setImporting(false), setQuizlet(false))} />}
      {ai && canEdit && (
        <Suspense fallback={null}>
          {ai === 'ask' ? <AskAi setId={d.id} onClose={() => setAi('')} /> : <FillAi setId={d.id} cfg={cur} cards={cards} onClose={() => setAi('')} />}
        </Suspense>
      )}
      {sharing && <ShareDialog set={d.id} title={d.title} onClose={() => setSharing(false)} />}
    </div>
  );
}

// The cards, as a board: grouped by a tag column if you like, and dragged into the order you want.
// Dropping a card into another group gives it that group's tag.
function Board({ set, cfg, cards, all, canEdit, onAdd, flipped, onFlip, open, setOpen }: { set: string; cfg: FlashConfig; cards: Card[]; all: Card[]; canEdit: boolean; onAdd?: () => void; flipped: Record<string, boolean>; onFlip: (id: string) => void; open: string | null; setOpen: (id: string | null) => void }) {
  const tagFields = cfg.fields.filter((f) => f.type === 'tag');
  const [by, setBy] = useState<string>(() => {
    try {
      return localStorage.getItem('ll.fsGroup.' + set) ?? '';
    } catch {
      return '';
    }
  });
  const group = tagFields.find((f) => f.id === by) ?? null;
  const pickBy = (v: string) => {
    setBy(v);
    try {
      localStorage.setItem('ll.fsGroup.' + set, v);
    } catch {
      /* fine */
    }
  };
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  // While a new order is saved, show it at once.
  const [local, setLocal] = useState<string[] | null>(null);
  useEffect(() => {
    setLocal(null);
  }, [all]);
  const byId = new Map(cards.map((c) => [c.id, c]));
  const ordered = local ? (local.map((id) => byId.get(id)).filter(Boolean) as Card[]) : cards;
  const groups: [string, Card[]][] = group
    ? (() => {
        const m = new Map<string, Card[]>();
        for (const c of ordered) {
          const t = tagsOf(c.f[group.id] ?? null)[0] ?? '';
          if (!m.has(t)) m.set(t, []);
          m.get(t)!.push(c);
        }
        const keys = [...m.keys()].filter(Boolean).sort((x, y) => x.localeCompare(y, undefined, { numeric: true }));
        return [...keys.map((k) => [k, m.get(k)!] as [string, Card[]]), ...(m.has('') ? [['', m.get('')!] as [string, Card[]]] : [])];
      })()
    : [['', ordered]];
  const drop = (target: string | null, tag: string | null) => {
    const id = drag;
    setDrag(null);
    setOver(null);
    if (!id) return;
    const ids = all.map((c) => c.id).filter((x) => x !== id);
    let at = target ? ids.indexOf(target) : -1;
    if (at < 0) {
      // The end of the group, or of the set.
      const inGroup = groups.find(([k]) => k === tag)?.[1].filter((c) => c.id !== id) ?? [];
      const last = inGroup[inGroup.length - 1];
      at = last ? ids.indexOf(last.id) + 1 : ids.length;
    }
    ids.splice(at, 0, id);
    setLocal(ids);
    void reorder(set, ids);
    if (group && tag !== null) {
      const c = all.find((x) => x.id === id);
      const tags = tagsOf(c?.f[group.id] ?? null);
      if ((tags[0] ?? '') !== tag) void setCell(set, id, group.id, [tag, ...tags.slice(1)].filter(Boolean).join(', '));
    }
  };
  const cell = (c: Card, tag: string) => {
    const n = all.findIndex((x) => x.id === c.id) + 1;
    if (open === c.id && canEdit) return <CardEditor key={c.id} set={set} cfg={cfg} card={c} n={n} onClose={() => setOpen(null)} />;
    return (
      <span
        key={c.id}
        className={'fs-cell-card' + (drag === c.id ? ' dragging' : '') + (over === c.id ? ' over' : '')}
        draggable={canEdit}
        onDragStart={(e) => (setDrag(c.id), (e.dataTransfer.effectAllowed = 'move'), e.dataTransfer.setData('text/plain', c.id))}
        onDragEnd={() => (setDrag(null), setOver(null))}
        onDragOver={(e) => drag && (e.preventDefault(), setOver(c.id))}
        onDrop={(e) => (e.preventDefault(), e.stopPropagation(), drop(c.id, group ? tag : null))}
      >
        <FlashCard cfg={cfg} card={c} flipped={!!flipped[c.id]} onFlip={() => onFlip(c.id)} />
        <span className="fs-num" aria-hidden="true">{n}</span>
        {canEdit && (
          <button type="button" className="fs-edit" onClick={() => setOpen(c.id)}>
            Edit
          </button>
        )}
      </span>
    );
  };
  return (
    <div className="fs-board">
      {(tagFields.length > 0 || canEdit) && (
        <span className="fs-board-bar">
          {tagFields.length > 0 && (
            <span className="seg small-seg" role="radiogroup" aria-label="Group the cards">
              <button type="button" role="radio" aria-checked={!group} className={!group ? 'on' : ''} onClick={() => pickBy('')}>
                All cards
              </button>
              {tagFields.map((f) => (
                <button key={f.id} type="button" role="radio" aria-checked={group?.id === f.id} className={group?.id === f.id ? 'on' : ''} onClick={() => pickBy(f.id)}>
                  By {f.name.toLowerCase()}
                </button>
              ))}
            </span>
          )}
          <span className="hint">{canEdit ? (tagFields.length ? 'Drag cards to put them in order, or into another group to change their tag.' : 'Drag cards to put them in order. Add a Tag column in the table to group them.') : ''}</span>
        </span>
      )}
      {groups.map(([tag, list]) => (
        <section key={tag || '-'} className={'fs-group' + (group ? ' tagged' : '')} onDragOver={(e) => drag && e.preventDefault()} onDrop={(e) => (e.preventDefault(), drop(null, group ? tag : null))} aria-label={group ? tag || 'No tag' : undefined}>
          {group && (
            <span className="fs-group-h">
              <b>{tag || 'No tag'}</b>
              <span className="hint">{list.length}</span>
            </span>
          )}
          <div className="fs-grid">
            {list.map((c) => cell(c, tag))}
            {canEdit && onAdd && !group && <button type="button" className="fs-add-tile" onClick={onAdd}><span aria-hidden="true">+</span>Add a card</button>}
          </div>
        </section>
      ))}
    </div>
  );
}
