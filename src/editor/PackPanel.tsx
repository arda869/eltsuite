import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { JSONContent } from '@tiptap/react';
import type { ElementProps } from './elementKinds';
import { PCheck, PField, PFold, PHint, PNotes, PRich, PRow, PRows, PSeg, PSelect } from './ElementPanel';
import { RichAttrField, RichListField, RichWordField } from './RichAttrField';
import { keepRichWords, withRichWords } from './richWords';
import { PanePicture } from './PanePicture';
import { useImageSrc } from './PackNode';
import { useEditorClass } from './context';
import { PIC_SIZES } from './Picture';
import { usePackWriting } from './packWriting';
import { speak } from '../lib/media';
import { layoutCrossword, newPackData, tokenise, type PackKind } from '../lib/pack';
import { layoutSnake } from '../lib/snake';
import { pairedCrosswordFromWords } from '../communicative/TeamGameSettings';

/* eslint-disable @typescript-eslint/no-explicit-any */
// The settings of the practice items that share one node (Speaking prompt, Dictation, Odd one out…). The task
// shows only what learners see; everything a teacher writes for one is here, from the pane's own parts.
type Data = Record<string, any>;
type Rich = Record<string, JSONContent> | null;
type Form = { d: Data; set: (p: Data) => void; setR: (p: Data, richWords: Rich) => void; attrs: Record<string, unknown>; update: (p: Record<string, unknown>) => void };
const LETTERS = 'ABCDEFGHIJKLMNOP';
const ACCENTS = [['RP', 'British'], ['GA', 'American']] as const;
const said = (a: unknown) => (a === 'GA' ? 'GA' : 'RP') as 'RP' | 'GA';

/** One line of a list learners read: its words in the card editor, their marks kept by the words themselves. */
function Line({ f, list, items, i, also = [], label, placeholder, put }: { f: Form; list: string; items: string[]; i: number; also?: string[]; label: string; placeholder: string; put: (items: string[], richWords: Rich) => void }) {
  return (
    <RichWordField attrs={f.attrs} list={list} text={items[i]} others={[...items.filter((_, k) => k !== i), ...also]} className="el-field-box" label={label} placeholder={placeholder}
      set={(words, richWords) => put(items.map((x, k) => (k === i ? words : x)), richWords)}
      onKey={(e) => {
        if (e.key !== 'Enter' || e.shiftKey) return false;
        e.preventDefault();
        put([...items.slice(0, i + 1), '', ...items.slice(i + 1)], (f.attrs.richWords as Rich) ?? null);
        return true;
      }} />
  );
}

/** A list of lines learners read: sentences to put in order, questions on a card. */
export function LineRows({ f, label, list, items, also = [], name, add, placeholder, numbered = true, min = 0, put }: { f: Form; label: string; list: string; items: string[]; also?: string[]; name: string; add: string; placeholder: string; numbered?: boolean; min?: number; put: (items: string[], richWords: Rich) => void }) {
  return (
    <PRows label={label} add={add} onAdd={() => put([...items, ''], (f.attrs.richWords as Rich) ?? null)}>
      {items.map((_, i) => (
        <PRow key={i} n={numbered ? i + 1 : undefined} name={name} fixed={items.length <= min} onRemove={() => { const next = items.filter((_, k) => k !== i); put(next, keepRichWords(f.attrs, list, [...next, ...also])); }}>
          <Line f={f} list={list} items={items} i={i} also={also} label={`${name[0].toUpperCase()}${name.slice(1)} ${i + 1}`} placeholder={placeholder} put={put} />
        </PRow>
      ))}
    </PRows>
  );
}

/** A few words in one box, separated by commas. It keeps what was typed until the box is left. */
function Several({ label, value, set, placeholder }: { label: string; value: string[]; set: (v: string[]) => void; placeholder: string }) {
  const [t, setT] = useState(value.join(', '));
  const typing = useRef(false);
  useEffect(() => { if (!typing.current) setT(value.join(', ')); }, [value]);
  return <input aria-label={label} value={t} placeholder={placeholder} onFocus={() => { typing.current = true; }} onChange={(e) => { setT(e.target.value); set(e.target.value.split(/[|,]/).map((x) => x.trim()).filter(Boolean)); }} onBlur={() => { typing.current = false; setT(value.join(', ')); }} />;
}

