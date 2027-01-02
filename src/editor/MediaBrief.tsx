import { saidOr } from '../lib/saidOr';
// A placeholder for an asset still to be made (“picture to make” in pasted text). It sits exactly where the picture,
// recording, song or sound belongs. Clicking it opens the brief: the teacher can edit it, see what it
// uses from their daily AI allowance, and choose Generate (only then does anything run) or Upload
// instead. They can preview, try again or replace before they use it. The finished asset is saved to
// My Files like any other upload and takes the placeholder's place. Learners never see the placeholder
// or its brief.
import { lastCaught } from '../lib/caughtChoice';
import { SoundPlayer } from '../media/Player';
import { Window } from '../components/Window';
import { RowRemove } from './rowKeys';
import { Node, mergeAttributes } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { aiCallable } from '../lib/aiYes';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../lib/auth';
import { archiveAdd, resourceFolderForClass, saveSound, type ScriptLine } from '../lib/archive';
import { usePhotos } from '../components/phone/Photos';
import { whyNotPicture } from '../lib/picturePrepare';
import { uploadPicture } from '../lib/uploadPicture';
import { encodeMp3 } from '../lib/audioEncode';
import { createSpeech, recordingVoiceOptions, type SpeechVoiceOptions } from '../lib/speech';
import { spokenText } from '../lib/performanceText';
import { AiLiveLine } from '../ai/live/AiLive';
import { songBlob, songResult, startSong } from '../lib/songs';
import { sfxSamples } from '../lib/sfxAudio';
import { SFX } from '../lib/mix';
import { NSelect } from '../components/Select';
import { UiIcon } from '../components/UiIcon';
import { useEditorClass } from './context';
import { BRIEF_KINDS, briefCost, briefLabel, briefMissing, briefOf, IMAGE_SIZES, IMAGE_STYLES, KIND_NAME, sfxKey, type BriefKind, type MediaBrief, type RecordingBrief, type SongBrief } from '../lib/mediaBrief';
import { AiWeekLine, stopFor, useAiWeek, useWeekOn, type AiUse } from '../ai/week';
import './media-brief.css';
import { elementAct, registerElement, useElementAct } from './elementKinds';

/** The AI jobs a brief starts. */
const briefUses = (b: MediaBrief): AiUse[] => (b.kind === 'image' ? ['picture'] : b.kind === 'recording' ? b.lines.filter((l) => l.say.trim()).map((l): AiUse => ['speech', l.say.length]) : b.kind === 'song' ? [b.seconds < 45 ? 'songShort' : 'song'] : []);
const RATE = 24000;
const ICON: Record<BriefKind, string> = { image: 'picture', recording: 'mic', song: 'music', sound: 'bell' };
// Typing stays in the field; Escape and Tab are the window's.
const stop = (e: React.KeyboardEvent) => { if (e.key !== 'Escape' && e.key !== 'Tab') e.stopPropagation(); };

export type Made = { kind: 'image'; blob: Blob; url: string; alt: string; ai: boolean } | { kind: 'audio'; blob: Blob; url: string; title: string; script: ScriptLine[]; duration: number; ai: boolean };

// ---- Making the asset ----------------------------------------------------------------------------

async function makeImage(b: Extract<MediaBrief, { kind: 'image' }>): Promise<Made> {
  const res = await aiCallable<{ brief: MediaBrief }, { data: string; alt: string }>('briefImage', { timeout: 250000 })({ brief: b });
  const blob = await (await fetch(res.data.data)).blob();
  return { kind: 'image', blob, url: URL.createObjectURL(blob), alt: res.data.alt, ai: true };
}

