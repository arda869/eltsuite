import { RichAttrField, RichListField, RichWordField } from './RichAttrField';
import { keepRichWords, withRichWords } from './richWords';
import type { JSONContent } from '@tiptap/react';
import {isActivityPicture,resolveActivityPicture} from '../communicative/privatePictures';
import { NSelect, Select } from '../components/Select';
import { tell } from '../lib/ask';
import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { newId } from '../lib/tasks';
import { layoutSnake } from '../lib/snake';
import { layoutCrossword, newPackData, PACK_LABELS, tokenise, type PackKind } from '../lib/pack';
import { audioUrl as mediaUrl, saveImage, speak } from '../lib/media';
import { useAuth } from '../lib/auth';
import { auth } from '../lib/firebase';
import { archiveAdd, mediaIn, resourceFolderForClass, type ArchiveItem } from '../lib/archive';
import { ArchivePicker, PIC_SIZES, type PicSize } from './Picture';
import { isLearnerEmail } from '../lib/learners';
import { useNotebook } from '../lib/notebook';
import { useEditorClass } from './context';
import { PIC_QUALITY, shrinkPicture as shrink, type PicQuality } from '../lib/picturePrepare';
import { pairedCrosswordFromWords } from '../communicative/TeamGameSettings';
import { registerElement } from './elementKinds';
import { ElementPanel, PNotes } from './ElementPanel';
import { withRest } from './AtRest';
export { PIC_QUALITY, preparePicture } from '../lib/picturePrepare';
export type { PicQuality } from '../lib/picturePrepare';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Data = Record<string, any>;
const LETTERS = 'ABCDEFGHIJKLMNOP';

// Pictures: a web address, or "media:<id>" for a picture uploaded to the class.
export function useImageSrc(classId: string, src: string) {
  const [url, setUrl] = useState(src.startsWith('media:') || isActivityPicture(src) ? '' : src);
  useEffect(() => {
    if (!src.startsWith('media:') && !isActivityPicture(src)) {
      setUrl(src);
      return;
    }
    // A learner's class can be briefly unavailable while a proxy view restores on reload.
    // Wait for it before resolving a class-owned picture, rather than constructing an
    // invalid Firestore path and taking down the whole lesson.
    setUrl('');
    if (!classId) return;
    let active = true;
    (isActivityPicture(src)?resolveActivityPicture(classId,src):mediaUrl(classId, src.slice(6))).then((value) => {
      if (active) setUrl(value);
    }).catch(() => {
      if (active) setUrl('');
    });
    return () => { active = false; };
  }, [classId, src]);
  return url;
}

// Picture quality when uploading: smaller files take less space in the resources library.
// Shrinks a picture and stores it with the class: "media:<id>", its size and a small preview.
export async function uploadPictureFull(classId: string, file: Blob, quality: PicQuality = 'standard') {
  const bmp = await createImageBitmap(file);
  const p = PIC_QUALITY.find((x) => x.k === quality) ?? PIC_QUALITY[1];
  const { blob } = await shrink(bmp, p.max[0], p.max[1], p.q, p.limit);
  const thumb = await shrink(bmp, 240, 180, 0.7, 24);
  const preview = await new Promise<string>((res) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.readAsDataURL(thumb.blob);
  });
  return { src: 'media:' + (await saveImage(classId, blob)), size: blob.size, thumb: preview };
}
// Every picture a teacher uploads also goes into their resources library, to use again anywhere.
// Sizes in the archive are the space the picture takes as stored (a third more than the file).
export async function uploadPicture(classId: string, file: File | Blob, quality: PicQuality = 'standard', name?: string, folder = '', designerId?: string) {
  const r = await uploadPictureFull(classId, file, quality);
  const u = auth.currentUser;
  if (u && !isLearnerEmail(u.email)) {
    const destination = await resourceFolderForClass(u.uid,classId,folder);
    await archiveAdd(u.uid, {
      kind: 'image',
      name: (name ?? (file instanceof File ? file.name : '')).replace(/\.[a-z0-9]+$/i, '').trim() || 'Picture',
      folder: destination,
      tags: [],
      size: Math.round((r.size * 4) / 3),
      home: { classId, mediaId: r.src.slice(6) },
      thumb: r.thumb,
      ...(designerId ? { designerId } : {}),
    }).catch(() => {});
  }
  return r.src;
}

