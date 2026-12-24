import { Mark, mergeAttributes } from '@tiptap/core';
import type { Editor } from '@tiptap/react';
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { NSelect } from '../components/Select';
import { Chevron } from '../components/Chevron';
import { IpaField } from './Ipa';
import { useEditorClass } from './context';
import { translationsFor, useClassLangs, useMyLangs } from '../lib/langs';
import { DefinitionImage } from './DefinitionImage';
import { DefinitionAI } from './DefinitionAI';
import './definition.css';

const PictureDialog = lazy(() => import('./Picture').then((m) => ({ default: m.PictureDialog })));

// An inline definition: a word or phrase in the text that learners tap or hover to see its meaning.
// Fields follow the vocabulary entry in the brief (core first, the rest under "More details").

export type DefData = {
  pos?: string;
  meaning?: string;
  example?: string;
  family?: string;
  forms?: string;
  countable?: string;
  patterns?: string;
  ipa?: string;
  stress?: string;
  register?: string;
  connotation?: string;
  collocations?: string;
  synonyms?: string;
  antonyms?: string;
  mistakes?: string;
  image?: string;
  imageAlt?: string;
  cefr?: string;
  tags?: string;
  translation?: string;
  lang?: string;
  trans?: Record<string, string>; // a translation in each language the class speaks
};

export const POS = ['noun', 'verb', 'adjective', 'adverb', 'phrasal verb', 'idiom', 'phrase', 'preposition', 'conjunction', 'pronoun', 'determiner', 'exclamation'];
export const REGISTERS = ['formal', 'neutral', 'informal', 'slang'];
export const CONNOTATIONS = ['positive', 'neutral', 'negative'];
export const COUNTABLE = ['countable', 'uncountable', 'both'];
export const CEFR = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

export const Definition = Mark.create({
  name: 'definition',
  inclusive: false,
  addAttributes: () => ({
    data: {
      default: {},
      parseHTML: (el: HTMLElement) => {
        try {
          return JSON.parse(el.getAttribute('data-def') || '{}');
        } catch {
          return {};
        }
      },
      renderHTML: (a: { data: DefData }) => ({ 'data-def': JSON.stringify(a.data ?? {}) }),
    },
  }),
  parseHTML: () => [{ tag: 'span[data-def]' }],
  renderHTML: ({ HTMLAttributes }) => ['span', mergeAttributes(HTMLAttributes, { class: 'def-word' }), 0],
});

export type FieldDef = { k: Exclude<keyof DefData, 'trans'>; label: string; ph?: string; options?: string[]; long?: boolean };
export const CORE: FieldDef[] = [
  { k: 'pos', label: 'Part of speech', options: POS },
  { k: 'meaning', label: 'Meaning', ph: 'A simple explanation in English', long: true },
  { k: 'example', label: 'Example sentence', ph: 'She was reluctant to leave.', long: true },
];
export const TRANSLATION: FieldDef[] = [
  { k: 'translation', label: 'Translation', ph: 'isteksiz' },
  { k: 'lang', label: 'Language', ph: 'Turkish' },
];
export const GROUPS: { title: string; fields: FieldDef[] }[] = [
  {
    title: 'Form',
    fields: [
      { k: 'family', label: 'Word family', ph: 'reluctance (n), reluctantly (adv)' },
      { k: 'forms', label: 'Irregular forms', ph: 'went, gone' },
      { k: 'countable', label: 'Countable or uncountable', options: COUNTABLE },
      { k: 'patterns', label: 'Common patterns', ph: 'be reluctant to do sth' },
    ],
  },
  {
    title: 'Pronunciation',
    fields: [
      { k: 'ipa', label: 'IPA', ph: '/rɪˈlʌktənt/' },
      { k: 'stress', label: 'Stressed syllable', ph: 're·LUC·tant' },
    ],
  },
  {
    title: 'Use',
    fields: [
      { k: 'register', label: 'Register', options: REGISTERS },
      { k: 'connotation', label: 'Connotation', options: CONNOTATIONS },
      { k: 'collocations', label: 'Collocations', ph: 'deeply reluctant, reluctant hero' },
      { k: 'synonyms', label: 'Synonyms', ph: 'unwilling, hesitant' },
      { k: 'antonyms', label: 'Antonyms', ph: 'eager, willing' },
    ],
  },
  {
    title: 'Learner help',
    fields: [
      { k: 'mistakes', label: 'Common mistakes', ph: 'Not “reluctant for doing”', long: true },
      { k: 'image', label: 'Image address', ph: 'https://…' },
      { k: 'imageAlt', label: 'Picture description', ph: 'What does the picture show?' },
      { k: 'cefr', label: 'CEFR level', options: CEFR },
      { k: 'tags', label: 'Topic tags', ph: 'feelings, work' },
    ],
  },
];