const silence = (seconds: number) => new Float32Array(Math.round(seconds * RATE));
function join(parts: Float32Array[]) {
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
async function resample(x: Float32Array, from: number) {
  if (from === RATE) return x;
  const n = Math.round((x.length * RATE) / from);
  const y = new Float32Array(n);
  for (let i = 0; i < n; i++) { const t = (i * from) / RATE; const a = Math.floor(t); const f = t - a; y[i] = (x[a] ?? 0) * (1 - f) + (x[a + 1] ?? x[a] ?? 0) * f; }
  return y;
}

/** Each line spoken by its own voice, the directions shaping the delivery and never read aloud. */
async function makeRecording(b: RecordingBrief, progress: (p: number) => void, options: SpeechVoiceOptions): Promise<Made> {
  const roles = [...new Set(b.lines.map((l) => l.role.trim() || 'Speaker'))];
  const voiceOf = (role: string) => {
    const v = b.voices.find((x) => x.role.trim().toLowerCase() === role.toLowerCase());
    const named = options.voices.find(n => n.id === v?.voice || options.provider === 'OpenAI' && v?.voice.toLowerCase().includes(n.id));
    if (!named && options.provider !== 'OpenAI') throw Error(`Choose a voice for ${role} first.`);
    return { voice: (named ?? options.voices[roles.indexOf(role) % options.voices.length]).id, accent: options.supportsAccent ? v?.accent ?? '' : '', about: options.supportsDirections ? [v?.voice && !named ? v.voice : '', v?.pace ? `Pace: ${v.pace}` : '', v?.about ?? ''].filter(Boolean).join('. ') : '' };
  };
  roles.forEach(voiceOf);
  const effectAt = (where: string) => b.effects.filter((e) => e.at.toLowerCase().includes(where));
  const sfx = async (name: string) => { const k = sfxKey(name); if (!k) return null; const d = SFX.find((x) => x.k === k)?.dur ?? 1.5; return (await sfxSamples(k, RATE, Math.min(d, 4))).data; };
  const parts: Float32Array[] = [];
  const script: ScriptLine[] = [];
  for (const e of effectAt('start').concat(effectAt('before'))) { const s = await sfx(e.sound); if (s) parts.push(s, silence(0.3)); }
  const lines = b.lines.filter((l) => l.say.trim());
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const v = voiceOf(l.role.trim() || 'Speaker');
    const direction = options.supportsDirections ? [v.about, l.direction, b.pronunciation ? `Pronunciation: ${b.pronunciation}` : ''].filter(Boolean).join('. ') : '';
    const text = options.supportsDirections ? l.say : spokenText(l.say);
    const take = await createSpeech({ text, voice: v.voice, accent: v.accent, direction, expectedModel: options.model });
    const at = parts.reduce((n, p) => n + p.length, 0) / RATE;
    const samples = await resample(take.samples, take.rate);
    parts.push(samples);
    script.push({ t: at, e: at + samples.length / RATE, text: spokenText(l.say), ...(roles.length > 1 ? { who: l.role } : {}) });
    for (const e of b.effects.filter((x) => new RegExp(`\\b(after )?line ${i + 1}\\b`, 'i').test(x.at))) { const s = await sfx(e.sound); if (s) parts.push(silence(0.2), s); }
    parts.push(silence(l.pause || 0.45));
    progress((i + 1) / lines.length);
  }
  for (const e of effectAt('end').concat(effectAt('after the'))) { const s = await sfx(e.sound); if (s) parts.push(s); }
  const all = join(parts);
  const blob = await encodeMp3(all, RATE, 'standard');
  return { kind: 'audio', blob, url: URL.createObjectURL(blob), title: b.title || 'Recording', script, duration: all.length / RATE, ai: true };
}

