import { justPasted } from './justPasted';
import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { updateKeep } from './keepSelected';
import { elementAct, registerElement, useElementAct, type ElementProps } from './elementKinds';
import { ElementPanel, PCheck, PField, PHint, PSeg } from './ElementPanel';
import { usePopPos } from './usePopPos';
import { useEditorClass } from './context';
import { SayButton } from '../components/SayButton';
import { usePrepare, WRITING, type ToSay } from '../lib/aiVoice';
import { useSay } from '../lib/useSay';
import { ipaSays } from '../lib/sayWhat';
import { MAX_AUDIO_BYTES, playAudio, saveAudio } from '../lib/media';
import './element-bar.css';

// IPA transcription shown like a dictionary entry: grey, between slashes.
// The symbol picker follows the layout of Adrian Underhill's phonemic chart.

export type Accent = 'RP' | 'GA';
type Sym = [string, string]; // symbol, example word

const RP = {
  vowels: [
    [['iː', 'sheep'], ['ɪ', 'ship'], ['ʊ', 'good'], ['uː', 'shoot']],
    [['e', 'bed'], ['ə', 'teacher'], ['ɜː', 'bird'], ['ɔː', 'door']],
    [['æ', 'cat'], ['ʌ', 'up'], ['ɑː', 'far'], ['ɒ', 'on']],
  ] as Sym[][],
  diphthongs: [
    [['ɪə', 'here'], ['eɪ', 'wait']],
    [['ʊə', 'tourist'], ['ɔɪ', 'boy'], ['əʊ', 'show']],
    [['eə', 'hair'], ['aɪ', 'my'], ['aʊ', 'cow']],
  ] as Sym[][],
};
const GA = {
  vowels: [
    [['i', 'sheep'], ['ɪ', 'ship'], ['ʊ', 'good'], ['u', 'shoot']],
    [['ɛ', 'bed'], ['ə', 'about'], ['ɚ', 'teacher'], ['ɝ', 'bird']],
    [['æ', 'cat'], ['ʌ', 'up'], ['ɑ', 'father, hot'], ['ɔ', 'thought']],
  ] as Sym[][],
  diphthongs: [
    [['eɪ', 'wait'], ['aɪ', 'my'], ['ɔɪ', 'boy']],
    [['oʊ', 'show'], ['aʊ', 'cow']],
  ] as Sym[][],
};
const CONSONANTS: Sym[][] = [
  [['p', 'pea'], ['b', 'boat'], ['t', 'tea'], ['d', 'dog'], ['tʃ', 'cheese'], ['dʒ', 'June'], ['k', 'car'], ['ɡ', 'go']],
  [['f', 'fly'], ['v', 'video'], ['θ', 'think'], ['ð', 'this'], ['s', 'see'], ['z', 'zoo'], ['ʃ', 'shall'], ['ʒ', 'vision']],
  [['m', 'man'], ['n', 'now'], ['ŋ', 'sing'], ['h', 'hat'], ['l', 'love'], ['r', 'red'], ['w', 'wet'], ['j', 'yes']],
];
const GA_EXTRA: Sym[] = [['ɾ', 'water (flap t)'], ['ʔ', 'button (glottal stop)']];
const MARKS: Sym[] = [['ˈ', 'main stress, before the syllable'], ['ˌ', 'secondary stress'], ['ː', 'long sound'], ['.', 'syllable break'], ['‿', 'linking']];

export const accentLabel = (a: Accent) => (a === 'GA' ? 'US' : 'UK');

export type Listen = { mode: 'off' | 'voice' | 'audio'; say?: string; audioId?: string; classId?: string };

const SPEAKER = (
  <svg className="ipa-spk" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 9v6h4l5 4V5L8 9H4z" />
    <path d="M16.5 8.5a5 5 0 0 1 0 7" />
  </svg>
);