// Popover in the editor for adding or editing the definition on the selected text.
export function DefinitionPop({ editor, open, onClose }: { editor: Editor; open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<DefData>({});
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const [word, setWord] = useState('');
  const [aiBusy,setAiBusy]=useState(false);
  const existing = editor.isActive('definition');

  useEffect(() => {
    if (!open) return;
    setAiBusy(false);
    if (existing) editor.chain().extendMarkRange('definition').run();
    const d = (editor.getAttributes('definition').data ?? {}) as DefData;
    setData(d);
    const { from, to } = editor.state.selection;
    setWord(editor.state.doc.textBetween(from, to, ' '));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    // Below the word when there is room, otherwise above it; the pop-up guard keeps it on screen.
    const c = editor.view.coordsAtPos(editor.state.selection.from);
    const h = Math.min(ref.current?.offsetHeight || 520, window.innerHeight * 0.8);
    const below = window.innerHeight - c.bottom - 16 >= h || c.top < h + 16;
    setPos({ top: below ? c.bottom + 8 : c.top - 8 - h, left: Math.max(8, Math.min(c.left - 20, window.innerWidth - 400 - 8)) });
  }, [open, editor]);

  // The word stays lit in the text while the cursor is in here.
  useEffect(() => {
    if (!open || !('highlights' in CSS) || typeof Highlight !== 'function') return;
    const { from, to } = editor.state.selection, a = editor.view.domAtPos(from), b = editor.view.domAtPos(to), range = document.createRange();
    range.setStart(a.node, a.offset);
    range.setEnd(b.node, b.offset);
    CSS.highlights.set('def-word', new Highlight(range));
    return () => void CSS.highlights.delete('def-word');
  }, [open, editor]);

  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => {
      // Its own lists and the picture window open outside it: they are part of it.
      if (!aiBusy && ref.current && !ref.current.contains(e.target as Node) && !(e.target as Element).closest?.('.sel-list, .wn-back')) save();
    };
    // Escape, also from inside a field: close this panel only, keep what was typed and go back to the text.
    const key = (e: KeyboardEvent) => e.key === 'Escape' && !aiBusy && !document.querySelector('.sel-list, .wn-back') && (e.preventDefault(), e.stopPropagation(), save());
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key, true);
    return () => {
      document.removeEventListener('mousedown', down);
      document.removeEventListener('keydown', key, true);
    };
  });

  if (!open) return null;

  function save() {
    const clean = Object.fromEntries(Object.entries(data).filter(([, v]) => typeof v === 'string' && v.trim())) as DefData;
    const tr = Object.fromEntries(Object.entries(data.trans ?? {}).filter(([, v]) => v.trim()));
    if (Object.keys(tr).length) clean.trans = tr;
    if (Object.keys(clean).length) editor.chain().focus().extendMarkRange('definition').setMark('definition', { data: clean }).run();
    else if (existing) editor.chain().focus().extendMarkRange('definition').unsetMark('definition').run();
    onClose();
  }
  function remove() {
    editor.chain().focus().extendMarkRange('definition').unsetMark('definition').run();
    onClose();
  }

  return (
    <div ref={ref} className="def-pop is-def" style={{ position: 'fixed', top: pos.top, left: pos.left }} role="dialog" aria-label="Definition">
      <div className="def-pop-body">
        <DefinitionFields word={word} head={<strong className="def-pop-word">{word}</strong>} data={data} setData={setData} onBusyChange={setAiBusy} first
          context={editor.state.doc.textBetween(Math.max(0, editor.state.selection.from - 1500), Math.min(editor.state.doc.content.size, editor.state.selection.to + 1500), '\n')} />
      </div>
      <div className="def-pop-foot">
        {existing && <button type="button" className="btn link small" onClick={remove}>Remove definition</button>}
        <button type="button" className="btn primary" disabled={aiBusy} onClick={save}>Done</button>
      </div>
    </div>
  );
}

const POS_FIELD = CORE[0];
const MEANING: FieldDef = { ...CORE[1], ph: 'A simple explanation. Start a new line for each meaning.' };
const SHOWN = ['pos', 'meaning', 'example', 'translation', 'lang', 'trans', 'image', 'imageAlt'];