const MAKING: Record<BriefKind, string> = { image: 'Drawing your picture…', recording: 'Recording the lines…', song: 'Setting your words to music…', sound: 'Making the sound…' };
const LENGTHS = [30, 60, 90, 120, 180];
async function makeSong(b: SongBrief, progress: (p: number) => void): Promise<Made> {
  const lyrics = b.lyrics.map((p) => `${p.part ? `[${p.part}]\n` : ''}${p.lines.join('\n')}`).join('\n\n');
  const vocals = b.vocals.toLowerCase();
  const brief = {
    title: b.title || 'Classroom song', audience: b.audience, level: b.level, language: 'English',
    style: [b.genre, b.tempo && `tempo: ${b.tempo}`].filter(Boolean).join(', ').slice(0, 200),
    delivery: /call|response/.test(vocals) ? 'Call and response' : /group|choir|children|class/.test(vocals) ? 'Group singing' : 'Solo singer',
    duration: LENGTHS.reduce((a, x) => (Math.abs(x - b.seconds) < Math.abs(a - b.seconds) ? x : a), 90),
    focus: b.keep.length ? `Keep these exactly as written: ${b.keep.join('; ')}` : '',
    prompt: [b.vocals && `Vocals: ${b.vocals}`, b.notes && `Production notes (not lyrics): ${b.notes}`].filter(Boolean).join('\n').slice(0, 2000),
    lyrics, lesson: null,
  };
  const id = 'song-' + crypto.randomUUID();
  await startSong({ id, brief, approved: true });
  const started = Date.now();
  for (;;) {
    const r = await songResult(id);
    if (r.status === 'failed') throw new Error(r.error || 'We couldn’t finish the song. Your brief is still here. Try again.');
    if (r.status === 'complete') {
      const blob = songBlob(r);
      return { kind: 'audio', blob, url: URL.createObjectURL(blob), title: brief.title, script: [], duration: brief.duration, ai: true };
    }
    if (Date.now() - started > 560000) throw new Error('The song is taking too long. Your brief is still here. Try again later.');
    progress(Math.min(0.95, (Date.now() - started) / 120000));
    await new Promise((r2) => setTimeout(r2, 3000));
  }
}

async function makeSound(b: Extract<MediaBrief, { kind: 'sound' }>): Promise<Made> {
  const k = sfxKey(b.sound);
  if (!k) throw new Error(`ELT Suite can’t make “${b.sound}” yet. Choose one of its sounds, or upload your own.`);
  const max = SFX.find((x) => x.k === k)?.dur ?? b.seconds;
  const { data } = await sfxSamples(k, RATE, Math.min(max, b.seconds));
  const blob = await encodeMp3(data, RATE, 'standard');
  return { kind: 'audio', blob, url: URL.createObjectURL(blob), title: SFX.find((x) => x.k === k)?.label ?? b.sound, script: [], duration: data.length / RATE, ai: false };
}

// ---- The brief, edited by kind ---------------------------------------------------------------------