function IpaPlay({ say, own, children }: { say: ToSay; own?: () => void; children: ReactNode }) {
  const { now, press, stop } = useSay();
  usePrepare([say], { on: !own });
  return (
    <button type="button" className={'ipa ipa-play' + (now === 'getting' ? ' is-getting' : '')} lang="en-fonipa" title="Listen" aria-busy={now === 'getting' || undefined} onClick={() => (own ? own() : now ? stop() : void press(say))}>
      {children}
      {now === 'getting' ? <span className="ipa-spk say-wait" aria-hidden="true" /> : SPEAKER}
    </button>
  );
}

export function IpaText({ text, accent, showAccent, listen }: { text: string; accent: Accent; showAccent?: boolean; listen?: Listen }) {
  if (!text.trim()) return null;
  const inner = (
    <>
      {showAccent && <span className="ipa-acc">{accentLabel(accent)}</span>}/{text}/
    </>
  );
  const can = listen && ((listen.mode === 'voice' && listen.say?.trim()) || (listen.mode === 'audio' && listen.audioId));
  if (!can)
    return (
      <span className="ipa" lang="en-fonipa" title={accent === 'GA' ? 'American (GA)' : 'British (RP)'}>
        {inner}
      </span>
    );
  return (
    <IpaPlay say={ipaSays(listen!.say ?? '', text, accent)} own={listen!.mode === 'audio' ? () => void (listen!.classId && playAudio(listen!.classId, listen!.audioId!)) : undefined}>{inner}</IpaPlay>
  );
}

// Teacher's recording or upload for an IPA item.
function Recorder({ classId, audioId, onSaved, accent }: { classId: string; audioId?: string; onSaved: (id: string) => void; accent: Accent }) {
  const [rec, setRec] = useState<MediaRecorder | null>(null);
  const [secs, setSecs] = useState(0);
  const [msg, setMsg] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  void accent;

  async function start() {
    setMsg('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : '';
      const r = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 32000 } : undefined);
      const parts: Blob[] = [];
      r.ondataavailable = (e) => e.data.size && parts.push(e.data);
      r.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setRec(null);
        const blob = new Blob(parts, { type: r.mimeType || 'audio/webm' });
        await store(blob);
      };
      r.start();
      setRec(r);
      setSecs(0);
    } catch {
      setMsg('We couldn’t use your microphone. Check that this site is allowed to use it.');
    }
  }
  useEffect(() => {
    if (!rec) return;
    const t = window.setInterval(() => setSecs((s) => {
      if (s + 1 >= 10) rec.state === 'recording' && rec.stop();
      return s + 1;
    }), 1000);
    return () => window.clearInterval(t);
  }, [rec]);

  async function store(blob: Blob) {
    if (!classId) return setMsg('Open this task from a class to save recordings.');
    if (blob.size > MAX_AUDIO_BYTES) return setMsg('That file is too big. Use a clip under 600 KB (about 30 seconds).');
    setMsg('Saving…');
    try {
      onSaved(await saveAudio(classId, blob));
      setMsg('Saved.');
    } catch {
      setMsg('We couldn’t save the recording. Try again.');
    }
  }

  return (
    <span className="ipa-rec">
      {rec ? (
        <button type="button" className="btn small-btn rec-on" onClick={() => rec.stop()}>
          <span className="rec-dot" aria-hidden="true" /> Stop · {secs}s
        </button>
      ) : (
        <button type="button" className="btn small-btn" onClick={start}>
          <span className="rec-dot idle" aria-hidden="true" /> {audioId ? 'Record again' : 'Record'}
        </button>
      )}
      <button type="button" className="btn small-btn" onClick={() => fileRef.current?.click()}>
        Upload a file
      </button>
      <input ref={fileRef} type="file" accept="audio/*" hidden onChange={(e) => e.target.files?.[0] && store(e.target.files[0])} />
      {audioId && !rec && (
        <button type="button" className="btn small-btn" onClick={() => playAudio(classId, audioId)}>
          {SPEAKER} Play
        </button>
      )}
      {msg && <span className="hint">{msg}</span>}
    </span>
  );
}