/** The one definition panel's fields, for a defined word and for a definition card (DictCut): the word with
 * Suggest with AI beside it, what it means, an example, the languages of the class, a picture, then the rest folded. */
export function DefinitionFields({ word, head, data, setData, context, onBusyChange, first }: { word: string; head: ReactNode; data: DefData; setData: (fn: (d: DefData) => DefData) => void; context: string; onBusyChange?: (busy: boolean) => void; /** Start with the cursor in the meaning. */ first?: boolean }) {
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (first) requestAnimationFrame(() => box.current?.querySelector('textarea')?.focus({ preventScroll: true })); }, [first]);
  const field = (f: FieldDef) => <DefField key={f.k} f={f} data={data} setData={setData} word={word} />;
  const rest = GROUPS.map((g) => ({ ...g, fields: g.fields.filter((f) => f.k !== 'image' && f.k !== 'imageAlt') }));
  // What is set under the fold, in one line.
  const set = Object.entries(data).filter(([k, v]) => !SHOWN.includes(k) && typeof v === 'string' && v.trim()).map(([, v]) => String(v).split('\n')[0]).join(' · ');
  return (
    <div className="def-panel">
      <DefinitionAI existingImage={data.image} word={word} head={head} context={context} onUse={setData} onBusyChange={(b) => { setBusy(b); onBusyChange?.(b); }} />
      <div className="def-panel-fields" ref={box} hidden={busy}>
        {field(MEANING)}
        {field(CORE[2])}
        <TransFields data={data} setData={setData} />
        <label className="def-line">
          <span>{POS_FIELD.label}</span>
          <NSelect aria-label={POS_FIELD.label} value={data.pos ?? ''} onChange={(e) => setData((d) => ({ ...d, pos: e.target.value }))}><option value="">Not set</option>{POS.map((o) => <option key={o} value={o}>{o}</option>)}</NSelect>
        </label>
        <DefPicture word={word} data={data} setData={setData} />
        <details className="def-rest">
          <summary><Chevron side /><span>More</span><small>{set || 'Pronunciation, forms, use, learner help'}</small></summary>
          {rest.map((g) => (
            <div key={g.title} className="def-group">
              <span className="def-group-title">{g.title}</span>
              {g.fields.map(field)}
            </div>
          ))}
        </details>
      </div>
    </div>
  );
}

// The word's picture, from the one picture window.
function DefPicture({ word, data, setData }: { word: string; data: DefData; setData: (fn: (d: DefData) => DefData) => void }) {
  const { classId } = useEditorClass();
  const [open, setOpen] = useState(false);
  return (
    <div className="def-line def-picture">
      <span>Picture</span>
      {data.image && <DefinitionImage className="def-picture-img" src={data.image} alt={data.imageAlt || word} />}
      <button type="button" className="btn small-btn" onClick={() => setOpen(true)}>{data.image ? 'Change' : 'Add a picture'}</button>
      {data.image && <button type="button" className="btn small-btn link" onClick={() => setData((d) => ({ ...d, image: '', imageAlt: '' }))}>Remove</button>}
      {open && <Suspense fallback={null}><PictureDialog classId={classId} onClose={() => setOpen(false)} pick={{ title: word ? `A picture for “${word}”` : 'A picture for this word', options: null, task: true, onPick: (src, about) => { setData((d) => ({ ...d, image: src, imageAlt: about.alt })); setOpen(false); } }} /></Suspense>}
    </div>
  );
}

// Translations: one field for each language the class speaks (set on the Learners page), or a
// single translation when no languages are set.
export function TransFields({ data, setData }: { data: DefData; setData: (fn: (d: DefData) => DefData) => void }) {
  const { classId } = useEditorClass();
  const langs = useClassLangs(classId);
  const legacy = <div className="def-two">{TRANSLATION.map((f) => <DefField key={f.k} f={f} data={data} setData={setData} />)}</div>;
  if (!langs.length) return legacy;
  return (
    <div className="def-trans" role="group" aria-label="Translations. Each learner sees the languages they speak.">
      {langs.map((l) => (
        <label key={l} className="def-line">
          <span>{l}</span>
          <input value={data.trans?.[l] ?? ''} onChange={(e) => setData((d) => ({ ...d, trans: { ...(d.trans ?? {}), [l]: e.target.value } }))} onKeyDown={(e) => e.stopPropagation()} />
        </label>
      ))}
      {data.translation ? legacy : null}
    </div>
  );
}