function Field({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return <label className={'mb-field' + (wide ? ' wide' : '')}><span>{label}</span>{children}</label>;
}

function BriefForm({ b, set, voices }: { b: MediaBrief; set: (b: MediaBrief) => void; voices: SpeechVoiceOptions | null }) {
  const p = (x: Partial<MediaBrief>) => set({ ...b, ...x } as MediaBrief);
  const now = useRef(b);
  now.current = b;
  const area = (v: string, on: (v: string) => void, rows = 3, ph = '') => <textarea rows={rows} value={v} placeholder={ph} onKeyDown={stop} onChange={(e) => on(e.target.value)} />;
  const line = (v: string, on: (v: string) => void, ph = '', disabled = false) => <input value={v} placeholder={ph} disabled={disabled} onKeyDown={stop} onChange={(e) => on(e.target.value)} />;
  const catalogue = voices && voices.provider !== 'OpenAI' ? voices : null;
  const voiceRows = b.kind === 'recording' && catalogue ? [...b.voices, ...[...new Set(b.lines.map(l => l.role.trim() || 'Speaker'))].filter(role => !b.voices.some(v => v.role.trim().toLowerCase() === role.toLowerCase())).map(role => ({ role, voice: '', accent: '', pace: '', about: '' }))] : b.kind === 'recording' ? b.voices : [];
  if (b.kind === 'image') return (
    <div className="mb-form">
      <Field label="Style"><NSelect value={IMAGE_STYLES.find((s) => s.name.toLowerCase() === b.style.toLowerCase())?.name ?? ''} onChange={(e) => p({ style: e.target.value })}><option value="">Choose a style…</option>{IMAGE_STYLES.map((s) => <option key={s.key} value={s.name} title={s.about}>{s.name}</option>)}</NSelect></Field>
      <Field label="Shape"><NSelect value={b.size} onChange={(e) => p({ size: e.target.value })}>{IMAGE_SIZES.map((s) => <option key={s}>{s}</option>)}</NSelect></Field>
      <Field label="For"><NSelect value={b.use} onChange={(e) => p({ use: e.target.value as 'screen' | 'print' })}><option value="screen">Screen</option><option value="print">Print</option></NSelect></Field>
      <Field label="Scene" wide>{area(b.scene, (v) => p({ scene: v }), 5, 'Where we’re looking from, where people and things are, what each person is doing, and the clues learners must see')}</Field>
      <Field label="Must not appear" wide>{area(b.absent, (v) => p({ absent: v }), 2)}</Field>
      <Field label="Alt text" wide>{line(b.alt, (v) => p({ alt: v }))}</Field>
      <Field label="Learner version">{line(b.variant, (v) => p({ variant: v }), 'A or B (optional)')}</Field>
      {b.variant && <><Field label="The same in both versions" wide>{area(b.same, (v) => p({ same: v }), 2)}</Field><Field label={`Only in version ${b.variant}`} wide>{area(b.only, (v) => p({ only: v }), 2)}</Field></>}
    </div>
  );
  if (b.kind === 'recording') return (
    <div className="mb-form">
      <Field label="Title" wide>{line(b.title, (v) => p({ title: v }))}</Field>
      <div className="mb-wide mb-sub">Voices</div>
      {catalogue && <p className="mb-wide hint">Choose a {catalogue.provider} voice for each speaker.{!catalogue.supportsDirections && ' These voices don’t follow notes on pace, direction or pronunciation, but your notes stay in the brief.'}</p>}
      {voiceRows.map((v, i) => (
        <div key={i} className="mb-row wide">
          {line(v.role, (x) => p({ voices: voiceRows.map((y, k) => (k === i ? { ...y, role: x } : y)) }), 'Role')}
          {catalogue ? <NSelect aria-label={`Voice for ${v.role || 'speaker ' + (i + 1)}`} value={catalogue.voices.some(x => x.id === v.voice) ? v.voice : ''} onChange={e => p({ voices: voiceRows.map((y, k) => k === i ? { ...y, voice: e.target.value } : y) })}><option value="">Choose a voice…</option>{catalogue.voices.map(x => <option key={x.id} value={x.id}>{x.label}{x.nativeAccent ? ` · ${x.nativeAccent}` : ''}</option>)}</NSelect> : line(v.voice, (x) => p({ voices: voiceRows.map((y, k) => (k === i ? { ...y, voice: x } : y)) }), 'Voice')}
          {line(v.accent, (x) => p({ voices: voiceRows.map((y, k) => (k === i ? { ...y, accent: x } : y)) }), 'Accent', !voices?.supportsAccent)}
          {line(v.pace, (x) => p({ voices: voiceRows.map((y, k) => (k === i ? { ...y, pace: x } : y)) }), 'Pace', !voices?.supportsDirections)}
        </div>
      ))}
      <button type="button" className="btn link small mb-wide" onClick={() => p({ voices: [...b.voices, { role: '', voice: '', accent: '', pace: '', about: '' }] })}>Add a voice</button>
      <div className="mb-wide mb-sub">Script <span className="hint">The direction changes how the voice speaks, not the words.</span></div>
      {b.lines.map((l, i) => (
        <div key={i} className="mb-row mb-line wide" data-row>
          {line(l.role, (x) => p({ lines: b.lines.map((y, k) => (k === i ? { ...y, role: x } : y)) }), 'Role')}
          {line(l.say, (x) => p({ lines: b.lines.map((y, k) => (k === i ? { ...y, say: x } : y)) }), 'Words to be spoken')}
          {line(l.direction, (x) => p({ lines: b.lines.map((y, k) => (k === i ? { ...y, direction: x } : y)) }), 'Direction', !voices?.supportsDirections)}
          <RowRemove name="line" label="Remove this line" onRemove={() => p({ lines: b.lines.filter((_, k) => k !== i) })} onUndo={() => { const n = now.current; if (n.kind === 'recording') set({ ...n, lines: [...n.lines.slice(0, i), l, ...n.lines.slice(i)] }); }} />
        </div>
      ))}
      <button type="button" className="btn link small mb-wide" onClick={() => p({ lines: [...b.lines, { role: b.lines[b.lines.length - 2]?.role ?? '', say: '', direction: '', pause: 0 }] })}>Add a line</button>
      <Field label="Pronunciation notes" wide>{area(b.pronunciation, (v) => p({ pronunciation: v }), 2)}</Field>
      <Field label="Sound effects (sound @ where, one on each line)" wide>{area(b.effects.map((e) => `${e.sound} @ ${e.at}`).join('\n'), (v) => p({ effects: v.split('\n').filter((x) => x.trim()).map((x) => { const [s, at] = x.split('@'); return { sound: (s ?? '').trim(), at: (at ?? '').trim() }; }) }), 2, 'doorbell @ before line 1')}</Field>
    </div>
  );
  if (b.kind === 'song') return (
    <div className="mb-form">
      <Field label="Title" wide>{line(b.title, (v) => p({ title: v }))}</Field>
      <Field label="Learners"><NSelect value={b.audience} onChange={(e) => p({ audience: e.target.value })}>{['Young learners', 'Teenagers', 'Adults'].map((x) => <option key={x}>{x}</option>)}</NSelect></Field>
      <Field label="Level"><NSelect value={b.level} onChange={(e) => p({ level: e.target.value })}>{['Pre-A1', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map((x) => <option key={x}>{x}</option>)}</NSelect></Field>
      <Field label="Length (seconds)"><NSelect value={String(LENGTHS.reduce((a, x) => (Math.abs(x - b.seconds) < Math.abs(a - b.seconds) ? x : a), 90))} onChange={(e) => p({ seconds: Number(e.target.value) })}>{LENGTHS.map((x) => <option key={x}>{x}</option>)}</NSelect></Field>
      <Field label="Genre">{line(b.genre, (v) => p({ genre: v }))}</Field>
      <Field label="Tempo">{line(b.tempo, (v) => p({ tempo: v }))}</Field>
      <Field label="Vocals">{line(b.vocals, (v) => p({ vocals: v }))}</Field>
      <Field label="Lyrics (start each part with a [Part] line)" wide>{area(b.lyrics.map((x) => `${x.part ? `[${x.part}]\n` : ''}${x.lines.join('\n')}`).join('\n\n'), (v) => p({ lyrics: v.split(/\n\s*\n/).map((block) => { const ls = block.split('\n'); const m = /^\[(.+)\]$/.exec(ls[0]?.trim() ?? ''); return { part: m?.[1] ?? '', lines: (m ? ls.slice(1) : ls) }; }) }), 8)}</Field>
      <Field label="Words to keep exactly (one on each line)" wide>{area(b.keep.join('\n'), (v) => p({ keep: v.split('\n') }), 2)}</Field>
      <Field label="Production notes (never sung)" wide>{area(b.notes, (v) => p({ notes: v }), 2)}</Field>
    </div>
  );
  return (
    <div className="mb-form">
      <Field label="Sound"><NSelect value={sfxKey(b.sound)} onChange={(e) => p({ sound: e.target.value })}><option value="">{b.sound ? `“${b.sound}” (not available)` : 'Choose a sound…'}</option>{SFX.map((x) => <option key={x.k} value={x.k}>{x.label}</option>)}</NSelect></Field>
      <Field label="Seconds"><input type="number" min={0.2} max={30} step={0.1} value={b.seconds} onKeyDown={stop} onChange={(e) => p({ seconds: Number(e.target.value) || 1 })} /></Field>
      <Field label="Where the sound plays" wide>{line(b.plays, (v) => p({ plays: v }))}</Field>
    </div>
  );
}

// ---- The dialog -----------------------------------------------------------------------------------

export function BriefDialog({ brief, onBrief, onUse, onClose }: { brief: MediaBrief; onBrief: (b: MediaBrief) => void; onUse: (m: Made) => Promise<void>; onClose: () => void }) {
  const [b, setB] = useState(brief);
  const [busy, setBusy] = useState('');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [made, setMade] = useState<Made | null>(null);
  const [voices, setVoices] = useState<SpeechVoiceOptions | null>(null);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (brief.kind !== 'recording') return;
    let alive = true;
    recordingVoiceOptions().then(value => { if (alive) setVoices(value); }).catch(e => { if (alive) setError(saidOr(e)); });
    return () => { alive = false; };
  }, [brief.kind]);
  useEffect(() => () => { if (made) URL.revokeObjectURL(made.url); }, [made]);
  const missing = briefMissing(b), week = useAiWeek(), weekOn = useWeekOn();
  const set = (x: MediaBrief) => { setB(x); onBrief(x); };
  const generate = async () => {
    setError(''); setBusy(MAKING[b.kind as BriefKind]); setProgress(0);
    try {
      if (b.kind === 'recording' && !voices) throw Error('We couldn’t load the voices. Close this window and open it again.');
      const m = b.kind === 'image' ? await makeImage(b) : b.kind === 'recording' ? await makeRecording(b, setProgress, voices!) : b.kind === 'song' ? await makeSong(b, setProgress) : await makeSound(b);
      setMade(m);
    } catch (e) {
      setError((saidOr(e, 'We couldn’t make the recording.')) + ' Your brief is still here.');
    } finally { setBusy(''); }
  };
  const upload = async (f: File | undefined) => {
    if (!f) return;
    setError('');
    if (b.kind === 'image' ? !f.type.startsWith('image/') : !f.type.startsWith('audio/')) { setError(b.kind === 'image' ? 'Choose a picture file.' : 'Choose a sound file.'); return; }
    const url = URL.createObjectURL(f);
    if (b.kind === 'image') setMade({ kind: 'image', blob: f, url, alt: b.alt, ai: false });
    else {
      const duration = await new Promise<number>((res) => { const a = new Audio(url); a.onloadedmetadata = () => res(a.duration || 0); a.onerror = () => res(0); });
      setMade({ kind: 'audio', blob: f, url, title: briefLabel(b), script: [], duration, ai: false });
    }
  };
  const photos = usePhotos(([f]) => void upload(f), { title: 'Use your own picture' });
  const use = async () => {
    if (!made) return;
    setBusy('Saving to My Files…'); setError('');
    try { await onUse(made); } catch (e) { setError(whyNotPicture(e, 'We couldn’t save the file. Check your connection and try again. What you made is still here.')); setBusy(''); }
  };
  return (
    <Window title={`${KIND_NAME[b.kind as BriefKind]} to make`} sub={b.kind === 'image' && b.variant ? `Teachers only · ${b.variant}` : 'Teachers only'} steady className="mb-dialog" contained="keys" outsideCloses={false} onClose={onClose} closeDisabled={!!busy}
      note={made ? undefined : weekOn ? <AiWeekLine uses={briefUses(b)} /> : briefCost(b)}
      actions={<>
        {made ? <>
          <button type="button" className="btn" disabled={!!busy} onClick={() => setMade(null)}>Edit the brief</button>
          <button type="button" className="btn" disabled={!!busy} onClick={() => (b.kind === 'image' ? photos.open() : file.current?.click())}>Upload instead</button>
          {made.ai && <button type="button" className="btn" disabled={!!busy} onClick={() => void generate()}>Try again</button>}
          <button type="button" className="btn primary" disabled={!!busy} onClick={() => void use()}>Use this</button>
        </> : <>
          <button type="button" className="btn" disabled={!!busy} onClick={() => (b.kind === 'image' ? photos.open() : file.current?.click())}>Upload instead</button>
          <button type="button" className="btn primary" disabled={!!busy || missing.length > 0 || b.kind === 'recording' && !voices || !!stopFor(week, briefUses(b))} onClick={() => void generate()}>Generate</button>
        </>}
      </>}>
      {b.kind === 'image' && b.placement && <p className="mb-placement">{b.size} · {b.placement.widthMm} × {b.placement.heightMm} mm on paper · {b.style || 'Choose a style'}</p>}
        {made ? (
          <div className="mb-result">
            {made.kind === 'image' ? <img src={made.url} alt={made.alt} /> : <SoundPlayer url={made.url} title="Your recording" />}
            <p className="hint">{made.ai ? 'Check the result carefully. You can try again or upload your own.' : 'This is your own file. AI didn’t make it.'}</p>
          </div>
        ) : <BriefForm b={b} set={set} voices={voices} />}
        {!made && b.kind === 'recording' && !voices && !error && <p role="status">Loading available voices…</p>}
        {!made && missing.length > 0 && <p className="mb-missing">Add {missing.join(', ')} first.</p>}
        {busy && <div className="mb-busy"><AiLiveLine>{busy}</AiLiveLine>{progress > 0 && <progress aria-label="Progress" value={progress} max={1} />}</div>}
        {error && <p className="error" role="alert">{error}</p>}
        {b.kind === 'image' ? photos.fields : <input ref={file} type="file" hidden accept="audio/*" onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ''; }} />}
    </Window>
  );
}