/** Answers that count as right: one a row, so an answer may have a comma of its own. */
function AnswerRows({ label, value, set, placeholder }: { label: string; value: string[]; set: (v: string[]) => void; placeholder: string }) {
  const rows = value.length ? value : [''];
  return (
    <PRows label={label} add="Add another answer" onAdd={() => set([...rows, ''])}>
      {rows.map((v, i) => (
        <PRow key={i} name="answer" onRemove={rows.length > 1 ? () => set(rows.filter((_, k) => k !== i)) : undefined}>
          <input aria-label={i ? `Another answer ${i + 1}` : label} value={v} placeholder={i ? 'Also right' : placeholder} onChange={(e) => set(rows.map((x, k) => (k === i ? e.target.value : x)))} />
        </PRow>
      ))}
    </PRows>
  );
}

function Speaking(f: Form) {
  const { d, set, setR } = f;
  const images: string[] = d.images ?? [];
  const put = (i: number, v: string) => set({ images: [0, 1].map((k) => (k === i ? v : images[k] ?? '')).filter(Boolean) });
  return (
    <>
      <PRich label="What to talk about" name="speaking prompt" field="prompt" text={d.prompt ?? ''} attrs={f.attrs} update={f.update} placeholder="Compare the two photos and say why people choose these holidays." set={(words, richWords) => setR({ prompt: words }, richWords)} />
      <div className="el-field">
        <span className="el-label" aria-hidden="true">Photos</span>
        <span className="el-pics">
          {images.map((src, i) => <PanePicture key={i} value={src} label={`Photo ${i + 1}`} add="Add a photo" onChange={(v) => put(i, v)} />)}
          {images.length < 2 && <PanePicture key="new" value="" label="Photo" add={images.length ? 'Add another' : 'Add a photo'} onChange={(v) => put(images.length, v)} />}
        </span>
      </div>
      {images.length > 0 && <PSelect label="Photo size" value={(d.imageSize ?? 'full') as string} options={PIC_SIZES.map((o) => [o.k, o.label] as const)} set={(v) => set({ imageSize: v })} />}
      <LineRows f={f} label="Questions on the card" list="q" items={d.questions ?? []} name="question" add="Add a question" placeholder="Which would you prefer? Why?" numbered={false} put={(v, r) => setR({ questions: v }, r)} />
      <PSelect label="Time to speak" value={Number(d.timer ?? 60)} options={[[30, '30 seconds'], [45, '45 seconds'], [60, '1 minute'], [90, '1½ minutes'], [120, '2 minutes'], [180, '3 minutes']]} set={(v) => set({ timer: v })} />
      <PCheck on={d.pairs !== false} set={(v) => set({ pairs: v })}>In pairs, one after the other</PCheck>
    </>
  );
}

function Dictation({ d, set }: Form) {
  return (
    <>
      <PField area rows={3} label="What they hear and type" aria="The sentence learners will hear and type." value={d.sentence ?? ''} set={(v) => set({ sentence: v })} placeholder="The river had already flooded twice that winter." />
      <button type="button" className="btn small-btn el-wide" disabled={!String(d.sentence ?? '').trim()} onClick={() => speak(d.sentence ?? '', said(d.accent))}>Listen to it</button>
      <PSeg label="Accent" value={said(d.accent)} options={ACCENTS} set={(v) => set({ accent: v })} />
      <PSeg label="Times they can listen" value={String(d.replays ?? 2)} options={[['1', '1'], ['2', '2'], ['3', '3'], ['5', '5'], ['99', 'No limit']]} set={(v) => set({ replays: Number(v) })} />
    </>
  );
}

