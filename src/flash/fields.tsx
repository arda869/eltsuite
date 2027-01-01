import { useEffect, useRef, useState } from 'react';
import { NSelect } from '../components/Select';
import { UiIcon } from '../components/UiIcon';
import { usePhotos } from '../components/phone/Photos';
import { whyNotPicture } from '../lib/picturePrepare';
import { TaskEditor } from '../editor/TaskEditor';
import { IpaField } from '../editor/Ipa';
import { InstrEditor } from '../editor/InstrEditor';
import { tell } from '../lib/ask';
import { fileToData } from '../lib/phonAudio';
import { FIELD_TYPES, imageToData, patchCards, plainOf, setCell, setGap, STYLES, type Card, type CardValue, type Field, type FieldType, type FlashConfig, type FlashLook } from '../lib/flash';
import { newId } from '../lib/tasks';
import { Words } from './CardText';
import { FlashCard, Value } from './FlashCard';
import { cutDoc, findForm, findWords, gapOf, lineOf, listening, rolesOf, wordy } from './sides';
import { isDoc } from './text';

// Editing the values on a card, and what every card holds, asks and looks like. The settings on the
// right of a set (CardPane.tsx) are made of these.

// A picture or a sound as the card keeps it, or null when it can't be used (and why is said).
export async function mediaValue(type: FieldType, f: File): Promise<string | null> {
  try {
    return type === 'image' ? await imageToData(f) : await fileToData(f);
  } catch (e) {
    void tell(type === 'image' ? whyNotPicture(e, 'We couldn’t use that picture. Try another one.') : 'That recording is too large. Keep it under 650 KB.');
    return null;
  }
}

// Recording the word: once to start, again to stop, and never longer than ten seconds.
export function useRecorder(onFile: (f: File) => void) {
  const [rec, setRec] = useState<MediaRecorder | null>(null);
  const done = useRef(onFile);
  done.current = onFile;
  const record = async () => {
    if (rec) return rec.stop();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      const parts: Blob[] = [];
      const file = done.current; // the card it was started for
      mr.ondataavailable = (e) => parts.push(e.data);
      mr.onstop = () => (stream.getTracks().forEach((t) => t.stop()), setRec(null), file(new File(parts, 'rec.webm', { type: mr.mimeType })));
      mr.start();
      setRec(mr);
      window.setTimeout(() => mr.state === 'recording' && mr.stop(), 10000);
    } catch {
      void tell('We couldn’t open your microphone. Check that this site is allowed to use it.');
    }
  };
  return { rec, record };
}

export function MediaInput({ field, v, onSave, none = 'None' }: { field: Field; v: CardValue; onSave: (v: CardValue) => void; /** What stands here when there is nothing yet. */ none?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const pick = (f: File) => mediaValue(field.type, f).then((x) => x && onSave(x));
  const { rec, record } = useRecorder((f) => void pick(f));
  const photos = usePhotos(([f]) => void pick(f), { title: field.name });
  return (
    <span className="fs-media">
      {v ? <Value field={field} v={v} /> : none && <span className="hint">{none}</span>}
      {field.type === 'audio' && (
        <button type="button" className={'btn small-btn' + (rec ? ' snd-rec' : '')} onClick={() => void record()}>
          {rec ? 'Stop' : 'Record'}
        </button>
      )}
      <button type="button" className="btn small-btn" onClick={() => (field.type === 'image' ? photos.open() : ref.current?.click())}>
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
      {field.type === 'image' ? photos.fields : <input ref={ref} type="file" hidden accept="audio/*" onChange={(e) => (e.target.files?.[0] && void pick(e.target.files[0]), (e.target.value = ''))} />}
    </span>
  );
}

/**
 * What is being typed in a card's field, saved after a short rest. Its own words coming back from saving never replace
 * the letters typed since; a change from outside (Undo, a suggestion taken) does.
 */
export function useTyped(v: CardValue, onSave: (v: CardValue) => void) {
  const pending = useRef<CardValue | undefined>(undefined), sent = useRef<CardValue | undefined>(undefined);
  const timer = useRef(0);
  const save = useRef(onSave);
  save.current = onSave;
  const flush = () => {
    window.clearTimeout(timer.current);
    if (pending.current === undefined) return;
    const x = pending.current;
    pending.current = undefined;
    sent.current = x;
    save.current(x);
  };
  useEffect(() => { sent.current = undefined; }, [v]);
  useEffect(() => () => flush(), []); // eslint-disable-line react-hooks/exhaustive-deps
  const type = (x: CardValue) => { pending.current = x; window.clearTimeout(timer.current); timer.current = window.setTimeout(flush, 700); };
  return { v: pending.current ?? sent.current ?? v, waiting: () => pending.current !== undefined, type, flush };
}

// A text field with the lesson editor's language marks (src/editor/InstrEditor.tsx, its marks only).
// The value stays plain text until a mark is added; then it is the marked document, and its words
// are still what learners type.
export function MarkedInput({ field, v, onSave, autoFocus }: { field: Field; v: CardValue; onSave: (v: CardValue) => void; autoFocus?: boolean }) {
  const typed = useTyped(v, onSave);
  return (
    <span className="fs-marked">
      <InstrEditor tools="marks" label={field.name} autoFocus={autoFocus} doc={isDoc(typed.v) ? typed.v : null} text={typeof typed.v === 'string' ? typed.v : ''} placeholder="Write here. Select words to mark stress, weak forms, linking…" onBlur={typed.flush}
        onChange={(d, text) => typed.type(d ?? text)} />
    </span>
  );
}

export function FieldInput({ field, v, onSave, autoFocus }: { field: Field; v: CardValue; onSave: (v: CardValue) => void; autoFocus?: boolean }) {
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
export function FieldRow({ f, small, children }: { f: Field; small?: boolean; children: React.ReactNode }) {
  const cls = 'fs-ce-field' + (small ? ' small' : '');
  if (f.type === 'text' || f.type === 'rich') return <div className={cls} role="group" aria-label={f.name}><span>{f.name}</span>{children}</div>;
  return <label className={cls}><span>{f.name}</span>{children}</label>;
}

// A card's picture changed by hand is no longer the Wikimedia Commons one: its credit goes with it.
export const saveCell = (set: string, card: Card, f: Field, v: CardValue) =>
  f.type === 'image' && card.credit ? patchCards(set, [{ id: card.id, f: { [f.id]: v }, credit: '' }]) : setCell(set, card.id, f.id, v);
// Who made a picture from Wikimedia Commons, under the picture it belongs to.
export function CreditLine({ card, f }: { card: Card; f: Field }) {
  if (f.type !== 'image' || !card.credit || !card.f[f.id]) return null;
  return <span className="hint fs-credit">{card.credit}</span>;
}

// The gap in the example: the teacher selects words in the sentence and hides them. Learners asked for
// the expression see the sentence with that gap and write the words. What they see is shown before
// the gap is saved. Without a gap, the expression is hidden wherever it is in the example.
export function GapPicker({ set, cfg, card }: { set: string; cfg: FlashConfig; card: Card }) {
  const r = rolesOf(cfg);
  const ex = r.example!;
  const line = lineOf(card.f[ex]);
  const g = gapOf(card, ex);
  const target = r.target ? plainOf(card.f[r.target] ?? null) : '';
  const auto = !g && target ? findForm(line, target) : null;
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
          {!g && <span className="hint">Select words in the example, then hide them. When learners need to give the expression, they see the sentence with that gap.</span>}
        </>
      )}
    </div>
  );
}