// One vocabulary field: chips, a long text or a short text. Shared with the notebook.
export function DefField({ f, data, setData, word }: { f: FieldDef; data: DefData; setData: (fn: (d: DefData) => DefData) => void; word?: string }) {
  if(f.k==='image'&&data.image?.startsWith('media:'))return <span className="def-field"><span>Picture</span><span>Saved AI picture</span><button type="button" className="btn small-btn" onClick={()=>setData(d=>({...d,image:'',imageAlt:''}))}>Remove picture</button></span>;
  if (f.k === 'ipa')
    return (
      <span className="def-field">
        <span>{f.label}</span>
        <IpaField value={data.ipa ?? ''} word={word} onChange={(v) => setData((d) => ({ ...d, ipa: v }))} />
      </span>
    );
  return (
    <label className={'def-field' + (f.long ? ' long' : '')}>
      <span>{f.label}</span>
      {f.options ? (
        <span className="def-chips" role="radiogroup" aria-label={f.label}>
          {f.options.map((o) => (
            <button key={o} type="button" role="radio" aria-checked={data[f.k] === o} className={data[f.k] === o ? 'on' : ''} onClick={() => setData((d) => ({ ...d, [f.k]: d[f.k] === o ? '' : o }))}>
              {o}
            </button>
          ))}
        </span>
      ) : f.long ? (
        <textarea aria-label={f.label} rows={2} value={data[f.k] ?? ''} placeholder={f.ph} onChange={(e) => setData((d) => ({ ...d, [f.k]: e.target.value }))} onKeyDown={(e) => e.stopPropagation()} />
      ) : (
        <input aria-label={f.label} value={data[f.k] ?? ''} placeholder={f.ph} onChange={(e) => setData((d) => ({ ...d, [f.k]: e.target.value }))} onKeyDown={(e) => e.stopPropagation()} />
      )}
    </label>
  );
}

// What learners see when they hover or tap a defined word.
export function DefCard({ word, d, space }: { word: string; d: DefData; space?:string }) {
  const mine = useMyLangs();
  const speak = () => {
    try {
      const u = new SpeechSynthesisUtterance(word);
      u.lang = 'en-GB';
      u.rate = 0.9;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
    } catch {
      /* speech not available */
    }
  };
  const row = (label: string, v?: string) =>
    v ? (
      <span className="dc-row">
        <span className="dc-k">{label}</span>
        <span className="dc-v">{v}</span>
      </span>
    ) : null;
  const form = d.family || d.forms || d.countable || d.patterns;
  const use = d.register || d.connotation || d.collocations || d.synonyms || d.antonyms;
  return (
    <span className="dc">
      <span className="dc-head">
        <span className="dc-word">{word}</span>
        {typeof window !== 'undefined' && 'speechSynthesis' in window && (
          <button type="button" className="dc-say" onClick={speak} aria-label={`Hear “${word}”`} title="Listen">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 9v6h4l5 4V5L8 9H4z" />
              <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />
            </svg>
          </button>
        )}
        {d.cefr && <span className="dc-cefr">{d.cefr}</span>}
      </span>
      {(d.ipa || d.stress || d.pos) && (
        <span className="dc-sub">
          {d.pos && <em>{d.pos}</em>}
          {d.ipa && <span className="dc-ipa">{d.ipa}</span>}
          {d.stress && <span className="dc-stress">{d.stress}</span>}
        </span>
      )}
      <DefinitionImage className="dc-img" src={d.image} alt={d.imageAlt||word} space={space}/>
      {d.meaning && <span className="dc-meaning">{d.meaning}</span>}
      {d.example && <span className="dc-example">{d.example}</span>}
      {translationsFor(d, mine).map(([l, v]) => (
        <span key={l} className="dc-trans">
          <span className="dc-k">{l}</span>
          <span className="dc-v">{v}</span>
        </span>
      ))}
      {form && (
        <span className="dc-sec">
          {row('Word family', d.family)}
          {row('Forms', d.forms)}
          {row('Grammar', d.countable)}
          {row('Patterns', d.patterns)}
        </span>
      )}
      {use && (
        <span className="dc-sec">
          {row('Register', d.register)}
          {row('Feeling', d.connotation)}
          {row('Goes with', d.collocations)}
          {row('Similar', d.synonyms)}
          {row('Opposite', d.antonyms)}
        </span>
      )}
      {d.mistakes && (
        <span className="dc-sec dc-mistake">
          <span className="dc-k">Watch out</span>
          <span className="dc-v">{d.mistakes}</span>
        </span>
      )}
    </span>
  );
}