// A picture for a question: uploaded, chosen from the teacher's resources, or a web address. With
// size, the teacher also chooses how big it shows (on screen and on paper).
export function PictureField({ value, onChange, label = 'Picture', size, onSize, savePicture, pickPicture }: { value: string; onChange: (v: string) => void; label?: string; size?: PicSize; onSize?: (s: PicSize) => void; savePicture?: (file:File)=>Promise<string>; pickPicture?: (item:ArchiveItem)=>Promise<string> }) {
  const { classId } = useEditorClass();
  const { user } = useAuth();
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState('');
  const [library, setLibrary] = useState(false);
  const fromLibrary = async (items: ArchiveItem[]) => {
    const it = items[0];
    if (!it || !user) return;
    setBusy('Adding…');
    try {
      if (pickPicture) onChange(await pickPicture(it));
      else if (it.link) onChange(it.link);
      else if (classId) onChange('media:' + (await mediaIn(user.uid, it, classId)));
      setLibrary(false);
    } catch {
      void tell('We couldn’t add that picture. Try another one, or upload it again.');
    } finally {
      setBusy('');
    }
  };
  return (
    <span className="pq-pic-wrap">
      <span className="pq-pic">
        <span className="pq-lab">{label}</span>
        {/* Teachers never type a picture address: upload, paste, drop or pick from their resources. */}
        <span className={'pq-pic-state' + (value ? ' has' : '')} aria-live="polite">{value ? 'Picture added' : 'No picture yet'}</span>
        <button type="button" className="btn small-btn" disabled={!!busy || !classId} onClick={() => file.current?.click()}>
          {busy === 'Uploading…' ? busy : 'Upload'}
        </button>
        <button type="button" className={'btn small-btn' + (library ? ' on' : '')} disabled={!!busy || !classId || !user} aria-expanded={library} onClick={() => setLibrary((v) => !v)}>
          {busy === 'Adding…' ? busy : 'From My Files'}
        </button>
        {value && (
          <button type="button" className="icon-btn" aria-label="Remove picture" onClick={() => onChange('')}>
            ×
          </button>
        )}
      </span>
      {onSize && (
        <span className="pq-pic-size" role="radiogroup" aria-label={`${label} size`}>
          <span className="pq-lab">Size</span>
          {PIC_SIZES.map((o) => (
            <button key={o.k} type="button" role="radio" aria-checked={(size ?? 'l') === o.k} className={(size ?? 'l') === o.k ? 'on' : ''} onClick={() => onSize(o.k)}>
              {o.label}
            </button>
          ))}
        </span>
      )}
      {library && (
        <span className="pq-pic-library">
          <ArchivePicker uid={user?.uid} kind="image" onPick={(items) => void fromLibrary(items)} busy={!!busy} />
        </span>
      )}
      <input
        ref={file}
        type="file"
        accept="image/*"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          setBusy('Uploading…');
          try {
            onChange(await (savePicture?savePicture(f):uploadPicture(classId, f)));
          } catch {
            void tell('We couldn’t add the picture. Try a smaller one.');
          } finally {
            setBusy('');
          }
        }}
      />
    </span>
  );
}

// A list of text lines with add and remove.
type Rich = Record<string, JSONContent> | null;
// rich: each line in the card editor, its marks kept by its own words (list: their richWords name; also:
// the same list's lines typed elsewhere, such as a gapped text's extra sentences).
type RichLines = { attrs: Record<string, unknown>; list: string; also?: string[]; set: (v: string[], richWords: Rich) => void };
function Lines({ items, onChange, placeholder, numbered, min = 1, rich }: { items: string[]; onChange: (v: string[]) => void; placeholder: string; numbered?: (i: number) => string; min?: number; rich?: RichLines }) {
  const also = rich?.also ?? [];
  const remove = (i: number) => {
    const next = items.filter((_, k) => k !== i);
    if (rich) rich.set(next, keepRichWords(rich.attrs, rich.list, [...next, ...also]));
    else onChange(next);
  };
  return (
    <div className="pq-lines">
      {items.map((x, i) => (
        <span key={i} className="pq-line">
          {numbered && <span className="pq-n">{numbered(i)}</span>}
          {rich ? (
            <RichWordField attrs={rich.attrs} list={rich.list} text={x} others={[...items.filter((_, k) => k !== i), ...also]} className="el-field-box pq-line-in" label={placeholder} placeholder={placeholder}
              set={(words, richWords) => rich.set(items.map((y, k) => (k === i ? words : y)), richWords)}
              onKey={(e) => {
                if (e.key !== 'Enter' || e.shiftKey) return false;
                e.preventDefault();
                rich.set([...items.slice(0, i + 1), '', ...items.slice(i + 1)], (rich.attrs.richWords as Rich) ?? null);
                return true;
              }} />
          ) : <input aria-label={placeholder}
            value={x}
            placeholder={placeholder}
            onChange={(e) => onChange(items.map((y, k) => (k === i ? e.target.value : y)))}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter') {
                e.preventDefault();
                onChange([...items.slice(0, i + 1), '', ...items.slice(i + 1)]);
              }
            }}
          />}
          <button type="button" className="icon-btn" aria-label="Remove" disabled={items.length <= min} onClick={() => remove(i)}>
            ×
          </button>
        </span>
      ))}
      <button type="button" className="btn link small" style={{ alignSelf: 'flex-start' }} onClick={() => onChange([...items, ''])}>
        + Add
      </button>
    </div>
  );
}

function PipeField({ value, onChange, placeholder }: { value: string[]; onChange: (v: string[]) => void; placeholder: string }) {
  const [t, setT] = useState(value.join(' | '));
  return <input aria-label={placeholder} value={t} placeholder={placeholder} onChange={(e) => setT(e.target.value)} onBlur={() => onChange(t.split('|').map((x) => x.trim()).filter(Boolean))} onKeyDown={(e) => e.stopPropagation()} />;
}