// What learners are asked: which field is the expression they write, its meaning and the example. IPA
// and recordings are explained, with what this device can do for listening.
export function Asks({ cfg, onChange, cards }: { cfg: FlashConfig; onChange: (c: FlashConfig) => void; cards: Card[] }) {
  const r = rolesOf(cfg);
  const heard = listening(cfg, cards);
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
    <section className="fs-asks" aria-label="Expression, meaning and example">
      <div className="fs-panel-head"><b>Expression, meaning and example</b></div>
      {texts.length ? pick('target', 'The expression learners write') : <span className="hint">Add a text field for the words learners write.</span>}
      {texts.length > 1 && pick('meaning', 'Its meaning')}
      {texts.length > 1 ? pick('example', 'Example sentence', 'No example') : null}
      {cfg.fields.length < 12 && !r.example && <button type="button" className="btn small-btn" onClick={addExample}>+ Add an example field</button>}
      <ul className="fs-ask-notes">
        <li>{r.example ? 'When the expression is the answer, learners see the example with a gap. Choose the words to hide on each card.' : 'Add an example sentence so learners see the expression in use. The sentence can have a gap for learners to fill.'}</li>
        <li>{ipa ? <><b>{ipa.name}</b> shows the IPA beside the expression. Learners never have to write it.</> : 'Add a Phonemic script field to show IPA. Learners never have to write it.'}</li>
        <li>{audio ? <><b>{audio.name}</b>: {heard.recorded === 1 ? '1 card has' : `${heard.recorded} cards have`} a recording. </> : 'No recording field. '}
          Cards without a recording are read by our AI voice.</li>
      </ul>
    </section>
  );
}

export function Design({ cfg, onChange, sample, cards = [] }: { cfg: FlashConfig; onChange: (c: FlashConfig) => void; sample?: Card; cards?: Card[] }) {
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
        <b>Fields on each card</b>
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
          <span className="seg small-seg fs-sides" role="radiogroup" aria-label="Side of the card">
            {(['front', 'back', 'none'] as const).map((s) => {
              const on = s === 'none' ? !cfg.front.includes(f.id) && !cfg.back.includes(f.id) : cfg[s].includes(f.id);
              return (
                <button key={s} type="button" role="radio" aria-checked={on} className={on ? 'on' : ''} onClick={() => side(f.id, s)}>
                  {s === 'front' ? 'Front' : s === 'back' ? 'Back' : 'Hidden'}
                </button>
              );
            })}
          </span>
          <button type="button" className="icon-btn fs-x" aria-label={`Remove ${f.name}`} data-tip="Remove" onClick={() => onChange({ ...cfg, fields: cfg.fields.filter((x) => x.id !== f.id), front: cfg.front.filter((x) => x !== f.id), back: cfg.back.filter((x) => x !== f.id) })}>
            <UiIcon name="close" size={14} />
          </button>
        </div>
      ))}
      {cfg.fields.length < 12 && (
        <button type="button" className="btn small-btn" onClick={() => onChange({ ...cfg, fields: [...cfg.fields, { id: 'f' + newId().slice(0, 6), name: 'New field', type: 'text' }] })}>
          + Add a field
        </button>
      )}
      <span className="hint">Hidden fields stay in the set, but don’t show on the cards.</span>
      <Asks cfg={cfg} onChange={onChange} cards={cards} />
      <div className="fs-panel-head">
        <b>Card style</b>
      </div>
      <div className="fs-styles" role="radiogroup" aria-label="Card style">
        {STYLES.map((s) => (
          <button key={s.k} type="button" role="radio" aria-checked={cfg.look.style === s.k} className={'fs-style' + (cfg.look.style === s.k ? ' on' : '')} onClick={() => look({ style: s.k })}>
            <span className="fs-style-c" ref={(el) => { if (el) el.inert = true; }}><FlashCard cfg={{ ...cfg, look: { ...cfg.look, style: s.k, size: 's' } }} card={demo} flipped={false} /></span>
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