export function Chart({ accent, onPick, marks = [] }: { accent: Accent; onPick: (sym: string) => void; /** More marks than the usual ones. */ marks?: Sym[] }) {
  const set = accent === 'GA' ? GA : RP;
  const btn = ([s, ex]: Sym, cls = '') => (
    <button key={s} type="button" className={'ipa-key ' + cls} title={`${s} as in “${ex}”`} onMouseDown={(e) => e.preventDefault()} onClick={() => onPick(s)}>
      <span className="ipa-sym">{s}</span>
      <span className="ipa-ex">{ex.split(/[ ,(]/)[0]}</span>
    </button>
  );
  return (
    <div className="ipa-chart">
      <div className="ipa-top">
        <div className="ipa-block vowels">
          <span className="ipa-cap">Monophthongs</span>
          {set.vowels.map((row, i) => (
            <div key={i} className="ipa-row">
              {row.map((s) => btn(s, 'v'))}
            </div>
          ))}
        </div>
        <div className="ipa-block diph">
          <span className="ipa-cap">Diphthongs</span>
          {set.diphthongs.map((row, i) => (
            <div key={i} className="ipa-row">
              {row.map((s) => btn(s, 'd'))}
            </div>
          ))}
        </div>
      </div>
      <div className="ipa-block cons">
        <span className="ipa-cap">Consonants</span>
        {CONSONANTS.map((row, i) => (
          <div key={i} className="ipa-row">
            {row.map((s) => btn(s, 'c'))}
          </div>
        ))}
        {accent === 'GA' && <div className="ipa-row">{GA_EXTRA.map((s) => btn(s, 'c'))}</div>}
      </div>
      <div className="ipa-row ipa-marks">
        {[...MARKS, ...marks].map((s) => btn(s, 'm'))}
      </div>
    </div>
  );
}

function IpaView(p: NodeViewProps) {
  const { node, selected } = p;
  const text: string = node.attrs.text ?? '';
  const accent = (node.attrs.accent ?? 'RP') as Accent;
  const showAccent = !!node.attrs.showAccent;
  const listen = (node.attrs.listen ?? 'off') as Listen['mode'];
  // The transcription is typed between its slashes, in the sentence; the phonemic chart opens under it
  // as a keyboard while you type. Accent is in the bar, listening in Settings (IpaPanel).
  const [fresh, setFresh] = useState(!text && !justPasted());
  const [focused, setFocused] = useState(false);
  // Chosen, it keeps the look learners see. “Type the sounds” (its bar and settings) opens it here with the chart.
  const [typing, setTyping] = useState(false);
  const editing = fresh || focused || typing;
  useElementAct(p.getPos, { type: () => { clicked.current = true; setTyping(true); } });
  const ref = useRef<HTMLSpanElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const clicked = useRef(false);
  const popStyle = usePopPos(ref, focused, 440);
  useEffect(() => {
    if (!editing) return;
    const t = window.setTimeout(() => {
      if ((fresh || clicked.current) && inputRef.current && document.activeElement !== inputRef.current) inputRef.current.focus();
      clicked.current = false;
    }, 20);
    return () => window.clearTimeout(t);
  }, [editing, fresh]);
  const set = (v: string) => updateKeep(p, { text: v });
  // Insert a symbol where the cursor is in the input.
  const insert = (sym: string) => {
    const el = inputRef.current;
    const a = el?.selectionStart ?? text.length;
    const b = el?.selectionEnd ?? text.length;
    set(text.slice(0, a) + sym + text.slice(b));
    window.setTimeout(() => {
      el?.focus();
      el?.setSelectionRange(a + sym.length, a + sym.length);
    }, 0);
  };
  return (
    <NodeViewWrapper as="span" className={'ipa-node' + (selected ? ' is-selected' : '')} ref={ref}>
      {editing ? (
        <span
          className="ipa-chip is-editing"
          contentEditable={false}
          onFocus={() => setFocused(true)}
          onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as globalThis.Node)) { setFocused(false); setFresh(false); setTyping(false); } }}
        >
          <span className="ipa-input">
            <span className="ipa-slash">/</span>
            <input aria-label="Transcription" ref={inputRef} value={text} size={text ? Math.max(6, text.length + 1) : 12} placeholder="type or tap" spellCheck={false} onChange={(e) => set(e.target.value)} onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                setFresh(false);
                const pos = p.getPos();
                if (typeof pos === 'number') p.editor.chain().focus().setTextSelection(pos + node.nodeSize).run();
              }
              if (e.key !== 'Escape') e.stopPropagation();
            }} />
            <span className="ipa-slash">/</span>
          </span>
          {focused && (
            <span className="ipa-keys" style={popStyle} onMouseDown={(e) => e.preventDefault()}>
              <Chart accent={accent} onPick={insert} />
            </span>
          )}
        </span>
      ) : (
        <span className="ipa-chip" contentEditable={false} onMouseDown={() => { clicked.current = true; }} title="Click to type the transcription">
          {text ? <IpaText text={text} accent={accent} showAccent={showAccent} /> : <span className="stress-empty">IPA</span>}
          {text && listen !== 'off' && <span className="ipa-has-audio" title="Learners can listen">{SPEAKER}</span>}
        </span>
      )}
    </NodeViewWrapper>
  );
}