// ---- The placeholder in the editor ----------------------------------------------------------------

function BriefView({ node, updateAttributes, editor, getPos, selected }: NodeViewProps) {
  const [open, setOpen] = useState(false);
  useElementAct(getPos, { open: () => setOpen(true) });
  const { classId } = useEditorClass();
  const { user } = useAuth();
  const b = briefOf(node.attrs.brief as Record<string, unknown>);
  if (!editor.isEditable) return <NodeViewWrapper as="span" className="mb-hidden" />;
  const place = async (m: Made) => {
    if (!user || !classId) throw new Error('no class');
    const pos = typeof getPos === 'function' ? getPos() : null;
    if (pos == null) return;
    const folder = await resourceFolderForClass(user.uid, classId, '');
    let replacement: Record<string, unknown>;
    if (m.kind === 'image') {
      const src = await uploadPicture(classId, m.blob, 'standard', briefLabel(b), folder);
      replacement = { type: 'picture', attrs: { id: node.attrs.id || crypto.randomUUID(), src, alt: m.alt || b.kind === 'image' && b.alt || '', generatedBrief: b, ...(b.kind === 'image' && b.placement ? { placement: b.placement, w: Math.round(b.placement.widthMm * 300 / 46) } : {}) } };
    } else {
      const { mediaId, bytes } = await saveSound(classId, m.blob, { title: m.title, script: m.script, duration: m.duration });
      const archiveId = await archiveAdd(user.uid, { kind: 'audio', name: m.title, folder, tags: [], size: Math.round((bytes * 4) / 3), home: { classId, mediaId }, script: m.script, duration: m.duration });
      replacement = { type: 'inlineMedia', attrs: { media: mediaId, archiveId, kind: 'audio', title: m.title, scriptMode: m.script.length ? 'show' : 'none', size: 'm', caught: lastCaught() } };
    }
    const $pos = editor.state.doc.resolve(pos);
    const alone = $pos.parent.type.name === 'paragraph' && $pos.parent.childCount === 1;
    if (m.kind === 'audio' && alone) {
      // A recording alone on its line becomes a full-width player in the same place.
      editor.chain().insertContentAt({ from: $pos.before(), to: $pos.after() }, { ...replacement, type: 'media' }).run();
    } else editor.chain().insertContentAt({ from: pos, to: pos + node.nodeSize }, replacement).run();
    setOpen(false);
  };
  return (
    <NodeViewWrapper as="span" className={'mb-chip k-' + b.kind + (selected ? ' is-selected' : '')} contentEditable={false}>
      <button type="button" className="mb-chip-btn" onDoubleClick={() => setOpen(true)} title="Double-click to open the brief">
        <UiIcon name={ICON[b.kind as BriefKind]} />
        <span className="mb-chip-l">{briefLabel(b)}</span>
        <span className="mb-chip-tag">To make{b.kind === 'image' && b.variant ? ` · ${b.variant}` : ''}</span>
      </button>
      {open && <BriefDialog brief={b} onBrief={(x) => updateAttributes({ brief: x })} onUse={place} onClose={() => setOpen(false)} />}
    </NodeViewWrapper>
  );
}

export const MediaBriefNode = Node.create({
  name: 'mediaBrief',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes: () => ({ id: { default: null }, brief: { default: null } }),
  parseHTML: () => [{ tag: 'span[data-media-brief]' }],
  renderHTML: ({ HTMLAttributes }) => ['span', mergeAttributes(HTMLAttributes, { 'data-media-brief': '' })],
  addNodeView: () => ReactNodeViewRenderer(BriefView),
});

export { BRIEF_KINDS };

registerElement('mediaBrief', {
  name: (n) => KIND_NAME[briefOf(n.attrs.brief as Record<string, unknown>).kind as BriefKind] + ' to make',
  choices: ({ pos }) => [{ type: 'button', label: 'Open the brief', run: () => elementAct(pos, 'open') }],
});