const bare = (w: string) => w.replace(/^[“"‘'(]+|[.,!?;:…”"’')]+$/g, '');
/** Which of these words is wrong: the sentence itself, to press. Two next to each other are one mistake. */
function WrongWords({ sentence, wrong, set }: { sentence: string; wrong: string; set: (v: string) => void }) {
  const toks = sentence.trim().split(/\s+/).filter(Boolean), want = wrong.trim().split(/\s+/).filter(Boolean).map((w) => bare(w).toLowerCase());
  const from = want.length ? toks.findIndex((_, i) => want.every((w, k) => bare(toks[i + k] ?? '').toLowerCase() === w)) : -1;
  const to = from < 0 ? -1 : from + want.length - 1;
  const press = (i: number) => {
    let a = from, b = to;
    if (from < 0 || i < from - 1 || i > to + 1) { a = i; b = i; }
    else if (i === from - 1) a = i;
    else if (i === to + 1) b = i;
    else if (from === to) { set(''); return; }
    else if (i === from) a = from + 1;
    else b = i - 1;
    set(toks.slice(a, b + 1).map((w, k, all) => (k === all.length - 1 ? bare(w) : w)).join(' '));
  };
  return (
    <div className="el-field">
      <span className="el-label">Press the word that is wrong</span>
      <span className="el-words" role="group" aria-label="The mistake">
        {toks.map((w, i) => <button key={i} type="button" className={i >= from && i <= to && from >= 0 ? 'on' : ''} aria-pressed={i >= from && i <= to && from >= 0} onClick={() => press(i)}>{w}</button>)}
      </span>
    </div>
  );
}

function Fix(f: Form) {
  const { d, set, setR } = f;
  return (
    <>
      <PRich label="The sentence with a mistake" field="sentence" text={d.sentence ?? ''} attrs={f.attrs} update={f.update} placeholder="She have been to Paris twice." set={(words, r) => setR({ sentence: words }, r)} />
      {String(d.sentence ?? '').trim() && <WrongWords sentence={String(d.sentence)} wrong={String(d.wrong ?? '')} set={(v) => set({ wrong: v })} />}
      <AnswerRows label="What it should be" value={d.fixes ?? []} set={(v) => set({ fixes: v })} placeholder="has" />
    </>
  );
}

function Categorise(f: Form) {
  const { d, set, setR, attrs } = f;
  const cats: { name: string; items: string[] }[] = d.cats ?? [];
  const put = (i: number, p: Data, r: Rich) => setR({ cats: cats.map((c, k) => (k === i ? { ...c, ...p } : c)) }, r);
  return (
    <PRows label="Columns and their words" add="Add a column" onAdd={() => set({ cats: [...cats, { name: '', items: [] }] })}>
      {cats.map((c, i) => (
        <PRow key={i} name="column" fixed={cats.length <= 2} onRemove={() => { const next = cats.filter((_, k) => k !== i); setR({ cats: next }, keepRichWords({ richWords: keepRichWords(attrs, 'cat', next.map((x) => x.name)) }, 'item', next.flatMap((x) => x.items ?? []))); }}>
          <span className="el-pair">
            <RichWordField attrs={attrs} list="cat" text={c.name} others={cats.filter((_, k) => k !== i).map((x) => x.name)} className="el-field-box is-name" label="Column name" placeholder="Column name" set={(w, r) => put(i, { name: w }, r)} />
            <RichListField attrs={attrs} list="item" parts={c.items ?? []} others={cats.filter((_, k) => k !== i).flatMap((x) => x.items ?? [])} className="el-field-box" label="Words in this column" placeholder="apple, chair, idea" set={(v, r) => put(i, { items: v }, r)} />
          </span>
        </PRow>
      ))}
    </PRows>
  );
}

function Transform(f: Form) {
  const { d, set, setR, attrs, update } = f;
  const rich = (key: string, label: string, placeholder: string) => <PRich label={label} field={key} text={String(d[key] ?? '')} attrs={attrs} update={update} placeholder={placeholder} set={(w, r) => setR({ [key]: w }, r)} />;
  const num = (v: string) => Math.max(0, Math.min(20, parseInt(v, 10) || 0)) || null;
  return (
    <>
      {rich('first', 'First sentence', 'This is my first time in Hong Kong.')}
      <PField label="Key word" value={d.keyWord ?? ''} set={(v) => set({ keyWord: v.toUpperCase() })} placeholder="NEVER" />
      {rich('before', 'Second sentence, before the gap', 'I')}
      <AnswerRows label="What goes in the gap" value={d.answers ?? []} set={(v) => set({ answers: v })} placeholder="have never been" />
      {rich('after', 'After the gap', 'to Hong Kong before.')}
      <div className="el-field">
        <span className="el-label">Number of words</span>
        <span className="el-range"><input inputMode="numeric" aria-label="Fewest words" value={d.min ?? ''} onChange={(e) => set({ min: num(e.target.value) })} />to<input inputMode="numeric" aria-label="Most words" value={d.max ?? ''} onChange={(e) => set({ max: num(e.target.value) })} /></span>
      </div>
    </>
  );
}

function Odd(f: Form) {
  const { d, set, setR } = f;
  const ws: string[] = d.words ?? [];
  return (
    <>
      <PRows label="Words, and the one that doesn’t belong" add="Add a word" onAdd={() => set({ words: [...ws, ''] })}>
        {ws.map((_, i) => (
          <PRow key={i} name="word" fixed={ws.length <= 3} onRemove={() => { const next = ws.filter((_, k) => k !== i); setR({ words: next, odd: d.odd === i ? next.length - 1 : d.odd > i ? d.odd - 1 : d.odd }, keepRichWords(f.attrs, 'word', next)); }}>
            <span className="el-pick">
              <input type="radio" name="odd-one" tabIndex={-1} aria-label={`Word ${i + 1} is the odd one out`} data-tip="This is the odd one out" checked={d.odd === i} onChange={() => set({ odd: i })} />
              <Line f={f} list="word" items={ws} i={i} label={`Word ${i + 1}`} placeholder={`Word ${i + 1}`} put={(v, r) => setR({ words: v }, r)} />
            </span>
          </PRow>
        ))}
      </PRows>
      <PCheck on={!!d.reason} tip="You read it. It isn’t marked." set={(v) => set({ reason: v })}>Ask learners why</PCheck>
    </>
  );
}

function Matching(f: Form) {
  const { d, set, setR, attrs, update } = f;
  const opts: string[] = d.options ?? [], names: string[] = d.names ?? [];
  const st: { text: string; answer: number }[] = d.statements ?? [];
  return (
    <>
      <PRows label="Texts or people" add="Add a text or person" full={opts.length >= 10} onAdd={() => set({ options: [...opts, LETTERS[opts.length]], names: [...names, ''] })}>
        {opts.map((o, i) => (
          <PRow key={i} n={o} name="text" fixed={opts.length <= 2 || i < opts.length - 1} onRemove={i === opts.length - 1 ? () => setR({ options: opts.slice(0, -1), names: names.slice(0, opts.length - 1) }, withRichWords(attrs, `names.${opts.length - 1}`, null)) : undefined}>
            <RichAttrField attrs={attrs} field={`names.${i}`} text={names[i] ?? ''} update={update} className="el-field-box" label={`Name for ${o}`} placeholder="Name, if it has one" set={(w, r) => setR({ names: opts.map((_, k) => (k === i ? w : names[k] ?? '')) }, r)} />
          </PRow>
        ))}
      </PRows>
      <PRows label="Statements and their answers" add="Add a statement" onAdd={() => set({ statements: [...st, { text: '', answer: 0 }] })}>
        {st.map((s, i) => (
          <PRow key={i} n={i + 1} name="statement" fixed={st.length <= 1} onRemove={() => { const next = st.filter((_, k) => k !== i); setR({ statements: next }, keepRichWords(attrs, 'st', next.map((x) => x.text))); }}>
            <span className="el-pair">
              <RichWordField attrs={attrs} list="st" text={s.text} others={st.filter((_, k) => k !== i).map((x) => x.text)} className="el-field-box" label={`Statement ${i + 1}`} placeholder="Who has lived abroad?" set={(w, r) => setR({ statements: st.map((x, k) => (k === i ? { ...x, text: w } : x)) }, r)} />
              <span className="el-letters" role="radiogroup" aria-label={`Answer to statement ${i + 1}`}>{opts.map((o, k) => <button key={k} type="button" role="radio" tabIndex={-1} aria-checked={s.answer === k} className={s.answer === k ? 'on' : ''} onClick={() => set({ statements: st.map((x, n) => (n === i ? { ...x, answer: k } : x)) })}>{o}</button>)}</span>
            </span>
          </PRow>
        ))}
      </PRows>
    </>
  );
}

function Pairs({ d, set }: Form) {
  const items: { say: string; options: string[] }[] = d.items ?? [];
  const put = (i: number, p: Data) => set({ items: items.map((x, k) => (k === i ? { ...x, ...p } : x)) });
  return (
    <>
      <PRows label="Words that sound alike, and the one they hear" add="Add a pair" onAdd={() => set({ items: [...items, { say: '', options: [] }] })}>
        {items.map((it, i) => (
          <PRow key={i} n={i + 1} name="pair" fixed={items.length <= 1} onRemove={() => set({ items: items.filter((_, k) => k !== i) })}>
            <span className="el-pair">
              <Several label={`Pair ${i + 1}`} value={it.options ?? []} placeholder="ship, sheep" set={(v) => put(i, { options: v, say: v.includes(it.say) ? it.say : v[0] ?? '' })} />
              {(it.options ?? []).length > 0 && <span className="el-letters" role="radiogroup" aria-label={`The word they hear in pair ${i + 1}`}>{it.options.map((o, k) => <button key={k} type="button" role="radio" tabIndex={-1} aria-checked={it.say === o} className={it.say === o ? 'on' : ''} onClick={() => { put(i, { say: o }); speak(o, said(d.accent)); }}>{o}</button>)}</span>}
            </span>
          </PRow>
        ))}
      </PRows>
      <PSeg label="Accent" value={said(d.accent)} options={ACCENTS} set={(v) => set({ accent: v })} />
    </>
  );
}

function LabelPicture(f: Form) {
  const { d, set, setR, attrs } = f;
  const { classId } = useEditorClass();
  const url = useImageSrc(classId, d.image ?? '');
  const pts: { x: number; y: number; label: string }[] = d.points ?? [], extras: string[] = d.extras ?? [];
  const add = (e: React.MouseEvent) => {
    const r = e.currentTarget.getBoundingClientRect(), at = (v: number, all: number) => Math.round((v / all) * 1000) / 10;
    set({ points: [...pts, { x: at(e.clientX - r.left, r.width), y: at(e.clientY - r.top, r.height), label: '' }] });
  };
  return (
    <>
      <div className="el-field">
        <span className="el-label" aria-hidden="true">{url ? 'Press the picture where a label goes' : 'Picture'}</span>
        {url && <span className="el-map" onClick={add}><img src={url} alt="" draggable={false} />{pts.map((p, i) => <b key={i} style={{ left: `${p.x}%`, top: `${p.y}%` }}>{i + 1}</b>)}</span>}
        <PanePicture value={d.image ?? ''} plain label="Picture" add="Add a picture" onChange={(v) => set({ image: v })} />
      </div>
      {pts.length > 0 && (
        <PRows label="Labels">
          {pts.map((p, i) => (
            <PRow key={i} n={i + 1} name="label" onRemove={() => { const next = pts.filter((_, k) => k !== i); setR({ points: next }, keepRichWords(attrs, 'label', [...next.map((q) => q.label), ...extras])); }}>
              <RichWordField attrs={attrs} list="label" text={p.label} others={[...pts.filter((_, k) => k !== i).map((q) => q.label), ...extras]} className="el-field-box" label={`Label for point ${i + 1}`} placeholder="What it is" set={(w, r) => setR({ points: pts.map((q, k) => (k === i ? { ...q, label: w } : q)) }, r)} />
            </PRow>
          ))}
        </PRows>
      )}
      {url && <div className="el-field"><span className="el-label" aria-hidden="true">Extra labels that belong nowhere</span><RichListField attrs={attrs} list="label" parts={extras} others={pts.map((q) => q.label)} className="el-field-box" label="Extra labels" placeholder="chimney, gate" set={(v, r) => setR({ extras: v }, r)} /></div>}
      {url && <PSelect label="Picture size" value={(d.imageSize ?? 'l') as string} options={PIC_SIZES.map((o) => [o.k, o.label] as const)} set={(v) => set({ imageSize: v })} />}
    </>
  );
}

/** Words with a clue each: crosswords, word searches and word snakes. */
function WordsAndClues({ d, set, kind }: Form & { kind: PackKind }) {
  const words: { word: string; clue: string }[] = d.words ?? [];
  const put = (i: number, p: Data) => set({ words: words.map((x, k) => (k === i ? { ...x, ...p } : x)) });
  const placed = kind === 'crossword' ? layoutCrossword(words).placed.length : kind === 'snake' ? layoutSnake(words, d.decoys ?? '', 'preview').placed.length : 0;
  const written = words.filter((w) => w.word.trim()).length;
  return (
    <>
      <PRows label="Words and clues" add="Add a word" onAdd={() => set({ words: [...words, { word: '', clue: '' }] })}>
        {words.map((w, i) => (
          <PRow key={i} name="word" fixed={words.length <= 1} onRemove={() => set({ words: words.filter((_, k) => k !== i) })}>
            <span className="el-pair">
              <input value={w.word} placeholder="Word" aria-label="Word" onChange={(e) => put(i, { word: e.target.value })} />
              <input value={w.clue} placeholder={kind === 'snake' ? 'Clue, if you like' : 'Clue'} aria-label="Clue" onChange={(e) => put(i, { clue: e.target.value })} />
            </span>
          </PRow>
        ))}
      </PRows>
      {kind === 'crossword' && placed < written && written > 1 && <PHint>{written - placed === 1 ? 'One word doesn’t cross any other, so it is left out.' : `${written - placed} words don’t cross any other, so they are left out.`}</PHint>}
      {kind === 'snake' && <PField label="Other words to hide them among" value={d.decoys ?? ''} set={(v) => set({ decoys: v })} placeholder="hello, book, name" />}
    </>
  );
}

/** Gapped text: its words are typed in the task (PackText.tsx); a sentence chosen there becomes a gap. */
function Gapped(f: Form) {
  const { d, setR, attrs } = f;
  const writing = usePackWriting(String(attrs.id ?? ''));
  const removed: string[] = d.removed ?? [], extras: string[] = d.extras ?? [], text = String(d.text ?? '');
  const rows = removed.map((s, i) => ({ s, i })).filter(({ i }) => text.includes(`{{${i + 1}}}`));
  return (
    <>
      <button type="button" className={'btn small-btn el-wide' + (writing?.ready ? ' primary' : '')} disabled={!writing?.ready} onClick={() => writing?.act()}>Take this sentence out</button>
      {!writing?.ready && <PHint>{rows.length ? 'Select another sentence in the text to make another gap.' : 'Select a sentence in the text first. It leaves a gap for learners to fill.'}</PHint>}
      {rows.length > 0 && (
        <PRows label="Taken out">
          {rows.map(({ s, i }) => (
            <PRow key={i} n={i + 1} name="gap" label={`Put sentence ${i + 1} back in the text`} onRemove={() => writing?.back(i)}>
              <RichWordField attrs={attrs} list="sent" text={s} others={[...removed.filter((_, k) => k !== i), ...extras]} className="el-field-box" label={`Sentence ${i + 1}`} placeholder="The sentence that goes here" set={(w, r) => setR({ removed: removed.map((x, k) => (k === i ? w : x)) }, r)} />
            </PRow>
          ))}
        </PRows>
      )}
      <LineRows f={f} label="Extra sentences that fit nowhere" list="sent" items={extras.length === 1 && !extras[0].trim() ? [] : extras} also={removed} name="sentence" add="Add an extra sentence" placeholder="A sentence that doesn’t fit" numbered={false} put={(v, r) => setR({ extras: v }, r)} />
    </>
  );
}

/** Highlight: the words learners find are marked in the text itself. */
function HighlightWords(f: Form) {
  const { d, set, setR, attrs, update } = f;
  const writing = usePackWriting(String(attrs.id ?? ''));
  const count = tokenise(String(d.text ?? '')).groups.length;
  return (
    <>
      <PRich label="What learners look for" name="instruction" field="instruction" text={d.instruction ?? ''} attrs={attrs} update={update} placeholder="Tap every verb in the past." set={(w, r) => setR({ instruction: w }, r)} />
      <button type="button" className={'btn small-btn el-wide' + (writing?.ready || writing?.marked ? ' primary' : '')} disabled={!writing?.ready && !writing?.marked} onClick={() => writing?.act()}>{writing?.marked ? 'Take the mark off' : 'Mark as right'}</button>
      <PHint>{count ? `${count} ${count === 1 ? 'is' : 'are'} marked. Select more words in the text to mark them.` : 'Select words in the text first. The words you mark are the right ones to tap.'}</PHint>
      <PSeg label="The text is" value={d.format === 'dialogue' ? 'dialogue' : 'text'} options={[['text', 'A text'], ['dialogue', 'A dialogue']]} set={(v) => set({ format: v })} />
      {d.format === 'dialogue' && <PHint>Start each line with a name and a colon, like this: “Anna: Hello.”</PHint>}
      <PCheck on={d.penalty !== false} set={(v) => set({ penalty: v })}>A wrong word loses a point</PCheck>
    </>
  );
}

const FORMS: Partial<Record<PackKind, (f: Form) => ReactNode>> = {
  speaking: (f) => <Speaking {...f} />,
  dictation: (f) => <Dictation {...f} />,
  gapped: (f) => <Gapped {...f} />,
  highlight: (f) => <HighlightWords {...f} />,
  fix: (f) => <Fix {...f} />,
  categorise: (f) => <Categorise {...f} />,
  transform: (f) => <Transform {...f} />,
  odd: (f) => <Odd {...f} />,
  matching: (f) => <Matching {...f} />,
  pairs: (f) => <Pairs {...f} />,
  label: (f) => <LabelPicture {...f} />,
  sentences: (f) => <LineRows f={f} label="In the right order" list="item" items={f.d.items ?? []} name="sentence" add="Add a sentence" placeholder="A sentence or paragraph" min={2} put={(v, r) => f.setR({ items: v }, r)} />,
  crossword: (f) => <WordsAndClues {...f} kind="crossword" />,
  wordsearch: (f) => <WordsAndClues {...f} kind="wordsearch" />,
  snake: (f) => <WordsAndClues {...f} kind="snake" />,
};

/** What an empty one says in the task, where learners will see it. */
export const PACK_EMPTY: Partial<Record<PackKind, (d: Data) => string>> = {
  speaking: (d) => (d.prompt || d.images?.length || d.questions?.some(Boolean) ? '' : 'Write what to talk about in the settings. Learners see it here, with a timer.'),
  dictation: (d) => (d.sentence?.trim() ? '' : 'Write the sentence in the settings. Learners hear it and type it here.'),
  fix: (d) => (d.sentence?.trim() ? '' : 'Write a sentence with a mistake in the settings. Learners find it here and put it right.'),
  categorise: (d) => (d.cats?.some((c: Data) => c.items?.length) ? '' : 'Write the words for each column in the settings. Learners sort them here.'),
  transform: (d) => (d.first?.trim() ? '' : 'Write the two sentences in the settings. Learners complete the second one here.'),
  odd: (d) => (d.words?.some((w: string) => w.trim()) ? '' : 'Write the words in the settings. Learners find the odd one out here.'),
  matching: (d) => (d.statements?.some((s: Data) => s.text?.trim()) ? '' : 'Write the statements in the settings. Learners match them here.'),
  label: (d) => (d.image ? '' : 'Add a picture in the settings. Learners label it here.'),
  sentences: (d) => (d.items?.some((s: string) => s.trim()) ? '' : 'Write the sentences in order in the settings. Learners see them mixed up here.'),
  crossword: (d) => (d.words?.some((w: Data) => w.word?.trim()) ? '' : 'Write the words and clues in the settings. The crossword appears here.'),
  wordsearch: (d) => (d.words?.some((w: Data) => w.word?.trim()) ? '' : 'Write the words and clues in the settings. The word search appears here.'),
};

/** Whether it is marked, and how: an example, no correct answer. */
export function PMarking({ attrs, update, now = 'Marked' }: { attrs: Record<string, unknown>; update: (p: Record<string, unknown>) => void; now?: string }) {
  return (
    <PFold title="Marking" now={attrs.example ? 'An example' : attrs.noCorrectAnswer ? 'Not marked' : now}>
      <PCheck on={!!attrs.example} tip="Learners see the answer, and it isn’t marked" set={(v) => update({ example: v })}>Example, with its answer</PCheck>
      <PCheck on={!!attrs.noCorrectAnswer} tip="Collect answers without marking them right or wrong" set={(v) => update({ noCorrectAnswer: v })}>No correct answer</PCheck>
    </PFold>
  );
}
export function PNotesFold({ attrs, update }: { attrs: Record<string, unknown>; update: (p: Record<string, unknown>) => void }) {
  const has = [attrs.hint && 'Hint', attrs.feedback && 'Feedback'].filter(Boolean).join(', ');
  return <PFold title="Hint and feedback" now={has || 'None'}><PNotes attrs={attrs} update={update} /></PFold>;
}

export function PackForm({ attrs, update }: { attrs: Record<string, unknown>; update: (p: Record<string, unknown>) => void }) {
  const kind = attrs.kind as PackKind;
  const d: Data = (attrs.data as Data) ?? newPackData(kind);
  const f: Form = { d, attrs, update, set: (p) => update({ data: { ...d, ...p } }), setR: (p, richWords) => update({ data: { ...d, ...p }, richWords }) };
  return <section className="el-sec"><div className="el-sec-body">{FORMS[kind]?.(f)}</div></section>;
}

/** The paired option of a crossword: the same words as a Paired crossword activity, added under this one.
 * Offered where activities can be added, and not inside another activity. */
function pairedAt({ editor, node, pos }: Pick<ElementProps, 'editor' | 'node' | 'pos'>) {
  if (node.attrs.kind !== 'crossword' || !editor.schema.nodes.communicativeActivity) return null;
  const at = editor.state.doc.resolve(pos);
  for (let depth = at.depth; depth > 0; depth--) if (at.node(depth).type.name === 'communicativeActivity') return null;
  return pos + node.nodeSize;
}

export function PackPanel({ editor, node, pos, update }: ElementProps) {
  const under = pairedAt({ editor, node, pos });
  return (
    <>
      <PackForm attrs={node.attrs} update={update} />
      {under !== null && <section className="el-sec"><div className="el-sec-body">
        <button type="button" className="btn small-btn el-wide" onClick={() => editor.chain().focus().insertContentAt(under, [pairedCrosswordFromWords((node.attrs.data as Data)?.words ?? []), { type: 'paragraph' }]).run()}>Make a paired crossword</button>
        <PHint>It goes under this one. Learner A gets the words across and Learner B the words down.</PHint>
      </div></section>}
      {node.attrs.kind !== 'speaking' && <><PNotesFold attrs={node.attrs} update={update} /><PMarking attrs={node.attrs} update={update} /></>}
    </>
  );
}