// IPA's Settings: what learners hear, and the accent label.
function IpaPanel({ editor, node, pos, update }: ElementProps) {
  const { classId } = useEditorClass();
  const accent = (node.attrs.accent ?? 'RP') as Accent;
  const listen = (node.attrs.listen ?? 'off') as Listen['mode'];
  const say: string = node.attrs.say ?? '';
  usePrepare([listen === 'voice' ? ipaSays(say, String(node.attrs.text ?? ''), accent) : null], { wait: WRITING });
  // The word just before the IPA, used as the default for the AI voice.
  const wordBefore = () => {
    const $p = editor.state.doc.resolve(pos);
    const before = $p.parent.textBetween(0, $p.parentOffset, ' ', ' ').trim();
    return before.split(/\s+/).pop()?.replace(/[^\p{L}'’-]/gu, '') ?? '';
  };
  return (
    <ElementPanel
      answer={<PField label="Transcription" value={String(node.attrs.text ?? '')} placeholder="kæt" aria="Transcription" set={(v) => update({ text: v })} />}
      sound={
        <>
          <PSeg
            label="Learners can listen"
            value={listen}
            options={[['off', 'Off'], ['voice', 'AI voice'], ...(classId ? ([['audio', 'My recording']] as const) : [])] as [Listen['mode'], string][]}
            set={(k) => update({ listen: k, ...(k === 'voice' && !say ? { say: wordBefore() } : {}) })}
          />
          {listen === 'voice' && (
            <>
              <PField label="The word or phrase to say" value={say} placeholder="The word or phrase to say" set={(v) => update({ say: v })} />
              <SayButton className="btn small-btn" icon={12} disabled={!say.trim()} what={ipaSays(say, String(node.attrs.text ?? ''), accent)}>Try it</SayButton>
            </>
          )}
          {listen === 'audio' && <Recorder classId={classId} audioId={node.attrs.audioId || undefined} accent={accent} onSaved={(id) => update({ audioId: id })} />}
          {listen !== 'off' && <PHint>Learners tap the transcription to hear it.</PHint>}
        </>
      }
      more={<PCheck on={!!node.attrs.showAccent} set={(v) => update({ showAccent: v })}>Show the accent ({accentLabel(accent)}) before the transcription</PCheck>}
      moreOpen={!!node.attrs.showAccent}
    />
  );
}

export const ACCENT_NAMES: Record<Accent, string> = { RP: 'British (RP)', GA: 'American (GA)' };
registerElement('ipa', {
  name: 'IPA',
  choices: ({ node, update, pos }) => [
    { type: 'button', label: 'Type the sounds', quick: true, tip: 'Type the transcription, with the sound chart as a keyboard', run: () => elementAct(pos, 'type') },
    { type: 'seg', label: 'Accent', quick: true, value: node.attrs.accent ?? 'RP', options: (['RP', 'GA'] as const).map((a) => ({ value: a, label: ACCENT_NAMES[a] })), set: (v) => update({ accent: v }) },
  ],
  Panel: IpaPanel,
});

export const Ipa = Node.create({
  name: 'ipa',
  group: 'inline',
  inline: true,
  atom: true,
  draggable: true,
  addAttributes: () => ({
    text: { default: '' },
    accent: { default: 'RP' },
    showAccent: { default: false },
    listen: { default: 'off' },
    say: { default: '' },
    audioId: { default: '' },
  }),
  parseHTML: () => [{ tag: 'span[data-ipa]' }],
  renderHTML: ({ HTMLAttributes }) => ['span', mergeAttributes(HTMLAttributes, { 'data-ipa': '' })],
  addNodeView: () => ReactNodeViewRenderer(IpaView),
});

export const newIpa = (accent: Accent = 'RP') => ({ type: 'ipa', attrs: { text: '', accent, showAccent: false } });

// An IPA box for forms (the notebook, a definition): type, or tap the phonemic chart, British or American.
export function IpaField({ value, onChange, word }: { value: string; onChange: (v: string) => void; word?: string }) {
  const [accent, setAccent] = useState<Accent>(() => (/[ɚɝɾ]|oʊ/.test(value) ? 'GA' : 'RP'));
  const [chart, setChart] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const bare = value.replace(/^\/|\/$/g, '');
  const set = (v: string) => onChange(v ? `/${v.replace(/^\/|\/$/g, '')}/` : '');
  const insert = (sym: string) => {
    const el = inputRef.current;
    const a = el?.selectionStart ?? bare.length;
    const b = el?.selectionEnd ?? bare.length;
    set(bare.slice(0, a) + sym + bare.slice(b));
    window.setTimeout(() => {
      el?.focus();
      el?.setSelectionRange(a + sym.length, a + sym.length);
    }, 0);
  };
  return (
    <span className="ipa-field">
      <span className="ipa-field-row">
        <span className="ipa-input">
          <span className="ipa-slash">/</span>
          <input aria-label="Transcription" ref={inputRef} value={bare} placeholder="Not added yet" spellCheck={false} onChange={(e) => set(e.target.value)} onKeyDown={(e) => e.stopPropagation()} onFocus={() => setChart(true)} />
          <span className="ipa-slash">/</span>
        </span>
        <button type="button" className={'btn small-btn' + (chart ? ' on' : '')} aria-expanded={chart} onClick={() => setChart((v) => !v)}>
          Symbols
        </button>
        {word?.trim() && (
          <SayButton className="btn small-btn" icon={12} what={ipaSays(word, bare, accent)} data-tip={`Hear “${word}” (${accentLabel(accent)})`}>Listen</SayButton>
        )}
      </span>
      {chart && (
        <span className="ipa-field-chart">
          <span className="seg small-seg" role="radiogroup" aria-label="Accent">
            {(['RP', 'GA'] as const).map((a) => (
              <button key={a} type="button" role="radio" aria-checked={accent === a} className={accent === a ? 'on' : ''} onClick={() => setAccent(a)}>
                {a === 'RP' ? 'British (RP)' : 'American (GA)'}
              </button>
            ))}
          </span>
          <Chart accent={accent} onPick={insert} />
        </span>
      )}
    </span>
  );
}