function LabelPoints({ d, set, attrs, setR }: { d: Data; set: (p: Data) => void; attrs: Record<string, unknown>; setR: (p: Data, richWords: Rich) => void }) {
  const { classId } = useEditorClass();
  const url = useImageSrc(classId, d.image ?? '');
  const pts: { x: number; y: number; label: string }[] = d.points ?? [];
  const extras: string[] = d.extras ?? [];
  return (
    <>
      <PictureField value={d.image ?? ''} onChange={(v) => set({ image: v })} size={d.imageSize} onSize={(k) => set({ imageSize: k })} />
      {url ? (
        <div
          className="pq-label-img"
          onClick={(e) => {
            const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
            const x = Math.round(((e.clientX - r.left) / r.width) * 1000) / 10;
            const y = Math.round(((e.clientY - r.top) / r.height) * 1000) / 10;
            set({ points: [...pts, { x, y, label: '' }] });
          }}
        >
          <img src={url} alt="" draggable={false} />
          {pts.map((p, i) => (
            <span key={i} className="pq-dot" style={{ left: `${p.x}%`, top: `${p.y}%` }}>
              {i + 1}
            </span>
          ))}
        </div>
      ) : (
        <span className="hint">Add a picture, then click on it to place each label point.</span>
      )}
      {pts.length > 0 && (
        <div className="pq-lines">
          {pts.map((p, i) => (
            <span key={i} className="pq-line">
              <span className="pq-n">{i + 1}</span>
              <RichWordField attrs={attrs} list="label" text={p.label} others={[...pts.filter((_, k) => k !== i).map((q) => q.label), ...extras]} className="el-field-box pq-line-in" label={`Label for point ${i + 1}`} placeholder="Label for this point"
                set={(words, richWords) => setR({ points: pts.map((q, k) => (k === i ? { ...q, label: words } : q)) }, richWords)} />
              <button type="button" className="icon-btn" aria-label="Remove point" onClick={() => { const next = pts.filter((_, k) => k !== i); setR({ points: next }, keepRichWords(attrs, 'label', [...next.map((q) => q.label), ...extras])); }}>
                ×
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="inline-field">
        Extra labels
        <RichListField attrs={attrs} list="label" parts={extras} others={pts.map((q) => q.label)} className="el-field-box pq-line-in" label="Extra labels" placeholder="Labels that belong nowhere, separated by commas" set={(v, richWords) => setR({ extras: v }, richWords)} />
      </div>
    </>
  );
}

function HighlightFields({d,set,attrs,update}:{d:Data;set:(p:Data)=>void;attrs:Record<string,unknown>;update:(p:Record<string,unknown>)=>void}){
 const input=useRef<HTMLTextAreaElement>(null),[selected,setSelected]=useState(false);const text=String(d.text??''),dialogue=d.format==='dialogue';const count=tokenise(text).groups.length;
 const selection=()=>{const el=input.current;setSelected(!!el&&el.selectionEnd>el.selectionStart&&!/[\r\n{}]/.test(el.value.slice(el.selectionStart,el.selectionEnd)));};
 return <><label className="inline-field">Format<Select label="Highlight format" value={dialogue?'dialogue':'text'} options={[{v:'text',label:'Text'},{v:'dialogue',label:'Dialogue script'}]} onChange={format=>set({format})}/></label><RichAttrField attrs={attrs} field="instruction" text={d.instruction??''} update={update} className="el-field-box pq-prompt-in" label="Instruction" placeholder="Highlight every past participle." set={(words,richWords)=>update({data:{...d,instruction:words},richWords})}/><textarea ref={input} aria-label="Text, with the answers in double curly brackets" className="pq-text" rows={dialogue?7:4} value={text} placeholder={dialogue?'Alex: Have you {{seen}} the film?\nSam: Yes, I have {{watched}} it twice.':'I have {{seen}} the film and she has {{read}} the book.'} onSelect={selection} onKeyDown={e=>e.stopPropagation()} onChange={e=>{set({text:e.target.value});setSelected(false);}}/><button type="button" className="btn small-btn" disabled={!selected} onMouseDown={e=>e.preventDefault()} onClick={()=>{const el=input.current;if(!el)return;const a=el.selectionStart,b=el.selectionEnd;set({text:text.slice(0,a)+'{{'+text.slice(a,b)+'}}'+text.slice(b)});setSelected(false);}}>Mark selected answer</button><span className="hint">Select a word or phrase above, then mark it as an answer. You can also put answers in {'{{ }}'}. {count} to find.{dialogue?' Write each speaker’s turn on a new line, starting with their name and a colon.':''}</span><label className="check-row"><input type="checkbox" checked={d.penalty!==false} onChange={()=>set({penalty:d.penalty===false})}/>Wrong selections cost a point</label></>;
}

function Editor({ kind, d, set, attrs, update }: { kind: PackKind; d: Data; set: (p: Data) => void; attrs: Record<string, unknown>; update: (p: Record<string, unknown>) => void }) {
  const { classId } = useEditorClass();
  // A field learners read, in the card editor: its words in the data, its marks in richWords.
  const setR = (p: Data, richWords: Rich) => update({ data: { ...d, ...p }, richWords });
  const field = (key: string, label: string, placeholder: string, className = 'pq-prompt-in') => (
    <RichAttrField attrs={attrs} field={key} text={String(d[key] ?? '')} update={update} className={'el-field-box ' + className} label={label} placeholder={placeholder} set={(words, richWords) => setR({ [key]: words }, richWords)} />
  );
  switch (kind) {
    case 'fix': {
      const ok = !d.wrong?.trim() || ` ${String(d.sentence ?? '').toLowerCase()} `.includes(` ${String(d.wrong).toLowerCase().trim()} `);
      return (
        <>
          {field('sentence', 'The sentence with a mistake', 'The sentence with a mistake, for example: She have been to Paris twice.')}
          <label className="inline-field">
            The mistake
            <input aria-label="The wrong word" value={d.wrong ?? ''} placeholder="have" onKeyDown={(e) => e.stopPropagation()} onChange={(e) => set({ wrong: e.target.value })} />
          </label>
          {!ok && <span className="error">The mistake must be words from the sentence.</span>}
          <label className="inline-field">
            Correction
            <PipeField value={d.fixes ?? []} onChange={(v) => set({ fixes: v })} placeholder="has   (other accepted answers after |)" />
          </label>
          <span className="hint">Learners tap the wrong word, then type the correction: 1 point for finding it, 1 for fixing it.</span>
        </>
      );
    }
    case 'categorise': {
      const cats: { name: string; items: string[] }[] = d.cats ?? [];
      const put = (i: number, p: Data, richWords?: Rich) => (richWords === undefined ? set : (x: Data) => setR(x, richWords))({ cats: cats.map((c, k) => (k === i ? { ...c, ...p } : c)) });
      const names = (i: number) => cats.filter((_, k) => k !== i).map((c) => c.name);
      const words = (i: number) => cats.filter((_, k) => k !== i).flatMap((c) => c.items ?? []);
      return (
        <>
          <div className="pq-cats">
            {cats.map((c, i) => (
              <div key={i} className="pq-cat">
                <span className="pq-cat-head">
                  <RichWordField attrs={attrs} list="cat" text={c.name} others={names(i)} className="el-field-box pq-cat-name" label="Column name" placeholder="Column name" set={(words, richWords) => put(i, { name: words }, richWords)} />
                  <button type="button" className="icon-btn" aria-label="Remove column" disabled={cats.length <= 2} onClick={() => { const next = cats.filter((_, k) => k !== i); setR({ cats: next }, keepRichWords({ richWords: keepRichWords(attrs, 'cat', next.map((x) => x.name)) }, 'item', next.flatMap((x) => x.items ?? []))); }}>
                    ×
                  </button>
                </span>
                <RichListField attrs={attrs} list="item" parts={c.items ?? []} others={words(i)} className="el-field-box pq-cat-items" label="Words in this column" placeholder="apple, chair, idea" set={(v, richWords) => put(i, { items: v }, richWords)} />
              </div>
            ))}
            <button type="button" className="gd-add pq-cat-add" onClick={() => set({ cats: [...cats, { name: '', items: [] }] })}>
              + Column
            </button>
          </div>
          <span className="hint">Write the words in each column, separated by commas. Learners see them mixed up. 1 point per word.</span>
        </>
      );
    }
    case 'transform':
      return (
        <>
          {field('first', 'First sentence', 'First sentence: This is my first time in Hong Kong.')}
          <div className="pq-row">
            <label className="inline-field">
              Key word
              <input aria-label="Key word" value={d.keyWord ?? ''} placeholder="NEVER" style={{ textTransform: 'uppercase', width: 120 }} onKeyDown={(e) => e.stopPropagation()} onChange={(e) => set({ keyWord: e.target.value.toUpperCase() })} />
            </label>
            <label className="inline-field small-field">
              Words
              <input inputMode="numeric" value={d.min ?? ''} style={{ width: 40 }} onChange={(e) => set({ min: Number(e.target.value) || null })} />
              to
              <input inputMode="numeric" value={d.max ?? ''} style={{ width: 40 }} onChange={(e) => set({ max: Number(e.target.value) || null })} />
            </label>
          </div>
          <div className="pq-row pq-tr">
            {field('before', 'Words before the gap', 'I', 'pq-tr-in')}
            <span className="pq-gap-mark">gap</span>
            {field('after', 'Words after the gap', 'to Hong Kong before.', 'pq-tr-in')}
          </div>
          <label className="inline-field">
            Answers
            <PipeField value={d.answers ?? []} onChange={(v) => set({ answers: v })} placeholder="have never been | 've never been" />
          </label>
        </>
      );
    case 'highlight': return <HighlightFields d={d} set={set} attrs={attrs} update={update}/>;
    case 'sentences':
      return (
        <>
          <Lines items={d.items ?? []} onChange={(v) => set({ items: v })} placeholder="A sentence or paragraph" numbered={(i) => String(i + 1)} min={2} rich={{ attrs, list: 'item', set: (v, richWords) => setR({ items: v }, richWords) }} />
          <span className="hint">Write them in the right order. Learners see them shuffled. 1 point for each one in the right place.</span>
        </>
      );
    case 'label':
      return <LabelPoints d={d} set={set} attrs={attrs} setR={setR} />;
    case 'odd': {
      const ws: string[] = d.words ?? [];
      return (
        <>
          <div className="pq-odd">
            {ws.map((w, i) => (
              <span key={i} className={'pq-odd-word' + (d.odd === i ? ' on' : '')}>
                <RichWordField attrs={attrs} list="word" text={w} others={ws.filter((_, k) => k !== i)} className="el-field-box pq-odd-in" label={`Word ${i + 1}`} placeholder={`Word ${i + 1}`} set={(words, richWords) => setR({ words: ws.map((x, k) => (k === i ? words : x)) }, richWords)} />
                <button type="button" className="pq-odd-pick" title="This is the odd one out" aria-pressed={d.odd === i} onClick={() => set({ odd: i })}>
                  {d.odd === i ? 'Odd one' : 'Mark'}
                </button>
              </span>
            ))}
            <button type="button" className="btn link small" onClick={() => set({ words: [...ws, ''] })}>
              + Word
            </button>
          </div>
          <label className="check-row">
            <input type="checkbox" checked={!!d.reason} onChange={() => set({ reason: !d.reason })} />
            Ask for a reason (you read it; it isn’t marked automatically)
          </label>
        </>
      );
    }
    case 'gapped': {
      const n = (String(d.text ?? '').match(/\{\{\d+\}\}/g) ?? []).length;
      const removed: string[] = d.removed ?? [];
      return (
        <>
          <textarea className="pq-text" rows={6} value={d.text ?? ''} placeholder={'The text, with {{1}} and {{2}} where sentences were taken out.'} onKeyDown={(e) => e.stopPropagation()} onChange={(e) => set({ text: e.target.value })} />
          <span className="hint">Mark each gap with its number in {'{{ }}'}, for example {'{{1}}'}. {n} gaps in the text.</span>
          <span className="pq-lab">Sentences taken out</span>
          <Lines items={removed} onChange={(v) => set({ removed: v })} placeholder="The sentence that goes in this gap" numbered={(i) => String(i + 1)} rich={{ attrs, list: 'sent', also: d.extras ?? [], set: (v, richWords) => setR({ removed: v }, richWords) }} />
          <span className="pq-lab">Extra sentences that don’t fit</span>
          <Lines items={d.extras ?? []} onChange={(v) => set({ extras: v })} placeholder="A distractor" min={0} rich={{ attrs, list: 'sent', also: removed, set: (v, richWords) => setR({ extras: v }, richWords) }} />
        </>
      );
    }
    case 'matching': {
      const opts: string[] = d.options ?? [];
      const names: string[] = d.names ?? [];
      const st: { text: string; answer: number }[] = d.statements ?? [];
      return (
        <>
          <span className="pq-lab">Texts or people</span>
          <div className="pq-opts">
            {opts.map((o, i) => (
              <span key={i} className="pq-line">
                <span className="pq-n">{o}</span>
                <RichAttrField attrs={attrs} field={`names.${i}`} text={names[i] ?? ''} update={update} className="el-field-box pq-line-in" label={`Name for ${o} (optional)`} placeholder="Name (optional), for example: Anna"
                  set={(words, richWords) => setR({ names: opts.map((_, k) => (k === i ? words : names[k] ?? '')) }, richWords)} />
              </span>
            ))}
            <span className="pq-row">
              <button type="button" className="btn link small" disabled={opts.length >= 10} onClick={() => set({ options: [...opts, LETTERS[opts.length]], names: [...names, ''] })}>
                + Option
              </button>
              <button type="button" className="btn link small" disabled={opts.length <= 2} onClick={() => setR({ options: opts.slice(0, -1), names: names.slice(0, opts.length - 1) }, withRichWords(attrs, `names.${opts.length - 1}`, null))}>
                − Option
              </button>
            </span>
          </div>
          <span className="pq-lab">Statements</span>
          <div className="pq-lines">
            {st.map((s, i) => (
              <span key={i} className="pq-line">
                <span className="pq-n">{i + 1}</span>
                <RichWordField attrs={attrs} list="st" text={s.text} others={st.filter((_, k) => k !== i).map((x) => x.text)} className="el-field-box pq-line-in" label={`Statement ${i + 1}`} placeholder="Which person mentions moving abroad?"
                  set={(words, richWords) => setR({ statements: st.map((x, k) => (k === i ? { ...x, text: words } : x)) }, richWords)} />
                <NSelect value={s.answer} aria-label="Answer" onChange={(e) => set({ statements: st.map((x, k) => (k === i ? { ...x, answer: Number(e.target.value) } : x)) })}>
                  {opts.map((o, k) => (
                    <option key={k} value={k}>
                      {o}
                    </option>
                  ))}
                </NSelect>
                <button type="button" className="icon-btn" aria-label="Remove" disabled={st.length <= 1} onClick={() => { const next = st.filter((_, k) => k !== i); setR({ statements: next }, keepRichWords(attrs, 'st', next.map((x) => x.text))); }}>
                  ×
                </button>
              </span>
            ))}
            <button type="button" className="btn link small" style={{ alignSelf: 'flex-start' }} onClick={() => set({ statements: [...st, { text: '', answer: 0 }] })}>
              + Statement
            </button>
          </div>
          <span className="hint">Each option can be the answer more than once.</span>
        </>
      );
    }
    case 'speaking': {
      const imgs: string[] = d.images ?? [];
      return (
        <>
          <RichAttrField attrs={attrs} field="prompt" text={d.prompt ?? ''} update={update} className="el-field-box pq-text" label="Speaking prompt" placeholder="Compare the two photos and say why people choose these holidays."
            set={(words, richWords) => update({ data: { ...d, prompt: words }, richWords })} />
          {[0, 1].map((i) => (
            <PictureField key={i} label={`Photo ${i + 1}`} value={imgs[i] ?? ''} onChange={(v) => set({ images: [0, 1].map((k) => (k === i ? v : imgs[k] ?? '')).filter((x, k) => x || k < 1) })} />
          ))}
          <span className="pq-pic-size" role="radiogroup" aria-label="Photo size">
            <span className="pq-lab">Size</span>
            {PIC_SIZES.map((o) => (
              <button key={o.k} type="button" role="radio" aria-checked={(d.imageSize ?? 'full') === o.k} className={(d.imageSize ?? 'full') === o.k ? 'on' : ''} onClick={() => set({ imageSize: o.k })}>
                {o.label}
              </button>
            ))}
          </span>
          <span className="pq-lab">Questions on the card</span>
          <Lines items={d.questions?.length ? d.questions : ['']} onChange={(v) => set({ questions: v })} placeholder="Which holiday would you prefer? Why?" min={0} rich={{ attrs, list: 'q', set: (v, richWords) => setR({ questions: v }, richWords) }} />
          <div className="pq-row">
            <label className="inline-field small-field">
              Timer
              <NSelect value={d.timer ?? 60} onChange={(e) => set({ timer: Number(e.target.value) })}>
                {[30, 45, 60, 90, 120, 180].map((s) => (
                  <option key={s} value={s}>
                    {s < 60 ? `${s} seconds` : `${s / 60} min${s > 60 ? '' : ''}`}
                  </option>
                ))}
              </NSelect>
            </label>
            <label className="check-row">
              <input type="checkbox" checked={d.pairs !== false} onChange={() => set({ pairs: d.pairs === false })} />
              Pairs (“Your partner’s turn”)
            </label>
          </div>
          {!classId && null}
        </>
      );
    }
    case 'dictation':
      return (
        <>
          <textarea aria-label="The sentence learners will hear and type." className="pq-text" rows={2} value={d.sentence ?? ''} placeholder="The sentence learners will hear and type." onKeyDown={(e) => e.stopPropagation()} onChange={(e) => set({ sentence: e.target.value })} />
          <div className="pq-row">
            <label className="inline-field small-field">
              Replays
              <NSelect value={d.replays ?? 2} onChange={(e) => set({ replays: Number(e.target.value) })}>
                {[1, 2, 3, 5, 99].map((n) => (
                  <option key={n} value={n}>
                    {n === 99 ? 'Unlimited' : n}
                  </option>
                ))}
              </NSelect>
            </label>
            <label className="inline-field small-field">
              Accent
              <NSelect value={d.accent ?? 'RP'} onChange={(e) => set({ accent: e.target.value })}>
                <option value="RP">British</option>
                <option value="GA">American</option>
              </NSelect>
            </label>
            <button type="button" className="btn small-btn" onClick={() => speak(d.sentence ?? '', d.accent ?? 'RP')} disabled={!String(d.sentence ?? '').trim()}>
              Listen
            </button>
          </div>
          <span className="hint">Read aloud by the browser. Marked word by word; 1 point per word. Learners see the sentence only after they check.</span>
        </>
      );
    case 'pairs': {
      const items: { say: string; options: string[] }[] = d.items ?? [];
      return (
        <>
          <div className="pq-lines">
            {items.map((it, i) => (
              <span key={i} className="pq-line pq-pair">
                <span className="pq-n">{i + 1}</span>
                <PipeField value={it.options ?? []} placeholder="ship | sheep" onChange={(v) => set({ items: items.map((x, k) => (k === i ? { ...x, options: v, say: v.includes(x.say) ? x.say : v[0] ?? '' } : x)) })} />
                <NSelect value={it.say} aria-label="The word learners hear" onChange={(e) => set({ items: items.map((x, k) => (k === i ? { ...x, say: e.target.value } : x)) })}>
                  {(it.options ?? []).map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </NSelect>
                <button type="button" className="icon-btn" aria-label="Listen" onClick={() => speak(it.say, d.accent ?? 'RP')}>
                  ♪
                </button>
                <button type="button" className="icon-btn" aria-label="Remove" disabled={items.length <= 1} onClick={() => set({ items: items.filter((_, k) => k !== i) })}>
                  ×
                </button>
              </span>
            ))}
            <button type="button" className="btn link small" style={{ alignSelf: 'flex-start' }} onClick={() => set({ items: [...items, { say: '', options: [] }] })}>
              + Add a pair
            </button>
          </div>
          <div className="pq-row">
            <label className="inline-field small-field">
              Accent
              <NSelect value={d.accent ?? 'RP'} onChange={(e) => set({ accent: e.target.value })}>
                <option value="RP">British</option>
                <option value="GA">American</option>
              </NSelect>
            </label>
          </div>
          <span className="hint">Write the similar-sounding words separated by |, then choose the one learners hear. 1 point each.</span>
        </>
      );
    }
    case 'crossword':
    case 'wordsearch':
      return <WordGridEditor kind={kind} d={d} set={set} classId={classId} />;
    case 'snake':
      return <SnakeEditor d={d} set={set} />;
  }
}

// Word snake: the words to find, an optional clue for each, and other words to hide them among.
function SnakeEditor({ d, set }: { d: Data; set: (p: Data) => void }) {
  const words: { word: string; clue: string }[] = d.words ?? [];
  const { letters, placed } = layoutSnake(words, d.decoys ?? '', 'preview');
  const at = new Map(placed.map((p) => [p.start, p.word.length]));
  const shown: ReactNode[] = [];
  for (let i = 0; i < letters.length; ) {
    const n = at.get(i);
    if (n) { shown.push(<b key={i} className="pq-snake-hit">{letters.slice(i, i + n)}</b>); i += n; }
    else { shown.push(letters[i]); i++; }
  }
  return (
    <>
      <div className="pq-lines">
        {words.map((w, i) => (
          <span key={i} className="pq-line pq-wordclue">
            <input value={w.word} placeholder="word to find" aria-label="Word to find" onKeyDown={(e) => e.stopPropagation()} onChange={(e) => set({ words: words.map((x, k) => (k === i ? { ...x, word: e.target.value } : x)) })} />
            <input value={w.clue} placeholder="clue (optional)" aria-label="Clue" onKeyDown={(e) => e.stopPropagation()} onChange={(e) => set({ words: words.map((x, k) => (k === i ? { ...x, clue: e.target.value } : x)) })} />
            <button type="button" className="icon-btn" aria-label="Remove" disabled={words.length <= 1} onClick={() => set({ words: words.filter((_, k) => k !== i) })}>×</button>
          </span>
        ))}
        <button type="button" className="btn link small" style={{ alignSelf: 'flex-start' }} onClick={() => set({ words: [...words, { word: '', clue: '' }] })}>+ Add a word</button>
      </div>
      <label className="inline-field">
        Other words to hide them among (optional)
        <input value={d.decoys ?? ''} placeholder="hello, book, name, from" onKeyDown={(e) => e.stopPropagation()} onChange={(e) => set({ decoys: e.target.value })} />
      </label>
      <div className="pq-snake-preview" aria-label="Preview of the letters">{shown}</div>
      <span className="hint">
        Learners see one long line of letters winding across the page and circle each word. Each word appears once; {placed.length} to find, 1 point each. The preview shows how the letters are mixed; learners see another mix of the same words.
      </span>
    </>
  );
}

// Words and clues for a crossword or word search, typed or taken from the class notebook.
function WordGridEditor({ kind, d, set, classId }: { kind: 'crossword' | 'wordsearch'; d: Data; set: (p: Data) => void; classId: string }) {
  const words: { word: string; clue: string }[] = d.words ?? [];
  const [picking, setPicking] = useState(false);
  const preview = kind === 'crossword' ? layoutCrossword(words) : null;
  return (
    <>
      <div className="pq-lines">
        {words.map((w, i) => (
          <span key={i} className="pq-line pq-wordclue">
            <input value={w.word} placeholder="word" aria-label="Word" onKeyDown={(e) => e.stopPropagation()} onChange={(e) => set({ words: words.map((x, k) => (k === i ? { ...x, word: e.target.value } : x)) })} />
            <input value={w.clue} placeholder="clue (the meaning)" aria-label="Clue" onKeyDown={(e) => e.stopPropagation()} onChange={(e) => set({ words: words.map((x, k) => (k === i ? { ...x, clue: e.target.value } : x)) })} />
            <button type="button" className="icon-btn" aria-label="Remove" disabled={words.length <= 1} onClick={() => set({ words: words.filter((_, k) => k !== i) })}>
              ×
            </button>
          </span>
        ))}
        <span style={{ display: 'flex', gap: 10 }}>
          <button type="button" className="btn link small" onClick={() => set({ words: [...words, { word: '', clue: '' }] })}>
            + Add a word
          </button>
        </span>
      </div>
      <span className="hint">
        {kind === 'crossword' ? `${preview?.placed.length ?? 0} words placed on a ${preview?.rows ?? 0} × ${preview?.cols ?? 0} grid. Learners see the clues and type the letters; 1 point per word.` : 'Learners read each clue, then find and mark the word in the grid. Words go in any direction; 1 point per word.'}
        {' '}Only letters are used; spaces and hyphens are removed.
      </span>
      {picking && <NotebookWordPicker classId={classId} onClose={() => setPicking(false)} onPick={(list) => (set({ words: [...words.filter((w) => w.word.trim()), ...list], from: 'notebook' }), setPicking(false))} />}
    </>
  );
}

function NotebookWordPicker({ classId, onPick, onClose }: { classId: string; onPick: (list: { word: string; clue: string }[]) => void; onClose: () => void }) {
  const { user } = useAuth();
  const me = user ? { uid: user.uid, name: 'Teacher', teacher: true } : null;
  const entries = useNotebook(classId, me);
  const vocab = entries.filter((e) => e.type === 'vocab' && e.data.word && e.status === 'published');
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [q, setQ] = useState('');
  const shown = vocab.filter((e) => !q || `${e.data.word} ${e.data.def?.meaning ?? ''}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="scrim" onClick={onClose}>
      <div className="dialog" role="dialog" aria-label="Words from the class notebook" onClick={(e) => e.stopPropagation()}>
        <h2 style={{ margin: 0 }}>Words from the class notebook</h2>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label="Search" onKeyDown={(e) => e.stopPropagation()} />
        {!vocab.length ? (
          <span className="hint">No words in the class notebook yet.</span>
        ) : (
          <div className="aud-pick ws-tasks">
            {shown.map((e) => (
              <label key={e.id} className="pop-check">
                <input type="checkbox" checked={sel.has(e.id)} onChange={() => setSel((s) => { const n = new Set(s); if (n.has(e.id)) n.delete(e.id); else n.add(e.id); return n; })} />
                <strong>{e.data.word}</strong>
                {e.data.def?.meaning && <span className="hint"> · {e.data.def.meaning}</span>}
              </label>
            ))}
          </div>
        )}
        <span style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn primary" disabled={!sel.size} onClick={() => onPick(vocab.filter((e) => sel.has(e.id)).map((e) => ({ word: e.data.word!, clue: e.data.def?.meaning ?? '' })))}>
            Add {sel.size || ''} {sel.size === 1 ? 'word' : 'words'}
          </button>
        </span>
      </div>
    </div>
  );
}

function PackView(props: NodeViewProps) {
  const { node, updateAttributes, editor, getPos, selected } = props;
  const kind = node.attrs.kind as PackKind;
  const d: Data = node.attrs.data ?? newPackData(kind);
  const set = (p: Data) => updateAttributes({ data: { ...d, ...p } });
  // The paired option of a crossword: the same words as a Paired crossword activity, added under this one.
  // Offered where activities can be added, and not inside another activity.
  const pairedAt = () => {
    const pos = getPos();
    if (kind !== 'crossword' || typeof pos !== 'number' || !editor.schema.nodes.communicativeActivity) return null;
    const $pos = editor.state.doc.resolve(pos);
    for (let depth = $pos.depth; depth > 0; depth--) if ($pos.node(depth).type.name === 'communicativeActivity') return null;
    return pos + node.nodeSize;
  };
  const makePaired = () => { const at = pairedAt(); if (at !== null) editor.chain().focus().insertContentAt(at, [pairedCrosswordFromWords(d.words ?? []), { type: 'paragraph' }]).run(); };
  return (
    <NodeViewWrapper className={'block-node q-block pq-node' + (selected ? ' is-selected' : '')} contentEditable={false} data-kind={kind}>
      <div className="pq-edit">
        <Editor kind={kind} d={d} set={set} attrs={node.attrs} update={updateAttributes} />
        {pairedAt() !== null && <div className="pq-row pq-paired"><button type="button" className="btn small-btn" onClick={makePaired}>Make a paired crossword</button><span className="hint">Adds a Paired crossword below with these words. Learner A gets the across words and learner B the down words.</span></div>}
      </div>
    </NodeViewWrapper>
  );
}

export const PackNode = Node.create({
  name: 'pq',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes: () => ({ id: { default: null }, kind: { default: 'fix' }, data: { default: null }, hint: { default: '' }, feedback: { default: '' }, example: { default: false } }),
  parseHTML: () => [{ tag: 'div[data-pq]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-pq': '' })],
  addNodeView: () => ReactNodeViewRenderer(withRest(PackView, 'Question')),
});

export const newPack = (kind: PackKind) => ({ type: 'pq', attrs: { id: newId(), kind, data: newPackData(kind) } });

registerElement('pq', {
  name: (n) => PACK_LABELS[n.attrs.kind as PackKind] ?? 'Question',
  example: (n) => n.attrs.kind !== 'speaking',
  noAnswer: (n) => n.attrs.kind !== 'speaking',
  hasPanel: (n) => n.attrs.kind !== 'speaking',
  Panel: ({ node, update }) => <ElementPanel help={<PNotes attrs={node.attrs} update={update} />} />,
});
