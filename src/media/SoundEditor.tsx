import { useSoundTurn } from '../lib/useSoundTurn';
import { tapWords } from '../lib/tapWords';
import { FileName } from '../components/FileName';
import { Choice, Do, Flip, Row, StretchActions } from './PaneRows';
import { ReadArt, SongArt, SpeechArt, UploadArt } from './startCards';
import { MicWindow, ReadWindow, StartScreen } from './RecordingStart';
import { NewMedia, type NewKind } from './NewMedia';
import { keyLabel } from '../lib/keys';
import { hintOf, pressed, tipOf, useShortcutPlace, type ShortcutId } from '../lib/shortcuts';
import { openShortcuts } from '../components/Shortcuts';
import { useThemePref } from '../lib/theme';
import type { DocumentMenuItem } from '../components/DocumentMenuBar';
import { SidePaneLayout, usePanels } from '../components/SidePane';
import { NSelect } from '../components/Select';
import { RecordingTranscript } from './RecordingTranscript';
import { effectCaption, recordingEditorUrl, recordingScript } from '../lib/recordingScript';
import { expandSavedSongScript } from '../lib/songScript';
import { transcribeRecording, type SpeechTake } from '../lib/speech';
import { nextSpeaker, transcriptTimeline } from '../lib/transcriptTimeline';
import { askDiscard, askLeave, useUnloadWarning } from './unsavedWork';
import { useNavigate } from 'react-router-dom';
import { openInVideo } from '../video/openHere';
import { goesOn } from './away';
import { encodeAhead } from './encodeAhead';
import { heardOf } from './heardOf';
import { drafts, flagDrafts, freeDrafts, holdDraft, whenKept, type Draft } from './draftStore';
import { AiMark } from '../components/AiMark';
import { useMaker, useMakerShown, type SongMade } from './make/maker';
import { MakeAgain, WayNow } from './MakeAgain';
import { freshAgain, overlaps, ROOM_GAINS, roomTrack, setOverlap, voicedLines, wayOf, wholeAgain, type AgainLine } from '../lib/remake';
import type { Way } from '../lib/listeningWays';
import { songTimeline } from '../lib/songTimeline';
import { useEditorLeft } from './returnFocus';
import { EffectMenu } from './EffectMenu';
import { CountIn, letGo as letMicGo, MicInput, MicMeter, micError, openMic, Prompter, useCountChoice, useCountIn, useMicCheck, type Mic } from './TakeCheck';
import { addTime, clearPart, closeGap, cutTime, fitStretch, keepPlace, takeSilence } from '../lib/timelineEdits';
import { addRepeats, canEven, MOST_POINTS, nextMarker, pausePoints, savedPoints, shortenPauses, slower, slowName, type Span } from '../lib/listening';
import { evenGain } from '../lib/loudness';
import { dayName, firstWords } from '../lib/recordingName';
import { replacePart, sayParts, type SayPart } from '../lib/resay';
import { nothingToTidy, tidied, tidyPlan, tidyUp, toTidy } from '../lib/tidy';
import { exactMp3, fileName, scriptFile, srtFile, vttFile, wavFile } from '../lib/soundFiles';
import { BeforeAfter, DipLine, lengthWords, Levels, levelKey, ListeningTools, MarkerCard, NoiseFiner, SlowerWindow, useVoices, type FileKind, type Level, type Sample } from './ListeningTools';
import { speechTimeline, type SpeechInsertion } from '../lib/speechTimeline';
import { Fragment, lazy, Suspense, type ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
const ShareMedia = lazy(() => import('../components/ShareDialog').then((m) => ({ default: (p: { item: ArchiveItem; onClose: () => void }) => <m.ShareDialog what={m.shareOfMedia(p.item)} onClose={p.onClose} /> })));
// Record with others opens the Record together window; it loads only when asked for.
const RecordTogether = lazy(() => import('../pages/StudioSession').then((m) => ({ default: m.RecordTogether })));
import { bufferOf, decodeSound, reduceEcho, toMono, type NoiseLevel, type PeakIndex } from '../lib/sound';
import { samplesOf, sfxSamples, useMySfx } from '../lib/sfxAudio';
import { clipEnd, clipLen, DIPS, dipDb, mixdown, projectLen, SFX, soundOf, speechDips, stackRows, VOICE_FX, type Clip, type Dip, type Line, type Marker, type Project, type Track, type VoiceFx } from '../lib/mix';
import { atRate, encodeMp3, encodeSoFar, savedQ, SOUND_QUALITY, type SoundQuality } from '../lib/audioEncode';
import { backgroundOf, cleanNoise, cleanPart, openMixer, stretched, type Mixer, type Wave } from '../lib/soundJobs';
import { useLiveMix } from './useLiveMix';
import { SayAgain, SayAgainButton, type NewTake } from './SayAgain';
import { MixPlayer } from './mixPlayer';
import { drawWave, sourcePeaks } from './wave';
import { KeepEditing, keptOrAsk, makeFiles as filesOf, storeNew, type Made } from './newRecording';
import { lostTracks, parseProject, saveTracks, type OpenedProject, type TrackRef } from './trackStore';
import { type ArchiveItem, archiveGet, ChangedElsewhere, dropMedia, freshStems, loadManifest, markUsed, newArchiveId, nameStems, replaceSound, usesOf, formatBytes, keptStems, saveStems, type PausePoint, type SongStemBlobs, type StemSource, type ScriptLine } from '../lib/archive';
import { useAuth } from '../lib/auth';
import { useAppOn } from '../lib/admin';
import { AddToLesson } from '../tools/AddToLesson';
import { newId } from '../lib/tasks';
import { askChoice, askText } from '../lib/ask';
import { useLeaveGuard } from '../lib/leaveGuard';
import { EditorBar, EditorTool, useMediaPlace } from './EditorBar';
import { EditorBusy, EditorNote } from './EditorNote';
import { makeKeeper, Moved, settleFor, Stuck, type Why } from './keeper';
import { askGoWithout, NOT_KEPT } from './unsavedWork';
import { showToast } from '../components/Window';
import { getDoc, doc as docRef } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { chooseStretch, ClipBox, HEAD_W, Playhead, PlayIcon, PlusIcon, Ruler, Stretch, short, TrackHead, Transport, zoomWheel } from './Timeline';

import { openMenu, type MenuItem } from '../components/ContextMenu';
import { SuggestionInput } from '../components/SuggestionInput';

// The Sound editor, laid out like audio software. Voice tracks hold clips: split them (Ctrl B),
// move them, trim their edges, drag their top corners to fade, and give each its own volume and
// voice effect (on the phone, radio, far away…). A lane below holds sound effects, which may
// overlap. The script lane holds lines with a start and an end, which never overlap. Bring in
// more files, or record a new track while the others play. Undo, and the usual shortcuts.

// extra: more tracks to start with (a recording session: one per person), each at its own time.
export type SoundSource = { /** How its AI voices speak, as it was saved. */ way?: Way; /** A lesson's own listening, all of it AI voices. */ aiMade?: boolean; /** Its separate tracks couldn’t be opened: a change to it is kept as a new recording, so they aren’t lost. */ mixOnly?: boolean; /** The recording’s own name, when it isn’t the first track’s. */ title?: string; opened?: OpenedProject; songStems?:boolean;songVocalsMuted?:boolean; timedScript?: ScriptLine[]; blank?: boolean; buffer: AudioBuffer; name: string; marks?: number[]; script?: string[]; roomDb?: number; recorded?: boolean; file?: File; extra?: { name: string; buffer: AudioBuffer; at: number }[]; at?: number };
export type SavedSound = { mediaId: string; archiveId: string; title: string; script: ScriptLine[] };
export type Use = { cls: string; lesson: string; task: string };
export type ReplaceTarget = { name: string; /** Its file in My Files, with the version that is open: it keeps itself. None: it is only in a lesson, and changes there when the teacher says so. */ file?: { archiveId: string; v: number }; uses: () => Promise<Use[]>; /** Whether a newer version has been saved since this one was opened. */ changed?: () => Promise<boolean>; /** Gives the name it has now. */ run: (blob: Blob, meta: { title?: string; script: ScriptLine[]; duration: number; stemSource?:StemSource; project?: string; pauses?: PausePoint[]; way?: Way }, onProgress: (p: number) => void) => Promise<string | void> };
const OVERLAPS = ['full', 'less', 'off'] as const;
const PLAIN = ' We couldn’t put the voices over each other, so people take turns and there is no room sound.';

// Whether the teacher keeps the script open: their last choice in this browser, '' until they have made one.
const scriptChoice = (): 'open' | 'closed' | '' => { try { const v = localStorage.getItem('ll.scriptPanel'); return v === 'open' || v === 'closed' ? v : ''; } catch { return ''; } };
type Progress = { stage: string; p: number };
type Picked = { kind: 'clip'; track: string; id: string } | { kind: 'line'; id: string } | { kind: 'track'; id: string } | { kind: 'marker'; id: string } | null;

const SCRIPT_READY = 'The script is ready. Check the names and the words.';

const newTrack = (name: string, kind: Track['kind'] = 'voice'): Track => ({ id: newId(), name, kind, clips: [], gain: 1, mute: false, solo: false, noise: 0, echo: 0 });

// rec: which recording this is, for its draft: its media id, or 'new'.
type EditorProps = { /** The task, lesson or page a new recording is for: its name until it has words. */ about?: string; source: SoundSource; classId: string; onSaved: (s: SavedSound, leaving?: boolean, /** The teacher is on the way somewhere else: go nowhere. */ going?: boolean) => void; onBack: () => void; backLabel: string; folder?: string; replace?: ReplaceTarget; onSaveScript?: (lines: ScriptLine[]) => Promise<void>; rec?: string; /** What puts it where it was made for (“Add”): it is kept in My Files either way. */ add?: string; /** It has been put in My Files. */ onKept?: () => void; /** Where a video chosen here goes, when it isn't to video mode's own page. */ onOpenVideo?: (f: File) => void };

const lengthOf = (p: Project) => { const t = Math.round(projectLen(p)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };

// The editor, after a look for work on this recording that was never saved: then it asks whether to carry on.
export function SoundEditor(props: EditorProps) {
  const { user } = useAuth();
  const uid = user?.uid;
  const rec = props.rec ?? 'new';
  const [ready, setReady] = useState<{ source: SoundSource; draft?: Draft } | null>(null);
  const looked = useRef(false);
  useEffect(() => {
    if (!uid || looked.current) return;
    looked.current = true;
    const plain = () => setReady({ source: props.source });
    if (rec === 'new' && props.source.opened) return plain(); // made elsewhere and handed over: this is what to work on
    void (async () => {
      const [d] = await freeDrafts(uid, rec);
      const kept = d && (await drafts.open(d));
      if (!d) return plain();
      if (!kept) return await drafts.remove(d), plain();
      const n = d.project.tracks.filter((t) => t.clips.length).length;
      const a = await askChoice(`Carry on with your unsaved recording? You last worked on “${d.title.trim() || 'Recording'}” ${whenKept(d.at)}. The recording has ${n} ${n === 1 ? 'track' : 'tracks'} and is ${lengthOf(d.project)} long.`, { ok: 'Carry on', alt: 'Start again', cancel: '', foot: 'The recording is kept in this browser until it’s in My Files, or you start again.' });
      if (a === 'alt') return await drafts.remove(d), plain();
      setReady({ draft: d, source: { recorded: true, name: d.title, buffer: new AudioBuffer({ length: 1, sampleRate: d.rate }), opened: { project: d.project, ...kept, refs: d.refs, rate: d.rate } } });
    })().catch(plain); // no drafts in this browser: the editor works as it does without them
  }, [uid]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!ready) return <div className="daw sx" data-own-keys="" />;
  return <Editor {...props} source={ready.source} draft={ready.draft} rec={rec} />;
}

function Editor({ source, classId, onSaved, onBack, backLabel, folder = '', replace, onSaveScript, rec: recId, draft, onOpenVideo, add, onKept, about }: EditorProps & { rec: string; draft?: Draft }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const rate = source.buffer.sampleRate;
  const making = useMakerShown();
  const [together, setTogether] = useState(false);

  // ------------------------------------------------------------ sources (the raw sounds)
  const sources = useRef<Record<string, Float32Array>>({});
  const names = useRef<Record<string, string>>({});
  const [srcVer, bumpSrc] = useState(0);
  const mySfx = useMySfx();
  const addSource = (id: string, data: Float32Array, name: string) => {
    sources.current[id] = data;
    names.current[id] = name;
    bumpSrc((n) => n + 1);
  };
  const first = useMemo(() => {
    const d = toMono(source.buffer);
    sources.current.main = d;
    names.current.main = source.name;
    return d;
  }, [source.buffer, source.name]);
  const length0 = first.length / rate;

  // ------------------------------------------------------------ the project, with undo
  const initial = useMemo<Project>(() => {
    // A saved recording with its tracks: back exactly as it was.
    if (source.opened) {
      for (const [id, d] of Object.entries(source.opened.sources)) { sources.current[id] = d; names.current[id] = source.opened.names[id] ?? 'Track'; }
      if (source.opened.project.tracks.some((t) => t.clips.some((c) => c.src === 'silence'))) { sources.current.silence = new Float32Array(Math.round(rate * 120)); names.current.silence = 'Silence'; }
      return source.opened.project;
    }
    const voice:Track = { ...(source.songStems?{songRole:'vocals' as const}:{}), ...newTrack(source.extra || source.at !== undefined ? source.name : 'Speaker 1'), mute:source.songVocalsMuted??false, clips: source.blank ? [] : [{ id: newId(), src: 'main', a: 0, b: length0, at: source.at ?? 0, gain: 1, fx: '' as VoiceFx, fadeIn: 0, fadeOut: 0 }], noise: (source.roomDb !== undefined && source.roomDb > -50 ? 1 : 0) as 0 | 1 };
    const marks = source.marks ?? [];
    const texts = source.script ?? [];
    let lines: Line[] = texts.map((text, i) => {
      const a = Number.isFinite(marks[i]) ? marks[i] : (length0 * i) / Math.max(1, texts.length);
      const nextT = marks.slice(i + 1).find((m) => Number.isFinite(m));
      const b = Math.min(nextT ?? length0, a + 12, length0);
      const sp = /^\s*([A-Z][\p{L} .'-]{0,18}?)\s*:\s+(.+)$/u.exec(text);
      return { id: newId(), text: sp ? sp[2] : text, who: sp ? sp[1] : undefined, a, b: Math.max(a + 0.3, b), ...(Number.isFinite(marks[i]) ? {} : { untimed: true }) };
    });
    const extras = (source.extra ?? []).map((x, i) => {
      const id = 'extra' + i;
      sources.current[id] = toMono(x.buffer);
      names.current[id] = x.name;
      return { ...(source.songStems?{songRole:'instrumental' as const}:{}), ...newTrack(x.name), clips: [{ id: newId(), src: id, a: 0, b: x.buffer.duration, at: x.at, gain: 1, fx: '' as VoiceFx, fadeIn: 0, fadeOut: 0 }] };
    });
    const scriptTracks: Track[] = [];
    if (source.timedScript) {
      const byName = new Map<string, string>();
      const timedScript = source.songStems ? expandSavedSongScript(source.timedScript, length0) : source.timedScript;
      lines = timedScript.map((l, i) => {
        const name = l.who || voice.name;
        if (!byName.has(name)) {
          if (!byName.size) { voice.name = name; byName.set(name, voice.id); }
          else { const tr = newTrack(name); scriptTracks.push(tr); byName.set(name, tr.id); }
        }
        const a = l.t ?? (length0 * i / Math.max(1, timedScript.length));
        const b = l.e ?? timedScript[i+1]?.t ?? length0;
        return { id: newId(), text: l.text, who: source.songStems ? undefined : l.who, track: byName.get(name), a, b: Math.max(a + .05, b), ...(l.t === undefined ? { untimed: true } : {}) };
      });
    }
    return { tracks: [voice, ...extras, ...scriptTracks, newTrack('Sound effects', 'sfx')], lines, gain: 1, loud: false };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [p, setP] = useState<Project>(initial);
  // The script opens as the teacher left it. Until they have chosen, it opens when there is a script.
  const [transcriptOpen, setTranscriptOpen] = useState(() => { const c = scriptChoice(); return initial.lines.length > 0 ? c !== 'closed' : c === 'open' && !source.blank; });
  const chooseTranscript = (open: boolean) => {
    setTranscriptOpen(open);
    try { localStorage.setItem('ll.scriptPanel', open ? 'open' : 'closed'); } catch { /* fine */ }
  };
  // The raw sounds already kept with the file, so saving again only uploads new ones.
  const keptTracks = useRef(new Map<string, TrackRef>((source.opened?.refs ?? []).map((r) => [r.id, r])));
  const past = useRef<Project[]>([]);
  const future = useRef<Project[]>([]);
  const lastGroup = useRef({ g: '', t: 0 });
  const [, tick] = useState(0);
  const edit = useCallback((f: (x: Project) => Project, group?: string) => {
    setP((cur) => {
      const next = f(cur);
      if (next === cur) return cur;
      const now = performance.now();
      if (!group || lastGroup.current.g !== group || (now - lastGroup.current.t > 900 && !group.startsWith('key:'))) {
        // React may run this twice for one change: it is still one step.
        if (past.current[past.current.length - 1] !== cur) past.current.push(cur);
        future.current = [];
      }
      lastGroup.current = { g: group ?? '', t: now };
      if (past.current.length > 150) past.current.shift();
      return next;
    });
    tick((n) => n + 1);
  }, []);
  // While you record, and until that take is on its track, nothing may take the track away from under it.
  const takeOn = useRef(false);
  const recordingNow = () => { if (takeOn.current) setNote('You’re recording. Stop first, then make this change.'); return takeOn.current; };
  const undo = () => {
    if (recordingNow()) return;
    const prev = past.current.pop();
    if (!prev) return;
    future.current.push(p);
    lastGroup.current = { g: '', t: 0 };
    setP(prev);
    tick((n) => n + 1);
  };
  const redo = () => {
    if (recordingNow()) return;
    const next = future.current.pop();
    if (!next) return;
    past.current.push(p);
    lastGroup.current = { g: '', t: 0 };
    setP(next);
    tick((n) => n + 1);
  };
  const setClip = (tid: string, cid: string, patch: Partial<Clip>, group?: string) => edit((x) => ({ ...x, tracks: x.tracks.map((t) => (t.id !== tid ? t : { ...t, clips: t.clips.map((c) => (c.id === cid ? { ...c, ...patch } : c)) })) }), group);
  const setTrack = (tid: string, patch: Partial<Track>, group?: string) => edit((x) => ({ ...x, tracks: x.tracks.map((t) => (t.id === tid ? { ...t, ...patch } : t)) }), group);
  const setMarker = (id: string, patch: Partial<Marker>, group?: string) => edit((x) => ({ ...x, markers: x.markers?.map((m) => (m.id === id ? { ...m, ...patch } : m)) }), group);
  const setLine = (id: string, patch: Partial<Line>, group?: string) => edit((x) => ({ ...x, lines: x.lines.map((l) => (l.id === id ? { ...l, ...patch, ...(patch.a === undefined ? {} : { untimed: undefined }) } : l)) }), group);

  // ------------------------------------------------------------ cleaning a track (noise, echo)
  const cleaned = useRef<Record<string, Float32Array>>({});
  const cleaning = useRef<Record<string, boolean>>({});
  const [cleanBusy, setCleanBusy] = useState('');
  const variant = (src: string, noise: number, echo: 0 | 1 | 2) => `${src}~${noise}~${echo}`;
  // The sounds as heard: each track's sources with its noise and echo settings.
  const dirty = useRef(false), waiting = useRef(false); // a sound is still being cleaned; or that, or a voice measured
  const clean = useMemo(() => {
    dirty.current = false;
    const out: Record<string, Float32Array> = { ...sources.current };
    const tracks = p.tracks.map((t) => {
      if (!t.noise && !t.echo) return t;
      return {
        ...t,
        clips: t.clips.map((c) => {
          const key = variant(c.src, t.noise, t.echo);
          const raw = sources.current[c.src];
          if (!raw) return c;
          if (!cleaned.current[key]) {
            const noiseKey = variant(c.src, t.noise, 0);
            const denoised = t.noise ? cleaned.current[noiseKey] : raw;
            if (t.noise && !denoised && !cleaning.current[noiseKey]) {
              cleaning.current[noiseKey] = true;
              setCleanBusy('Cleaning up the sound…');
              void cleanNoise(raw, rate, t.noise, (q) => setCleanBusy(`Cleaning up the sound… ${Math.round(q * 100)}%`)).then((y) => {
                cleaned.current[noiseKey] = y;
                setCleanBusy('');
                bumpSrc((n) => n + 1);
              });
            }
            if (denoised) cleaned.current[key] = t.echo ? reduceEcho(denoised, rate, t.echo as NoiseLevel) : denoised;
          }
          if (!cleaned.current[key]) return (dirty.current = true), c;
          out[key] = cleaned.current[key];
          return { ...c, src: key };
        }),
      };
    });
    return { sources: out, project: { ...p, tracks } };
  }, [p, srcVer, rate]);
  // Even out voices: how loud each track is, measured in the worker and kept until its clips change.
  const [levels, setLevels] = useState<Record<string, Level>>({});
  const heard = useMemo(() => {
    if (!clean.project.tracks.some((t) => t.even && canEven(t))) return clean;
    return { ...clean, project: { ...clean.project, tracks: clean.project.tracks.map((t) => (t.even && canEven(t) && levels[t.id] ? { ...t, level: evenGain(levels[t.id].lufs) } : t)) } };
  }, [clean, levels]);
  const [dragId, setDragId] = useState(''); // the clip being moved: lifted, so it reads as in the hand
  const { mix, settled, mixer } = useLiveMix(heard, rate, !!dragId);
  const unmeasured = (t: Track) => t.even && canEven(t) && t.clips.length > 0 && levels[t.id]?.key !== levelKey(t);
  waiting.current = dirty.current || clean.project.tracks.some(unmeasured);
  const measuring = useRef(new Map<string, string>());
  useEffect(() => {
    if (dragId) return;
    for (const t of clean.project.tracks.filter(unmeasured)) {
      const key = levelKey(t);
      if (measuring.current.get(t.id) === key) continue;
      measuring.current.set(t.id, key);
      void mixer().loudness(t, clean.sources).then((lufs) => { if (measuring.current.get(t.id) === key) setLevels((x) => ({ ...x, [t.id]: { key, lufs } })); }, () => measuring.current.delete(t.id));
    }
  }, [clean, levels, dragId]); // eslint-disable-line react-hooks/exhaustive-deps
  const heardNow = useRef(heard);
  heardNow.current = heard;
  // Everything asked of the sound is in it: each track cleaned, each voice measured.
  const soundReady = async () => {
    for (let k = 0; k < 6000 && waiting.current; k++) await new Promise((r) => setTimeout(r, 100));
    return heardNow.current;
  };
  const total = Math.max(projectLen(p), 0.2);

  // ------------------------------------------------------------ playing
  const recOn = useRef(false);
  const [head, setHead] = useState(0);
  const [sel, setSel] = useState<{ a: number; b: number } | null>(null);
  const [pick, setPick] = useState<Picked>(null);
  const [loop, setLoop] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [meter, setMeter] = useState(0);
  const ctx = useRef<AudioContext | null>(null);
  const node = useRef<{ player: MixPlayer; an: AnalyserNode; until?: number } | null>(null);
  const ac = () => (ctx.current ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)());
  const stop = () => {
    node.current?.player.stop();
    node.current = null;
    setPlaying(false);
    setMeter(0);
  };
  useSoundTurn(playing, stop);
  useEffect(() => () => (stop(), void ctx.current?.close()), []);
  const wanted = useRef<[number, number?] | null>(null); // Play pressed before the first mix was ready
  const playFrom = (t: number, until?: number, buf = mix) => {
    stop();
    const c = ac();
    void c.resume();
    if (!buf) return void (wanted.current = [t, until]);
    const an = c.createAnalyser();
    an.fftSize = 1024;
    an.connect(c.destination);
    const len = buf.length / rate;
    const from = t >= len - 0.05 ? 0 : Math.max(0, t);
    const player: MixPlayer = new MixPlayer(c, an, buf, rate, from, () => node.current?.player === player && stop());
    node.current = { player, an, until };
    setPlaying(true);
  };
  // A change while playing is heard as soon as its mix is ready: the sound carries on with the old one until then.
  useEffect(() => {
    if (!mix) return;
    if (node.current) node.current.player.swap(mix);
    else if (wanted.current) playFrom(...wanted.current);
    wanted.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mix]);
  const loopRef = useRef({ loop, sel });
  loopRef.current = { loop, sel };
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const buf = new Float32Array(1024);
    const step = () => {
      const n = node.current;
      if (n && ctx.current) {
        const t = n.player.now();
        if (!recOn.current) setHead(t);
        n.an.getFloatTimeDomainData(buf);
        let pk = 0;
        for (const v of buf) pk = Math.max(pk, Math.abs(v));
        setMeter((m) => Math.max(pk, m * 0.9));
        if (n.until !== undefined && t >= n.until) {
          const { loop: lp, sel: s } = loopRef.current;
          if (lp && s) playFrom(s.a, s.b);
          else stop();
        }
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing]);
  const toggle = () => (playing ? stop() : sel && loop ? playFrom(sel.a, sel.b) : playFrom(head >= total - 0.05 ? 0 : head));
  const nudge = (d: number) => {
    const t = Math.max(0, Math.min(total, head + d));
    setHead(t);
    if (playing) playFrom(t);
  };

  // ------------------------------------------------------------ editing actions
  const found = (pk: Picked) => (pk?.kind === 'clip' ? p.tracks.find((t) => t.id === pk.track)?.clips.find((c) => c.id === pk.id) ?? null : null);
  const pickedClip = found(pick);
  const pickedTrack = pick?.kind === 'clip' || pick?.kind === 'track' ? p.tracks.find((t) => t.id === (pick.kind === 'clip' ? pick.track : pick.id)) ?? null : null;
  const pickedLine = pick?.kind === 'line' ? p.lines.find((l) => l.id === pick.id) ?? null : null;
  // Ctrl B: split the chosen clip (or every clip under the playhead) at the playhead.
  const split = (at?: number, only?: string) => {
    const t = at ?? head;
    const one = only ?? pickedClip?.id;
    edit((x) => ({
      ...x,
      tracks: x.tracks.map((tr) => ({
        ...tr,
        clips: tr.clips.flatMap((c) => {
          if (one && c.id !== one) return [c];
          if (!(t > c.at + 0.02 && t < clipEnd(c) - 0.02)) return [c];
          const cut = c.a + (t - c.at);
          return [
            { ...c, b: cut, fadeOut: 0 },
            { ...c, id: newId(), a: cut, at: t, fadeIn: 0 },
          ];
        }),
      })),
    }));
  };
  // Silence at the playhead pushes everything after it along, and shows as its own clip.
  // Silence at a point: everything after it moves along, and clips there are split.
  const withSilence = (x: Project, t: number, d: number, target: string | undefined, sil: Clip) => addTime(x, t, d, target, sil, newId);
  const needSilence = () => { if (!sources.current.silence) addSource('silence', new Float32Array(Math.round(rate * 120)), 'Silence'); };
  const silTrack = (want?: string) => (want && p.tracks.find((t) => t.id === want && t.kind === 'voice') ? want : pickedTrack?.kind === 'voice' ? pickedTrack.id : p.tracks.find((tr) => tr.kind === 'voice')?.id);
  const insertSilence = (d: number, t = head, want?: string) => {
    needSilence();
    const target = silTrack(want);
    const sil: Clip = { id: newId(), src: 'silence', a: 0, b: d, at: t, gain: 1, fx: '', fadeIn: 0, fadeOut: 0 };
    edit((x) => withSilence(x, t, d, target, sil));
    if (target) setPick({ kind: 'clip', track: target, id: sil.id });
  };
  // The silence tool: press where it goes and drag right; everything after it moves along as you drag.
  const [silMode, setSilMode] = useState(false);
  const [gap, setGap] = useState<{ t: number; d: number; track?: string } | null>(null);
  useShortcutPlace(['media']);
  // Where the keyboard is among the clips and lines: put back when the timeline is drawn again in another order.
  const root = useRef<HTMLDivElement>(null);
  const keyPlace = useRef('');
  const things = () => [...(root.current?.querySelectorAll<HTMLElement>('.sx-clip, .sx-line') ?? [])];
  const focusThing = (id: string) => things().find((x) => x.dataset.thing === id)?.focus();
  useLayoutEffect(() => {
    const id = keyPlace.current;
    keyPlace.current = '';
    if (!id) return;
    if (id.startsWith('head:')) root.current?.querySelectorAll<HTMLElement>('.sx-tname')[Number(id.slice(5))]?.focus();
    else if ((document.activeElement as HTMLElement | null)?.dataset?.thing !== id) focusThing(id);
  }, [p]);
  // The thing the keys are on goes: they move to the one after it on its track, or the one before, or the track.
  const leaveThing = (el: HTMLElement) => {
    const row = el.closest('.sx-row')!, all = things().filter((x) => x.closest('.sx-row') === row), i = all.indexOf(el);
    const names = [...(root.current?.querySelectorAll('.sx-tname') ?? [])];
    let r: Element | null = row;
    while (r && !r.querySelector('.sx-tname')) r = r.previousElementSibling;
    keyPlace.current = (all[i + 1] ?? all[i - 1])?.dataset.thing ?? 'head:' + names.indexOf(r?.querySelector('.sx-tname') as Element);
  };
  const removePicked = () => {
    if (recordingNow()) return;
    if (pick && pick.kind !== 'track') say(pick.kind === 'line' ? 'Line removed.' : pick.kind === 'marker' ? 'Marker removed.' : 'Clip removed.');
    // Taking out a silence closes the gap it made.
    if (pick?.kind === 'clip' && pickedClip?.src === 'silence') {
      const id = pickedClip.id;
      edit((x) => takeSilence(x, id));
      setPick(null);
      return;
    }
    if (pick?.kind === 'clip') edit((x) => ({ ...x, tracks: x.tracks.map((t) => (t.id === pick.track ? { ...t, clips: t.clips.filter((c) => c.id !== pick.id) } : t)) }));
    else if (pick?.kind === 'marker') edit((x) => ({ ...x, markers: x.markers?.filter((m) => m.id !== pick.id) }));
    else if (pick?.kind === 'line') edit((x) => ({ ...x, lines: x.lines.filter((l) => l.id !== pick.id) }));
    else if (pick?.kind === 'track' && p.tracks.filter((t) => t.kind === 'voice').length > 1 && pickedTrack?.kind === 'voice') edit((x) => ({ ...x, tracks: x.tracks.filter((t) => t.id !== pick.id) }));
    setPick(null);
  };
  // Shift Delete: the clip goes, and everything after it moves back to fill the gap.
  const removeAndClose = () => {
    if (!pickedClip || recordingNow()) return;
    const { project, by } = closeGap(p, pickedClip.id);
    edit(() => project);
    setPick(null);
    setNote((by ? 'Clip removed and the gap closed.' : 'Clip removed. There’s something on another track, so the gap stays.') + ` Press ${keyLabel('Mod+Z')} to restore the clip.`);
  };
  const copyClip = () => { if (pickedClip && pickedTrack) clipBoard.current = { clip: pickedClip, kind: pickedTrack.kind }; return !!pickedClip; };
  const pasteClip = () => {
    const cb = clipBoard.current, into = cb && (pickedTrack?.kind === cb.kind ? pickedTrack : p.tracks.find((t) => t.kind === cb.kind));
    if (!cb || !into) return;
    const c = { ...cb.clip, id: newId(), at: head };
    edit((x) => ({ ...x, tracks: x.tracks.map((t) => (t.id === into.id ? { ...t, clips: [...t.clips, c] } : t)) }));
    setPick({ kind: 'clip', track: into.id, id: c.id });
  };
  const duplicate = () => {
    if (!pickedClip || pick?.kind !== 'clip') return;
    const copy = { ...pickedClip, id: newId(), at: clipEnd(pickedClip) };
    edit((x) => ({ ...x, tracks: x.tracks.map((t) => (t.id === pick.track ? { ...t, clips: [...t.clips, copy] } : t)) }));
    setPick({ kind: 'clip', track: pick.track, id: copy.id });
  };
  // For the menus, which stay open after the clip they are about is picked.
  const latest = useRef({ duplicate, removePicked, removeAndClose });
  latest.current = { duplicate, removePicked, removeAndClose };
  // What just happened, or why it couldn’t: a line at the foot of the editor, for a few seconds.
  // Said to a screen reader: what a key or a button just did.
  const [said, setSaid] = useState('');
  const say = (text: string) => setSaid((was) => (was === text ? text + '\u00a0' : text)); // the same words again are said again
  const [note, setNoteText] = useState('');
  const [noteAct, setNoteAct] = useState<{ label: string; go: () => void } | null>(null);
  const noteTimer = useRef(0);
  const noteOf = useRef<Project | null>(null); // the project a note is about: it goes with the next change
  const setNote = (text: string, act: { label: string; go: () => void } | null = null, about: Project | null = null) => {
    window.clearTimeout(noteTimer.current);
    noteOf.current = about;
    setNoteText(text);
    setNoteAct(act);
    if (!act) noteTimer.current = window.setTimeout(() => setNoteText(''), 12000);
  };
  useEffect(() => () => window.clearTimeout(noteTimer.current), []);
  useEffect(() => { if (noteOf.current && noteOf.current !== p) setNote(''); }, [p]); // eslint-disable-line react-hooks/exhaustive-deps
  // The selection, cut out of every track, and said.
  const cutOut = (a: number, b: number) => {
    if (b - a < 0.02 || recordingNow()) return;
    cutRange(a, b);
    setNote(`Cut ${short(a)} – ${short(b)} from every track. Press ${keyLabel('Mod+Z')} to undo the cut.`);
  };
  // Take a stretch out of everything (clips and lines), closing the gap.
  const cutRange = (a: number, b: number) => {
    if (b - a < 0.02) return;
    edit((x) => cutTime(x, a, b, newId));
    setHead(a);
    setSel(null);
  };
  const keepRange = (a: number, b: number) => {
    if (recordingNow()) return;
    const end = total;
    // One change, so one Undo puts it all back.
    edit((x) => { const kept = end - b >= 0.02 ? cutTime(x, b, end + 1, newId) : x; return a >= 0.02 ? cutTime(kept, 0, a, newId) : kept; });
    setHead(0);
    setSel(null);
  };
  // In the chosen clip: the quiet start and end trimmed; long pauses shortened to half a second.
  const speechIn = (c: Clip) => {
    const src = heard.sources[c.src] ?? sources.current[c.src];
    if (!src) return [] as [number, number][];
    const win = Math.round(0.02 * rate);
    let pk = 0;
    for (let i = Math.round(c.a * rate); i < Math.round(c.b * rate); i += 4) pk = Math.max(pk, Math.abs(src[i] ?? 0));
    const thr = Math.max(0.015, pk * 0.06);
    const parts: [number, number][] = [];
    let on = -1;
    let quiet = 0;
    for (let i = Math.round(c.a * rate); i < Math.round(c.b * rate); i += win) {
      let m = 0;
      for (let k = i; k < Math.min(src.length, i + win); k++) m = Math.max(m, Math.abs(src[k]));
      if (m >= thr) {
        if (on < 0) on = i;
        quiet = 0;
      } else if (on >= 0 && (quiet += win) > 1.2 * rate) {
        parts.push([on / rate, (i - quiet + win) / rate]);
        on = -1;
        quiet = 0;
      }
    }
    if (on >= 0) parts.push([on / rate, Math.min(c.b, (Math.round(c.b * rate) - quiet) / rate)]);
    return parts;
  };
  const trimQuiet = () => {
    if (!pickedClip || pick?.kind !== 'clip') return;
    const s = speechIn(pickedClip);
    if (!s.length) return;
    const a = Math.max(pickedClip.a, s[0][0] - 0.25);
    const b = Math.min(pickedClip.b, s[s.length - 1][1] + 0.35);
    setClip(pick.track, pickedClip.id, { a, b, at: pickedClip.at + (a - pickedClip.a) });
  };
  const [tightened, setTightened] = useState<number | null>(null);
  const tighten = () => {
    if (!pickedClip || pick?.kind !== 'clip') return;
    const s = speechIn(pickedClip);
    if (s.length < 2) return setTightened(0);
    let at = pickedClip.at + Math.max(0, s[0][0] - 0.25 - pickedClip.a);
    const parts: Clip[] = s.map(([a, b], i) => {
      const a2 = Math.max(pickedClip.a, a - 0.25);
      const b2 = Math.min(pickedClip.b, b + 0.25);
      const c = { ...pickedClip, id: i ? newId() : pickedClip.id, a: a2, b: b2, at, fadeIn: i ? 0.01 : pickedClip.fadeIn, fadeOut: i < s.length - 1 ? 0.01 : pickedClip.fadeOut };
      at += b2 - a2;
      return c;
    });
    const shift = clipEnd(pickedClip) - at;
    edit((x) => ({ ...x, tracks: x.tracks.map((t) => (t.id !== pick.track ? t : { ...t, clips: [...t.clips.filter((c) => c.id !== pickedClip.id).map((c) => (c.at >= clipEnd(pickedClip) - 0.01 ? { ...c, at: c.at - shift } : c)), ...parts] })) }));
    setTightened(s.length - 1);
  };
  // ------------------------------------------------------------ listening tools
  const markers = p.markers ?? [];
  const pickedMarker = pick?.kind === 'marker' ? markers.find((m) => m.id === pick.id) ?? null : null;
  const [card, setCard] = useState(''); // the marker whose card is open
  const [askFirst, setAskFirst] = useState(false); // and whether it opens at its question
  const cardMarker = markers.find((m) => m.id === card);
  const flagOf = (id: string) => root.current?.querySelector<HTMLElement>(`.sx-flag[data-marker="${id}"]`);
  const addMarker = (pause = false) => {
    const m: Marker = { id: newId(), t: Math.round(Math.min(head, total) * 1000) / 1000, name: nextMarker(p), ...(pause ? { pause } : {}) };
    edit((x) => ({ ...x, markers: [...(x.markers ?? []), m] }));
    setPick({ kind: 'marker', id: m.id });
    say(`${pause ? 'Pause point' : m.name} added at ${short(m.t)}.`);
    if (pause) openMarker(m, true); // its question is ready to type
  };
  const openMarker = (m: Marker, question = false) => {
    setAskFirst(question);
    setPick({ kind: 'marker', id: m.id });
    setSel(null);
    // Its flag first comes into view.
    const s = scroller.current, x = X(m.t);
    if (s && (x < s.scrollLeft || x > s.scrollLeft + vw - 24)) s.scrollLeft = Math.max(0, x - vw / 3);
    window.setTimeout(() => setCard(m.id), 0);
  };
  const closeCard = () => { const id = card; setCard(''); window.setTimeout(() => { if (!document.activeElement || document.activeElement === document.body) flagOf(id)?.focus(); }, 0); };
  const markerDown = (m: Marker) => (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    setPick({ kind: 'marker', id: m.id });
    setSel(null);
    const x0 = e.clientX, t0 = T(x0), group = 'marker-' + m.id + '-' + Date.now();
    let moved = false;
    const mv = (ev: PointerEvent) => {
      if (!moved && Math.abs(ev.clientX - x0) < 3) return;
      if (!moved) setHeldLen(viewLen), setCard('');
      moved = true;
      setGuide(null);
      setMarker(m.id, { t: Math.max(0, Math.min(total, snap(m.t + T(ev.clientX) - t0, ev.altKey, [m.t]))) }, group);
    };
    const up = () => {
      window.removeEventListener('pointermove', mv);
      window.removeEventListener('pointerup', up);
      setHeldLen(0);
      dragged.current = moved;
    };
    dragged.current = false;
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
  };
  const dragged = useRef(false); // the click that ends a drag doesn’t open the card
  // Tidy up: the silence at both ends goes and the voices are evened out, in one step, so one Undo puts it all back.
  const voicesIn = useVoices(clean.project, clean.sources, rate);
  const plan = useMemo(() => (voicesIn && p.tracks.some((t) => t.clips.length) ? tidyPlan(clean.project, voicesIn) : null), [clean, voicesIn]); // eslint-disable-line react-hooks/exhaustive-deps
  const tidyNow = () => {
    if (!plan || nothingToTidy(plan) || transcribing || recordingNow()) return;
    stop();
    const next = tidyUp(p, plan, newId);
    edit(() => next);
    setHead(0);
    setSel(null);
    if (pick?.kind === 'clip') setPick(null); // its clip has a new id
    setNote(tidied(plan), { label: 'Undo', go: () => tidyLatest.current.undo() }, next);
  };
  const tidyLatest = useRef({ tidyNow, undo });
  tidyLatest.current = { tidyNow, undo };
  // Offered once, when a take has just ended and its script is there. The note goes with the next change.
  const [offer, setOffer] = useState(false), offered = useRef(false);
  const evenAll = (on: boolean) => edit((x) => ({ ...x, tracks: x.tracks.map((t) => (canEven(t) ? { ...t, even: on } : t)) }));
  const repeats = (how: 'line' | number) => {
    needSilence();
    const { project, added } = addRepeats(p, how, newId);
    if (!added) return setNote('Every line already has a gap.');
    edit(() => project);
    setNote(`${added} ${added === 1 ? 'gap' : 'gaps'} added. Press ${keyLabel('Mod+Z')} to remove the ${added === 1 ? 'gap' : 'gaps'}.`);
  };
  const shorten = (pauses: Span[], keep: number) => {
    const { project, count, saved } = shortenPauses(p, pauses, keep, newId);
    edit(() => project);
    setNote(`${count} ${count === 1 ? 'pause' : 'pauses'} shortened. The recording is ${lengthWords(saved)} shorter. Press ${keyLabel('Mod+Z')} to undo the change.`);
  };
  // Six seconds of one track, from the selection or the playhead, as recorded and as cleaned. Only that much is
  // cleaned, with the background of the whole sound, so it starts quickly on a long track.
  const sample = async (tr: Track): Promise<Sample | null> => {
    const clips = tr.clips.filter((c) => c.src !== 'silence' && sources.current[c.src]);
    if (!clips.length) return null;
    const end = Math.max(...clips.map(clipEnd)), len = Math.min(6, sel ? Math.max(0.5, sel.b - sel.a) : 6);
    let a = Math.max(0, Math.min(sel?.a ?? head, end - len));
    if (!clips.some((c) => c.at < a + len && clipEnd(c) > a)) a = Math.min(...clips.filter((c) => c.at >= a).map((c) => c.at));
    const parts = clips.filter((c) => c.at < a + len && clipEnd(c) > a).map((c) => {
      const s = Math.max(c.at, a), e = Math.min(clipEnd(c), a + len);
      return { c, from: Math.round((c.a + s - c.at) * rate), to: Math.round((c.a + e - c.at) * rate), at: s - a, len: e - s };
    });
    const as = (pick: (i: number) => Float32Array) => mixdown({ tracks: [{ ...tr, music: true, under: false, mute: false, solo: false, clips: parts.map((x, i) => ({ ...x.c, id: 'part' + i, src: 'part' + i, a: 0, b: x.len, at: x.at, fadeIn: 0, fadeOut: 0 })) }], lines: [], gain: 1, loud: false }, Object.fromEntries(parts.map((_, i) => ['part' + i, pick(i)])), rate, Object.fromEntries(parts.map((_, i) => ['part' + i, String(++sampleRun.current)])), len).slice(0, Math.round(len * rate));
    const raw = parts.map((x) => sources.current[x.c.src].slice(x.from, x.to));
    const done = await Promise.all(parts.map(async (x) => reduceEcho(await cleanPart(sources.current[x.c.src], rate, tr.noise, x.from, x.to), rate, tr.echo)));
    return { before: as((i) => raw[i]), after: as((i) => done[i]) };
  };
  const sampleRun = useRef(0);
  // Sound effects go on their lane at the playhead.
  const addSfx = async (k: string) => {
    const mine = k.startsWith('u:') ? mySfx.find((x) => 'u:' + x.id === k) : null;
    const fx = mine ? { k, label: mine.label, dur: mine.dur, def: undefined as number | undefined } : SFX.find((s) => s.k === k);
    if (!fx) return;
    const id = 'sfx:' + k;
    let len = fx.def ?? fx.dur;
    if (!sources.current[id]) {
      const got = mine ? { data: await samplesOf(mine.data, rate), recorded: true } : await sfxSamples(k, rate, fx.dur);
      addSource(id, got.data, fx.label);
      if (got.recorded && !fx.def) len = got.data.length / rate;
    } else if (!fx.def) len = sources.current[id].length / rate;
    let lane = p.tracks.find((t) => t.kind === 'sfx');
    const clip: Clip = { caption: effectCaption(fx.label), id: newId(), src: id, a: 0, b: len, at: head, gain: 1, fx: '', fadeIn: 0, fadeOut: 0 };
    edit((x) => {
      let tracks = x.tracks;
      if (!lane) (lane = newTrack('Sound effects', 'sfx')), (tracks = [...tracks, lane]);
      return { ...x, tracks: tracks.map((t) => (t.id === lane!.id ? { ...t, clips: [...t.clips, clip] } : t)) };
    });
    setPick({ kind: 'clip', track: lane!.id, id: clip.id });
  };
  const hearSfx = async (k: string) => {
    const mine = k.startsWith('u:') ? mySfx.find((x) => 'u:' + x.id === k) : null;
    const fx = SFX.find((s) => s.k === k);
    if (!fx && !mine) return;
    stop();
    const c = ac();
    void c.resume();
    const s = c.createBufferSource();
    const data = mine ? await samplesOf(mine.data, rate) : (await sfxSamples(k, rate, fx!.def ?? fx!.dur)).data;
    s.buffer = bufferOf(fx?.def ? data.slice(0, Math.round(fx.def * rate)) : data, rate);
    s.connect(c.destination);
    s.start();
  };
  // A script line at the playhead, up to 3 s, never over another line.
  const addVoiceTrack = (read = false) => {
    const tr = newTrack(`Speaker ${nextSpeaker(p.tracks)}`);
    edit((x) => ({ ...x, tracks: [...x.tracks.filter((t) => t.kind === 'voice'), tr, ...x.tracks.filter((t) => t.kind !== 'voice')] }));
    arm({ track: tr.id, read });
  };
  const firstVoice = p.tracks.find((t) => t.kind === 'voice')?.id ?? '';
  const lineTrack = (l: Line) => (l.track && p.tracks.some((t) => t.id === l.track) ? l.track : firstVoice);
  const addLine = (track?: string) => {
    const a = head;
    const tk = track ?? (pickedTrack?.kind === 'voice' ? pickedTrack.id : firstVoice);
    const mine = p.lines.filter((l) => lineTrack(l) === tk);
    if (mine.some((l) => a >= l.a && a < l.b)) return setNote(tapWords('There’s already a line here. Click it to change it, or move the playhead to a gap.'));
    const next = mine.filter((l) => l.a > a).sort((x, y) => x.a - y.a)[0];
    // It ends with the sound, or it would add silence to the end of the recording.
    const ends = Math.max(0, ...p.tracks.flatMap((t) => t.clips.map(clipEnd)));
    const b = Math.min(a + 3, next ? next.a : a + 3, ends - a >= 0.2 ? ends : a + 3);
    if (b - a < 0.2) return setNote('There isn’t room for a line here. Move the playhead to a longer gap.');
    const line: Line = { id: newId(), text: '', a, b, track: tk };
    edit((x) => ({ ...x, lines: [...x.lines, line] }));
    setPick({ kind: 'line', id: line.id });
    if (!panels.right) panels.toggleRight(); // its words are typed there
    window.setTimeout(() => root.current?.querySelector<HTMLElement>('.sx-line-text')?.focus(), 30);
  };
  // More files: each comes in on a track of its own, at the playhead.
  const fileIn = useRef<HTMLInputElement>(null);
  const [importBusy, setImportBusy] = useState('');
  const importFiles = async (files: FileList) => {
    for (const f of Array.from(files)) {
      if (f.type.startsWith('video/')) {
        const a = await askChoice('This is a video. Open it as a video, or use only its sound here?', { ok: 'Open as a video', alt: 'Use its sound' });
        if (a === 'cancel') continue;
        if (a === 'ok') return openAsVideo(f);
      }
      setImportBusy(`Opening ${f.name}…`);
      try {
        const b = await decodeSound(f);
        let d = toMono(b);
        if (b.sampleRate !== rate) {
          const off = new OfflineAudioContext(1, Math.ceil((d.length / b.sampleRate) * rate), rate);
          const s = off.createBufferSource();
          s.buffer = bufferOf(d, b.sampleRate);
          s.connect(off.destination);
          s.start();
          d = (await off.startRendering()).getChannelData(0).slice();
        }
        const id = newId();
        const name = f.name.replace(/\.[a-z0-9]+$/i, '');
        addSource(id, d, name);
        const clips = [{ id: newId(), src: id, a: 0, b: d.length / rate, at: head, gain: 1, fx: '' as VoiceFx, fadeIn: 0, fadeOut: 0 }];
        // The empty track a new recording starts with takes the first sound, and its name.
        if (source.blank && !hasSound) { setTitle((now) => (now === source.name ? name : now)); if (name && name !== 'Recording') { named.current = true; auto.current = false; } }
        edit((x) => {
          const empty = x.tracks.find((t) => t.kind === 'voice' && !t.clips.length && t.id !== take?.track && !x.lines.some((l) => (l.track ?? x.tracks[0].id) === t.id));
          if (empty) return { ...x, tracks: x.tracks.map((t) => (t === empty ? { ...t, name: /^Speaker \d+$/.test(t.name) ? name : t.name, clips } : t)) };
          return { ...x, tracks: [...x.tracks.filter((t) => t.kind === 'voice'), { ...newTrack(name), clips }, ...x.tracks.filter((t) => t.kind !== 'voice')] };
        });
        setRecError('');
      } catch {
        setImportBusy(`We couldn’t open ${f.name} as a sound.`);
        return;
      }
    }
    setImportBusy('');
  };
  // Record a new track while everything else plays (wear headphones).
  const [rec, setRec] = useState<{ at: number; started: number; until?: number } | null>(null);
  const panels = usePanels('ll.recording', 900);
  const [asking, setAsking] = useState(false); // New…, from the File menu
  const [micOpen, setMicOpen] = useState(false), [readOpen, setReadOpen] = useState(false); // the two windows of the start screen
  const [keeping, setKeepingState] = useState(false);
  const setKeeping = (on: boolean) => { setKeepingState(on); if (!on) takeOn.current = false; };
  // keeping: a take that has just ended, until it is on the timeline
  recOn.current = !!rec;
  // A new recording starts on its own screen until there is a sound. Deleting the only clip later doesn't bring it back.
  const [begun, setBegun] = useState(!source.blank || !!draft);
  if (!begun && !rec && p.tracks.some((t) => t.clips.length)) setBegun(true);
  const atStart = !begun;
  const recTrack = useRef('');
  const [mic, setMic] = useState<Mic>({ device: '', noise: true, echo: true, auto: false });
  const [counting, setCounting] = useCountChoice('recording');
  const count = useCountIn();
  // A track that waits to be recorded, with its settings in the panel. a and b: the stretch the take is for (else it
  // starts at the playhead); stop: where it ends by itself, so nothing after it is recorded over; old: the script
  // lines it reads again.
  type Take = { track: string; a?: number; b?: number; stop?: number; read: boolean; text: string; old: string[] };
  const [take, setTake] = useState<Take | null>(null);
  const arm = (t: Partial<Take> & { track: string }) => {
    setTake({ read: false, text: '', old: [], ...t });
    setPick({ kind: 'track', id: t.track });
    if (document.activeElement?.matches(':focus-visible')) window.setTimeout(() => root.current?.querySelector<HTMLElement>('.sx-pane .field button, .sx-pane .field select')?.focus(), 60);
  };
  const [checking, setChecking] = useState(false); // the level on the start screen, once it is asked for
  const check = useMicCheck(!!take || checking, mic);
  useEffect(() => { if (take && !(pick?.kind === 'track' && pick.id === take.track)) setTake(null); }, [pick]); // eslint-disable-line react-hooks/exhaustive-deps
  // Read from the script: over the selected stretch or the picked clip with the lines in it, else on a new track.
  const readFromScript = () => {
    const over = sel ? voiceIn(sel.a, sel.b) : pickedTrack?.kind === 'voice' ? pickedTrack : undefined;
    const part = sel ?? (pickedClip ? { a: pickedClip.at, b: clipEnd(pickedClip) } : null);
    if (!part || !over) {
      const empty = p.tracks.find((t) => t.kind === 'voice' && !t.clips.length && !p.lines.some((l) => lineTrack(l) === t.id));
      if (empty) return arm({ track: empty.id, read: true });
      return addVoiceTrack(true);
    }
    const own = p.lines.filter((l) => lineTrack(l) === over.id).sort((x, y) => x.a - y.a);
    const lines = own.filter((l) => (l.a + l.b) / 2 >= part.a && (l.a + l.b) / 2 < part.b);
    const inIt = new Set(lines);
    // It may run on into silence, but never into the next clip or line; a clip that carries on past the stretch ends it there.
    const next = [...over.clips.filter((c) => clipEnd(c) > part.b + 0.01).map((c) => Math.max(part.b, c.at)), ...own.filter((l) => !inIt.has(l) && l.a >= part.b - 0.01).map((l) => Math.max(part.b, l.a))];
    arm({ track: over.id, a: part.a, b: part.b, stop: next.length ? Math.min(...next) : undefined, read: true, text: lines.map((l) => l.text).join('\n'), old: lines.map((l) => l.id) });
  };
  // The track a stretch is about: the picked one, else the one whose script or sound is in it.
  const voiceIn = (a: number, b: number) => {
    const all = p.tracks.filter((t) => t.kind === 'voice');
    return (pickedTrack?.kind === 'voice' ? pickedTrack : undefined) ?? all.find((t) => p.lines.some((l) => lineTrack(l) === t.id && l.a < b && l.b > a)) ?? all.find((t) => t.clips.some((c) => c.at < b && clipEnd(c) > a));
  };
  const [mics, setMics] = useState<MediaDeviceInfo[]>([]);
  useEffect(() => void navigator.mediaDevices?.enumerateDevices?.().then((l) => setMics(l.filter((d) => d.kind === 'audioinput'))).catch(() => {}), []);
  // Reading a script: it shows large while recording, and Space starts the next line.
  const unmarked = useRef<Set<string>>(new Set());
  const cue = useRef(0);
  const cueAt = useRef(new Map<string, number>()); // when each line was started
  const [scriptText, setScriptText] = useState('');
  const scriptRows = (text: string) => text.split(/\n+/).map((t) => t.trim()).filter(Boolean).map((t): Line => {
    const sp = /^\s*([A-Z][\p{L} .'-]{0,18}?)\s*:\s+(.+)$/u.exec(t);
    return { id: newId(), text: sp ? sp[2] : t, who: sp ? sp[1] : undefined, a: 0, b: 0.3 };
  });
  // The lines this take reads. They join the script when it is done, in place of the ones they were.
  const [reading, setReading] = useState<{ lines: Line[]; old: string[] } | null>(null);
  const takeScript = (text: string) => {
    const add = scriptRows(text);
    const old = new Set(unmarked.current);
    unmarked.current = new Set(add.map((l) => l.id));
    edit((x) => ({ ...x, lines: [...x.lines.filter((l) => !old.has(l.id)), ...add] }));
  };
  const cueLines = reading?.lines ?? p.lines.filter((l) => unmarked.current.has(l.id));
  const nextCue = () => {
    if (!rec) return;
    const i = cue.current;
    if (i >= cueLines.length) return;
    cueAt.current.set(cueLines[i].id, rec.at + (performance.now() - rec.started) / 1000);
    cue.current = i + 1;
    tick((n) => n + 1);
  };
  const recorder = useRef<MediaRecorder | null>(null);
  const [recError, setRecError] = useState('');
  const [autoScript, setAutoScript] = useState(true);
  const [transcribing, setTranscribing] = useState(false);
  const transcriptionLock = useRef(false);
  const makeTranscript = async (clip: Clip) => {
    if (transcriptionLock.current) return;
    transcriptionLock.current = true; setTranscribing(true); setRecError('');
    try {
      const raw = sources.current[clip.src];
      if (!raw) throw Error('Pick a recorded clip first.');
      const segments = await transcribeRecording(raw.slice(Math.round(clip.a * rate), Math.round(clip.b * rate)), rate);
      edit(x => transcriptTimeline(x, clip.id, segments, newId, clip));
      setPick(null);
      if (scriptChoice() !== 'closed') setTranscriptOpen(true);
      setRecError(SCRIPT_READY);
    } catch (e) { setRecError((e as Error).message + tapWords(' Your recording is safe. To try again, click the clip and choose Write a script from this clip.')); }
    finally { transcriptionLock.current = false; setTranscribing(false); }
  };
  const startedUploadScript = useRef(false);
  useEffect(() => {
    if (startedUploadScript.current || !source.file || source.timedScript?.length || source.script?.length) return;
    const firstClip = initial.tracks.find(track => track.kind === 'voice')?.clips[0];
    if (!firstClip) return;
    startedUploadScript.current = true;
    void makeTranscript(firstClip);
    // The uploaded source is transcribed once; editing the project does not start another draft.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source.file, initial]);
  // The take as it comes in: one peak every 50 ms, drawn on the timeline straight away.
  const [livePeaks, setLivePeaks] = useState<number[]>([]);
  const liveStop = useRef<() => void>(() => {});
  // Recording over a track that has a take: that track is silent while you record, and its script shows.
  const [overTrack, setOverTrack] = useState('');
  const starting = useRef(false);
  const startRec = async () => {
    if (transcriptionLock.current || starting.current || recorder.current) return;
    starting.current = true;
    setRecError('');
    let stream: MediaStream | undefined;
    try {
      // The microphone that is being checked already, or a new one.
      stream = check.stream()?.clone() ?? await openMic(mic);
      setChecking(false);
      void navigator.mediaDevices.enumerateDevices().then((l) => setMics(l.filter((d) => d.kind === 'audioinput')));
      const target = take ? p.tracks.find((t) => t.id === take.track) : pickedTrack?.kind === 'voice' ? pickedTrack : undefined;
      const lines = take?.read ? scriptRows(take.text) : [];
      const at = take?.a ?? head, until = take?.stop;
      const over = target?.clips.length ? target.id : '';
      const quiet = over ? mixer().once({ ...heard.project, tracks: heard.project.tracks.map((t) => (t.id === over ? { ...t, mute: true } : t)) }, heard.sources) : mix;
      if (counting) {
        stop();
        setHead(at);
        if (!(await count.run())) return letMicGo(stream);
      }
      const under = await quiet;
      cueAt.current = new Map(lines.length ? [[lines[0].id, at]] : []);
      cue.current = lines.length ? 1 : 0;
      setReading(lines.length ? { lines, old: take!.old } : null);
      const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find((t) => MediaRecorder.isTypeSupported?.(t));
      const input = stream;
      const r = new MediaRecorder(input, type ? { mimeType: type } : undefined);
      const chunks: Blob[] = [];
      {
        const c = ac();
        void c.resume();
        const an = c.createAnalyser();
        an.fftSize = 1024;
        const srcN = c.createMediaStreamSource(input);
        srcN.connect(an);
        const buf = new Float32Array(1024);
        const peaks: number[] = [];
        let pk = 0, last = performance.now(), raf = 0;
        setLivePeaks([]);
        const step = () => {
          an.getFloatTimeDomainData(buf);
          for (const v of buf) pk = Math.max(pk, Math.abs(v));
          const now = performance.now();
          if (now - last >= 50) {
            while (now - last >= 50) (peaks.push(pk), (last += 50));
            pk = 0;
            setLivePeaks(peaks.slice());
            setMeter(peaks[peaks.length - 1]);
          }
          raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
        liveStop.current = () => {
          cancelAnimationFrame(raf);
          srcN.disconnect();
        };
      }
      // Recording starts a moment after pressing; line it up with what was playing.
      const latency = Math.min(0.25, (ctx.current?.baseLatency ?? 0) + (ctx.current?.outputLatency ?? 0.05)), from = performance.now();
      const ahead = encodeAhead(() => new Blob(chunks, { type: r.mimeType || 'audio/webm' }), () => (performance.now() - from) / 1000, async (said, is, off) => {
        const x = await atRate(said, is, rate);
        // Alone on its track, the recording is this take as it is: the sound learners hear can be made ahead as well.
        const alone = at === 0 && (!target || (!target.noise && !target.echo && !target.even)) && !p.tracks.some((t) => t.clips.length);
        if (alone) {
          const own = openMixer(rate), t = target ?? newTrack('');
          try { await encodeSoFar(await own.once({ ...p, tracks: [{ ...t, mute: false, clips: [{ id: 'ahead', src: 'ahead', a: latency, b: x.length / rate, at, gain: 1, fx: '', fadeIn: 0, fadeOut: 0 }] }] }, { ahead: x }), rate, quality, off); }
          finally { own.close(); }
        }
        await encodeSoFar(x, rate, 'clear', off);
      });
      r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      r.onstop = async () => {
        ahead();
        letMicGo(input);
        setKeeping(true);
        try {
          const b = await decodeSound(new Blob(chunks, { type: r.mimeType || 'audio/webm' }));
          let d = toMono(b);
          if (b.sampleRate !== rate) d = await atRate(d, b.sampleRate, rate); // as encodeAhead has it, or its work is done twice
          const id = newId();
          // The track it was recorded on, as things are now. If that has gone, the take gets a track of its own.
          const home = (x: Project) => x.tracks.find((t) => t.id === recTrack.current) ?? x.tracks.find((t) => t.kind === 'voice' && !t.clips.length);
          const newTr = newTrack(`Recording ${p.tracks.filter((t) => t.kind === 'voice').length + 1}`);
          const n = p.tracks.filter((t) => t.kind === 'voice' && t.clips.length).length + 1;
          addSource(id, d, n === 1 ? 'Recording' : `Recording ${n}`);
          const clip = { id: newId(), src: id, a: Math.min(latency, d.length / rate), b: Math.min(d.length / rate, Math.min(latency, d.length / rate) + (until === undefined ? Infinity : until - at)), at, gain: 1, fx: '' as VoiceFx, fadeIn: 0, fadeOut: 0 };
          const len = clip.b - clip.a;
          // Script lines not marked while reading share out the rest of the take.
          const marked = cueAt.current;
          const open = new Set(lines.length ? [] : unmarked.current);
          if (!lines.length) unmarked.current.clear();
          const gone = new Set(lines.length ? take!.old : []);
          setReading(null);
          edit((x) => {
            const empty = home(x), into = empty ? empty.id : newTr.id;
            // Each line starts where Space was pressed; lines not marked share out the time around them.
            const read = lines.length ? lines : x.lines.filter((l) => open.has(l.id));
            const st: number[] = read.map((l) => marked.get(l.id) as number);
            for (let k = 0; k < st.length; k++) {
              if (st[k] !== undefined) continue;
              let e = k;
              while (e < st.length && st[e] === undefined) e++;
              const from = k > 0 ? st[k - 1] : at;
              const to = e < st.length ? st[e] : at + len;
              for (let j = k; j < e; j++) st[j] = from + ((to - from) * (j - k + (k > 0 ? 1 : 0))) / (e - k + (k > 0 ? 1 : 0));
              k = e - 1;
            }
            const timed = new Map(read.map((l, k) => {
              const a = st[k];
              const b = Math.min(k + 1 < st.length ? st[k + 1] : at + len, a + 12);
              return [l.id, { ...l, a, b: Math.max(a + 0.3, b), track: into }];
            }));
            const lines2 = [...x.lines.filter((l) => !gone.has(l.id)).map((l) => timed.get(l.id) ?? l), ...(lines.length ? timed.values() : [])];
            // Over an earlier take, the new one replaces just the part it covers.
            const end = at + len;
            const tracks = empty
              ? x.tracks.map((t) => (t.id === empty.id ? { ...t, mute: false, clips: [...clearPart(t.clips, at, end, newId), clip].sort((u, v) => u.at - v.at) } : t))
              : [...x.tracks.filter((t) => t.kind === 'voice'), { ...newTr, clips: [clip] }, ...x.tracks.filter((t) => t.kind !== 'voice')];
            return { ...x, tracks, lines: lines2 };
          });
          if (autoScript && !open.size && !lines.length && !target?.music) void makeTranscript(clip);
          setOffer(!target?.music);
        } catch {
          setRecError('We couldn’t read the recording. Try again.');
        }
        setKeeping(false);
      };
      recTrack.current = target ? target.id : p.tracks.find((t) => t.kind === 'voice' && !t.clips.length)?.id ?? '';
      setOverTrack(over);
      if (under && at < under.length / rate - 0.05) playFrom(at, undefined, under);
      r.start(250);
      recorder.current = r;
      takeOn.current = true;
      setRec({ at, started: performance.now(), until });
      say('Recording.');
    } catch (e) {
      letMicGo(stream);
      setRecError(micError(e));
    } finally { starting.current = false; }
  };
  const stopRec = () => {
    liveStop.current();
    liveStop.current = () => {};
    setOverTrack('');
    recorder.current?.stop();
    recorder.current = null;
    setRec(null);
    setTake(null);
    stop();
    say('Recording stopped.');
  };
  useEditorLeft();
  // Closed while it records: the microphone is let go.
  useEffect(() => () => {
    const r = recorder.current;
    liveStop.current();
    if (r) r.onstop = null, r.stop(), letMicGo(r.stream);
  }, []);
  const latestStart = useRef(startRec);
  latestStart.current = startRec;
  const latestStop = useRef(stopRec);
  latestStop.current = stopRec;
  const [recNow, setRecNow] = useState(0);
  useEffect(() => {
    if (!rec) return;
    // The playhead goes along with the take.
    const id = window.setInterval(() => {
      const s = (performance.now() - rec.started) / 1000;
      setRecNow(s);
      setHead(rec.at + s);
      if (rec.until !== undefined && rec.at + s >= rec.until) latestStop.current();
    }, 50);
    return () => window.clearInterval(id);
  }, [rec]);

  // ------------------------------------------------------------ shortcuts
  // Tab goes along the bar, the transport, the start of every track, then the clips and lines track by track in time
  // order, then the settings. The page has them track by track, so the timeline’s part is put in order here.
  const fromThing = useRef('');
  const tab = (e: KeyboardEvent, el: HTMLElement) => {
    const box = root.current;
    if (!box || !scroller.current || !box.contains(el) || el.closest('dialog, [role="dialog"]') !== box.closest('[role="dialog"]')) return;
    const all = [...box.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, summary, [tabindex]')].filter((x) =>
      x.tabIndex >= 0 && !(x as HTMLButtonElement).disabled && x.getClientRects().length > 0 && getComputedStyle(x).visibility !== 'hidden' && !(x instanceof HTMLInputElement && x.type === 'radio' && !x.checked && box.querySelector(`input[name="${CSS.escape(x.name)}"]:checked`)));
    const inTime = all.filter((x) => x.dataset.thing).map((x) => ({ x, tr: Number(x.dataset.order), t: Number(x.dataset.at) })).sort((a, b) => a.tr - b.tr || a.t - b.t).map(({ x }) => x);
    const tl = scroller.current!, heads = all.filter((x) => tl.contains(x) && !x.dataset.thing);
    const first = all.findIndex((x) => tl.contains(x)), rest = all.filter((x) => !tl.contains(x)), before = first < 0 ? rest.length : all.slice(0, first).length;
    const order = [...rest.slice(0, before), ...heads, ...inTime, ...rest.slice(before)];
    const i = order.indexOf(el);
    if (i < 0) return;
    let to = i + (e.shiftKey ? -1 : 1);
    if (to < 0 || to >= order.length) {
      if (!box.closest('[role="dialog"]')) return; // a page of its own: on to the browser
      to = (to + order.length) % order.length;
    }
    e.preventDefault(), e.stopPropagation();
    order[to].focus();
  };
  const clipBoard = useRef<{ clip: Clip; kind: Track['kind'] } | null>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (making || together) return;
      const el = e.target as HTMLElement;
      // A question or a menu on top has the keys.
      if ([...document.querySelectorAll('.wn-back:not(.wn-hidden)')].some((x) => root.current && root.current.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING) || el.closest('[role="menu"], [role="listbox"]')) return;
      const mod = e.metaKey || e.ctrlKey;
      // While it counts in, Escape stops it and nothing else happens.
      if (e.key === 'Escape' && card && !document.querySelector('.sel-list')) {
        e.preventDefault(), e.stopPropagation();
        return closeCard();
      }
      if (el.closest('.sx-card') && !mod) return; // a card on top has its own keys
      if (count.left) return e.preventDefault(), e.stopPropagation(), void (e.key === 'Escape' && count.stop());
      if (pressed(e, 'save')) return e.preventDefault(), void (e.repeat || pressSave());
      if (saving) return;
      if (e.key === 'Tab' || (e.key === 'Enter' && el.matches('.sx-tname, .sx-clip, .sx-line'))) delete root.current?.dataset.by;
      if (e.key === 'Tab' && !mod && !e.altKey) return tab(e, el);
      // Enter on a clip or a line led into its settings: Escape leads back.
      if (e.key === 'Escape' && fromThing.current && pick?.kind !== 'track' && pick?.id === fromThing.current && el.closest('.sx-pane') && el.getAttribute('aria-expanded') !== 'true') {
        e.preventDefault(), e.stopPropagation(), focusThing(fromThing.current);
        fromThing.current = '';
        return;
      }
      // Tick boxes, choices and sliders keep only the keys that work them; in a text box every key types.
      const field = el.closest<HTMLElement>('input, textarea, select, [contenteditable=true]');
      const type = field instanceof HTMLInputElement ? field.type : '';
      if (type === 'checkbox' || type === 'radio' || type === 'range') {
        if (e.code === 'Space' || (type !== 'checkbox' && /^(Arrow|Home$|End$|Page)/.test(e.key))) return;
      } else if (field) {
        // Escape keeps the words, leaves the box and gives the keys back (a list of suggestions closes first).
        if (e.key === 'Escape' && field.closest('.daw') && field.getAttribute('aria-expanded') !== 'true') e.preventDefault(), e.stopPropagation(), field.blur();
        return;
      }
      const clipOf = pickedClip && pickedTrack ? { c: pickedClip, t: pickedTrack } : null;
      // The clip or line that shows the keyboard’s ring. After a click there is no ring, and the arrows move the playhead.
      const ringed = el.closest<HTMLElement>('.sx-clip, .sx-line');
      if (ringed?.matches(':focus-visible') && root.current?.dataset.by !== 'mouse' && !mod && !rec) {
        if (e.key === 'Enter') {
          e.preventDefault(), e.stopPropagation();
          fromThing.current = ringed.dataset.thing!;
          const to = root.current?.querySelector<HTMLElement>(pickedLine ? '.sx-line-text' : '.sx-pane :is(input, button)');
          to?.focus();
          if (to instanceof HTMLTextAreaElement) to.setSelectionRange(to.value.length, to.value.length); // on from the last word
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault(), e.stopPropagation(), setPick(null);
          let r: Element | null = ringed.closest('.sx-row');
          while (r && !r.querySelector('.sx-tname')) r = r.previousElementSibling;
          return r?.querySelector<HTMLElement>('.sx-tname')?.focus();
        }
        if (clipOf && ringed.matches('.sx-clip') && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
          e.preventDefault(), e.stopPropagation();
          const { c, t } = clipOf, by = (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 1 : 0.1), at = Math.max(0, +(c.at + by).toFixed(3));
          keyPlace.current = c.id;
          setClip(t.id, c.id, { at }, 'key:' + c.id);
          return say(`${t.name}’s clip now starts at ${short(at)}.`);
        }
        if ((e.key === 'Delete' || e.key === 'Backspace') && !sel) leaveThing(ringed);
      } else if (el.matches('.sx-flag:focus-visible') && pickedMarker && !mod && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        e.preventDefault(), e.stopPropagation();
        const by = (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 1 : 0.1), t = Math.max(0, Math.min(total, pickedMarker.t + by));
        setMarker(pickedMarker.id, { t }, 'key:marker' + pickedMarker.id);
        return say(`${pickedMarker.name} at ${short(t)}.`);
      } else if (e.code === 'Space' && !rec && el.matches('button, summary, a') && el.matches(':focus-visible')) return; // Space works the button the keyboard is on
      const is = (id: ShortcutId) => pressed(e, id, root.current), used = () => e.preventDefault();
      if (is('playPart') && sel && !rec) return used(), playFrom(sel.a, sel.b);
      if (is('wholePart')) return used(), setSel({ a: 0, b: total });
      if (is('marker') && !rec) return used(), e.repeat || !hasSound ? undefined : addMarker();
      if (is('partStart')) return used(), setSel((x) => ({ a: head, b: Math.max(head + 0.05, x?.b ?? total) }));
      if (is('partEnd')) return used(), setSel((x) => ({ a: Math.min(x?.a ?? 0, head - 0.05), b: head }));
      if (is('zoomAll')) return used(), view(1, 0);
      if (e.key === 'Escape' && silMode) return setSilMode(false);
      // Before there is a sound, only the keys that make one.
      if (atStart && !is('record') && !(rec && e.code === 'Space') && !is('undo') && !is('redo')) return;
      if (e.code === 'Space' && !mod && !e.altKey) used(), e.stopPropagation(), rec ? (cueLines.length ? nextCue() : stopRec()) : toggle();
      else if (is('undo')) used(), undo();
      else if (is('redo')) used(), redo();
      else if (is('split')) used(), split();
      else if (is('duplicate')) used(), e.repeat || duplicate();
      else if (is('copyClip')) pickedClip && pickedTrack && copyClip();
      else if (is('cut')) pickedClip && pickedTrack && (copyClip(), removePicked());
      else if (is('paste')) clipBoard.current && (used(), pasteClip());
      else if (is('closeGap')) used(), pickedClip && !sel ? removeAndClose() : sel && cutOut(sel.a, sel.b);
      else if (is('remove')) used(), sel ? cutOut(sel.a, sel.b) : pick && removePicked();
      else if (is('toStart')) used(), setHead(0);
      else if (is('toEnd')) used(), setHead(total);
      else if (is('back')) used(), nudge(-1);
      else if (is('on')) used(), nudge(1);
      else if (is('backMore')) used(), nudge(-5);
      else if (is('onMore')) used(), nudge(5);
      else if (is('backTenth')) used(), nudge(-0.1);
      else if (is('onTenth')) used(), nudge(0.1);
      else if (is('zoomIn')) used(), zoomBy(1.6);
      else if (is('zoomOut')) used(), zoomBy(1 / 1.6);
      else if (is('record')) used(), e.repeat || (rec ? stopRec() : void startRec());
      else if (e.key === 'Escape') setSel(null), setPick(null), setTake(null);
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  });

  // ------------------------------------------------------------ saving
  const [quality, setQualityState] = useState<SoundQuality>(savedQ);
  const openedQuality = useRef(quality);
  const setQuality = (q: SoundQuality) => {
    setQualityState(q);
    try {
      localStorage.setItem('ll.soundQuality', q);
    } catch {
      /* fine */
    }
  };
  const [title, setTitle] = useState(source.title || source.name);
  // A recording that lessons play changes there only when the teacher says so. Every other one keeps itself.
  const [inLessons, setInLessons] = useState(!!replace && !replace.file);
  const [error, setError] = useState('');
  // What went wrong is read now, not after the last small note has gone.
  useEffect(() => { if (error || recError) setNoteText(''); }, [error, recError]);
  useEffect(() => {
    if (!offer || rec || keeping || transcribing || !plan) return;
    setOffer(false);
    if ((recError && recError !== SCRIPT_READY) || nothingToTidy(plan)) return; // what went wrong is read first
    if (offered.current && !plan.start && !plan.end) return; // once is enough for the volume
    offered.current = true;
    setRecError('');
    setNote(`${recError ? 'The script is ready. ' : ''}${toTidy(plan)}`, { label: 'Tidy up', go: () => tidyLatest.current.tidyNow() }, p);
  }, [offer, rec, keeping, transcribing, plan]); // eslint-disable-line react-hooks/exhaustive-deps
  const [scriptSaving, setScriptSaving] = useState(false);
  // How the editor closes once a save asked for on the way out is done.
  const leaving = useRef<'mark' | (() => void) | null>(null);
  const saveScriptOnly = async () => {
    if (!onSaveScript || scriptSaving) return;
    setScriptSaving(true); setError('');
    try { await onSaveScript(recordingScript(p)); setError('Script saved to the linked lessons.'); }
    catch { setError('We couldn’t save the script. Check your connection and try again. Your work is still here.'); }
    finally { setScriptSaving(false); }
  };
  const [saving, setSaving] = useState<Progress | null>(null);
  const usedSounds = [...new Set(p.tracks.flatMap((t) => t.clips.map((c) => c.src)))].filter((s) => s !== 'silence' && sources.current[s]);
  // The files of a recording: the sound learners hear, a song’s vocals and backing, and each raw sound, side by side.
  const makeFiles = (o: { p: Project; heard: typeof heard; mixer: Mixer; mix?: () => Promise<Float32Array>; sources: Record<string, Float32Array>; names: Record<string, string>; saved: Map<string, TrackRef>; after?: Promise<unknown> }, step: (q: number) => void) => filesOf({ classId, rate, quality, way: source.way, ...o }, step);
  const produce = async () => {
    setSaving({ stage: 'Putting it together', p: 0.05 });
    const now = await soundReady(); // any cleaning or measuring still going on
    const made = await makeFiles({ p, heard: now, mixer: mixer(), mix: settled, sources: sources.current, names: names.current, saved: keptTracks.current }, (q) => setSaving({ stage: 'Making the file smaller', p: 0.08 + q * 0.62 }));
    return { ...made, name: title.trim() || 'Recording', base: 0.7 };
  };
  // A new recording in the same class and folder, with its place in My Files.
  const store = (made: Made, name: string, step: (stage: string, q: number) => void, more?: Parameters<typeof storeNew>[6], first?: { id?: string; tracksComing?: boolean }) => storeNew(user!.uid, classId, folder, made, name, step, more, first?.id ? { mediaId: first.id, archiveId: newArchiveId(user!.uid) } : undefined, first?.tracksComing);
  // Without a connection a save would wait and never say so.
  const online = () => { if (navigator.onLine === false) throw Error('No connection'); };
  const busySaving = useRef(false);
  const save = async (called?: string) => {
    if (!user) return setError('Sign in again to save.');
    if (busySaving.current) return;
    busySaving.current = true;
    stop();
    setError('');
    try {
      online();
      const { name: now, base, ...made } = await produce(), name = called ?? now;
      online();
      const project = keptOrAsk(made.project);
      project.catch(() => {}); // heard below, where it is waited for
      sharedTracks.current = true;
      const { mediaId, archiveId } = await store({ ...made, project }, name, (stage, q) => setSaving({ stage, p: base + q * (1 - base) }));
      const { sc } = made;
      await endDraft();
      onSaved({ mediaId, archiveId, title: name, script: sc }, leaving.current === 'mark', typeof leaving.current === 'function');
      if (typeof leaving.current === 'function') leaving.current();
    } catch (e) {
      leaving.current = null;
      setSaving(null);
      if (e instanceof KeepEditing) return;
      console.error(e);
      setError('We couldn’t save it. Check your connection and try again. Your work is still here.');
    } finally { busySaving.current = false; }
  };
  // What “Update lessons” changes. One that kept itself until lessons played it: its file, as this editor last left it.
  const onto = (): ReplaceTarget | undefined => {
    const f = file.current, uid = user?.uid;
    if (!f || !uid) return replace;
    const row = async () => { const r = await archiveGet(uid, f.archiveId); if (!r) throw Error('missing'); return r; };
    return {
      name: opened.current?.title || title,
      uses: async () => usesOf(uid, await row()),
      changed: async () => ((await loadManifest(classId, f.mediaId))?.v ?? 0) !== f.v,
      run: async (blob, meta, step) => replaceSound(uid, await row(), blob, meta, step, { tracks: tracksOf(await row()) }),
    };
  };
  const tracksOf = (row?: { tracks?: { classId: string; mediaId: string }[] } | null) => [...new Map([...(row?.tracks ?? []), ...keptTracks.current.values()].map((t) => [t.classId + '/' + t.mediaId, { classId: t.classId, mediaId: t.mediaId }])).values()];
  const askReplace = async () => {
    const target = onto();
    if (!target || busySaving.current) return;
    if (navigator.onLine === false) return setError('We couldn’t save it. Check your connection and try again. Your work is still here.');
    busySaving.current = true;
    stop();
    // Saved in another tab, or by someone else, since it was opened: never over that without asking.
    if (await target.changed?.().catch(() => false)) {
      const a = await askChoice(`“${target.name}” was saved somewhere else after you opened it. Replace that version? You can’t undo this.`, { ok: 'Replace the other version', alt: 'Save as a new recording', danger: true });
      if (a !== 'ok') {
        busySaving.current = false;
        if (a === 'alt') return void saveCopy();
        leaving.current = null;
        return;
      }
    }
    // Not known (no connection) is not the same as not used: then it asks too.
    const uses: Use[] | null = await target.uses().catch(() => null);
    if (!uses || uses.length) {
      const n = uses?.length ?? 0;
      const list = (uses ?? []).slice(0, 5).map((u) => `${u.lesson}: “${u.task}”, ${u.cls}`).concat(n > 5 ? [`And ${n - 5} more`] : []);
      const a = await askChoice(
        n ? `Save the new version in ${n} ${n === 1 ? 'place' : 'places'}? Learners will hear it instead of the old one here:` : 'Replace the old recording? We couldn’t check which lessons use it. Any that do will play the new version. You can’t undo this.',
        { ok: n > 1 ? 'Save in all of them' : 'Save', alt: 'Save as a new recording', ...(n ? { list, after: 'You can’t undo this.' } : {}) },
      );
      if (a !== 'ok') {
        busySaving.current = false;
        if (a === 'alt') return void saveCopy();
        leaving.current = null;
        window.setTimeout(() => root.current?.querySelector<HTMLElement>('.sx-tools .sx-tool.primary')?.focus(), 30);
        return;
      }
    }
    busySaving.current = false;
    void doReplace(target);
  };
  const doReplace = async (target: ReplaceTarget) => {
    if ( busySaving.current) return;
    busySaving.current = true;
    setError('');
    try {
      online();
      const { way, blob, stems, vocalsOff, duration, sc, pauses, base, project: keeping } = await produce();
      setSaving({ stage: 'Keeping each track', p: base });
      const project = await keptOrAsk(keeping); // the old recording stays whole until everything is ready
      online();
      const stemSource=stems&&user?(quality===openedQuality.current?await keptStems(user.uid,classId,file.current?.mediaId??recId,project,vocalsOff):undefined)??await saveStems(user.uid,classId,title.trim()||target.name,folder,stems,sc,duration,vocalsOff):undefined;
      setSaving({ stage: 'Replacing the recording', p: base });
      const called = await target.run(blob, { title: title.trim() || target.name, script: sc, duration, pauses, ...(way ? { way } : {}), ...(stemSource?{stemSource}:{}), ...(project?{project}:{}) }, (q) => setSaving({ stage: 'Replacing the recording', p: base + q * (0.99 - base) }));
      await endDraft();
      onSaved({ mediaId: replace ? '' : file.current?.mediaId ?? '', archiveId: replace ? '' : file.current?.archiveId ?? '', title: called || target.name, script: sc }, leaving.current === 'mark', typeof leaving.current === 'function');
      if (typeof leaving.current === 'function') leaving.current();
    } catch (e) {
      leaving.current = null;
      setSaving(null);
      if (e instanceof KeepEditing) return;
      console.error(e);
      setError('We couldn’t replace the old recording, so learners still hear it. Check your connection and try again. Your work is still here.');
    } finally { busySaving.current = false; }
  };
  // ------------------------------------------------------------ keeping itself in My Files
  // Kept when recording stops, and again a little after each change. What is there is always whole: the sound, its
  // script and every track, all from the same moment. Until then the draft in this browser has it.
  const file = useRef<{ mediaId: string; archiveId: string; v: number } | null>(replace?.file ? { mediaId: recId, ...replace.file } : null);
  const keptNow = useRef<{ sound: string; quality: SoundQuality } | null>(replace?.file && !draft ? { sound: soundOf(initial), quality } : null);
  const tried = useRef(0); // a version whose write may have arrived although its answer didn’t
  const once = useRef(false); // it has had a file under its draft’s own id
  const left = useRef(false); // closed, and still on its way (away.ts)
  const freeOf = useRef(-1); // the last time it was picked, once nothing was found to play it
  const sharedTracks = useRef(false); // another recording uses its tracks too
  const sentUp = useRef(new Set<string>()); // tracks sent up from here
  const usedByLessons = async (row: { id: string; kept?: boolean; usedAt?: number }) => {
    const at = row.usedAt ?? 0;
    if ((row.kept && !at) || freeOf.current === at) return false;
    if ((await usesOf(user!.uid, row as Parameters<typeof usesOf>[1])).length) return true;
    freeOf.current = at;
    return false;
  };
  const pastNow = useRef<Project | null>(null); // the project whose keeping needs nothing more from this editor
  const tracksToGo = useRef(false); // its sound is in My Files and its tracks aren’t yet
  const stillChanged = () => work.current.changed, cut = () => navigator.onLine === false;
  const keepIt = async () => {
    const w = work.current, uid = user?.uid;
    if (!uid) throw new Stuck('failed');
    if (cut()) throw new Stuck('offline');
    const stillSame = () => { if (work.current.project !== w.project || work.current.quality !== w.quality) throw new Moved(); };
    try {
      const f = file.current;
      let row = f && (await archiveGet(uid, f.archiveId));
      if (f && (!row || row.deletedAt || row.purgeRequestedAt)) throw new Stuck('gone');
      const sameSound = !!f && keptNow.current?.sound === soundOf(w.project) && keptNow.current.quality === w.quality;
      // Adding the tracks to a sound that has just been put in a lesson changes nothing learners hear.
      if (row && !(sameSound && tracksToGo.current) && (await usedByLessons(row))) { setInLessons(true); throw new Stuck('used'); }
      if (f) {
        const there = (await loadManifest(classId, f.mediaId))?.v ?? 0;
        if (there === tried.current && there) f.v = there;
        if (there !== f.v) throw new Stuck('changed');
      }
      const sound = soundOf(w.project), old = new Set(keptTracks.current.keys());
      let blob: Blob | null = null, stems: SongStemBlobs | undefined, project = '', vocalsOff = false, duration = 0;
      let sent = () => {}, made: Made | undefined;
      const first = new Promise<void>((ok) => { sent = ok; });
      if (sameSound) {
        pastNow.current = w.project;
        project = await saveTracks(classId, w.project, sources.current, names.current, rate, keptTracks.current);
        duration = +projectLen(w.project).toFixed(2);
      } else {
        const heard = await soundReady();
        stillSame();
        made = await makeFiles({ p: w.project, heard, mixer: mixer(), mix: async () => { const out = await settled(); stillSame(); return out; }, sources: sources.current, names: names.current, saved: keptTracks.current, ...(f ? {} : { after: first }) }, (q) => { if (!q && !w.project.tracks.some((t) => t.songRole === 'vocals')) pastNow.current = w.project; });
        ({ blob, stems, vocalsOff, duration } = made);
        pastNow.current = w.project;
      }
      // Asked for again when it failed, for what went wrong: a recording is not whole without its tracks.
      const itsTracks = async () => (await made?.project) ?? (await saveTracks(classId, w.project, sources.current, names.current, rate, keptTracks.current));
      const tell = () => { for (const id of keptTracks.current.keys()) if (!old.has(id)) sentUp.current.add(id); };
      if (f && !sameSound) project = await itsTracks();
      tell();
      const way = wayOf(w.project, source.way), script = recordingScript(w.project), pauses = savedPoints(w.project);
      const tracks = tracksOf(row);
      let name = w.title.trim() || !row ? nameFor(w.title) : row.name;
      if (!f) {
        const more = { blob: blob!, stems, vocalsOff, duration, sc: script, pauses, way, project: Promise.resolve(undefined) };
        // The sound learners hear goes first, so it can be put in a lesson straight away; its tracks join it below.
        const { mediaId, archiveId } = await store(more, name, () => {}, { kept: true, tracks }, { tracksComing: true, ...(once.current ? {} : { id: draftId.current.id }) }).finally(sent);
        once.current = true;
        file.current = { mediaId, archiveId, v: 0 };
        name = (await archiveGet(uid, archiveId).catch(() => null))?.name ?? name;
        named.current = true;
        rebind(mediaId);
        // A reload opens this recording again, not a new one.
        if (!left.current && window.location.pathname === '/media/recording/new') window.history.replaceState(window.history.state, '', recordingEditorUrl(classId, mediaId, archiveId));
        onKept?.();
        keptNow.current = { sound, quality: w.quality };
        tracksToGo.current = true;
        keepDraft();
        project = await itsTracks();
        tell();
        const v = Date.now(), now = await archiveGet(uid, archiveId);
        if (!now) throw new Stuck('gone');
        tried.current = v;
        await replaceSound(uid, now, null, { title: now.name, script, duration, pauses, way, project }, undefined, { expect: 0, v, tracks: tracksOf(now) });
        file.current.v = v;
      } else {
        const stemSource = stems ? await freshStems(uid, classId, f.mediaId, name, folder, stems, script, duration, project, vocalsOff, keptNow.current?.quality === w.quality) : undefined;
        const v = Math.max(Date.now(), f.v + 1);
        tried.current = v;
        row = (await archiveGet(uid, f.archiveId)) ?? row;
        const was = row!.name;
        name = await replaceSound(uid, row!, blob, { title: name, script, duration, pauses, way, ...(stemSource ? { stemSource } : {}), project }, undefined, { expect: f.v, v, tracks });
        f.v = v;
        const parts = name !== was && (await loadManifest(classId, f.mediaId).catch(() => null))?.stems;
        if (parts) await nameStems(uid, parts, was, name).catch((e) => console.warn('The song’s parts kept their old name', e));
      }
      keptNow.current = { sound, quality: w.quality };
      tracksToGo.current = false;
      if (work.current.title === w.title && w.title.trim()) setTitle((work.current.title = name));
      opened.current = { p: w.project, title: work.current.title === name ? name : w.title };
      work.current.changed = work.current.project !== w.project || work.current.title !== opened.current.title;
      // A track whose own recording was deleted for good while this went up is sent again (scripts/recording-tracks.mjs).
      const lost = await lostTracks(parseProject(project)?.sources ?? []);
      if (lost.length) { lost.forEach((id) => keptTracks.current.delete(id)); opened.current = null; work.current.changed = true; }
      // The draft was for what is in My Files now.
      if (!stillChanged()) dropDraft();
      tick((n) => n + 1);
    } catch (e) {
      if (e instanceof ChangedElsewhere) throw new Stuck('changed');
      if (e instanceof Stuck || e instanceof Moved) throw e;
      if ((e as { code?: string })?.code === 'permission-denied' && (await getDoc(docRef(db, 'accounts', uid)).then((a) => !!a.data()?.over, () => false))) throw new Stuck('full');
      if (cut()) throw new Stuck('offline');
      throw e;
    }
  };
  // Until it has a name of its own: “Recording, 27 December”.
  const nameFor = (t: string) => { const said = t.trim(); return said && (named.current || said !== 'Recording') ? said : dayName(); };
  const keepLatest = useRef(keepIt);
  keepLatest.current = keepIt;
  const [stuck, setStuck] = useState<Why | null>(null);
  const isDirty = () => { const w = work.current; return w.sound && (w.changed || (!!keptNow.current && keptNow.current.quality !== w.quality)); };
  const dirtyNow = useRef(isDirty);
  dirtyNow.current = isDirty;
  const [keeper] = useState(() => makeKeeper({ keep: () => keepLatest.current(), dirty: () => dirtyNow.current(), settle: () => settleFor(projectLen(work.current.project)), told: setStuck }));
  // The same recording, slower, as a new one beside it. This one stays open and isn’t touched.
  const [slow, setSlow] = useState(false); // the window that makes a slower version
  const makeSlower = async (speed: number, step: (q: number) => void, off: () => boolean) => {
    online();
    const ids = usedSounds, all = ids.reduce((n, s) => n + sources.current[s].length, 0), did = new Map<string, number>();
    const told = (id: string, q: number) => { did.set(id, q * sources.current[id].length); step(0.6 * [...did.values()].reduce((n, v) => n + v, 0) / Math.max(1, all)); };
    const made: Record<string, Float32Array> = {}, called: Record<string, string> = {}, now: Record<string, string> = {};
    await Promise.all(ids.map(async (s) => { const id = (now[s] = newId()); made[id] = await stretched(sources.current[s], rate, speed, (q) => told(s, q)); called[id] = names.current[s]; }));
    if (off()) return;
    const q = slower(p, speed, (s) => now[s] ?? s), sounds: Record<string, Float32Array> = { ...made };
    if (await beside(q, sounds, made, called, slowName(title, speed), step, off)) setSlow(false);
  };
  // Another recording made from this one, saved next to it. This one stays open and isn’t touched.
  const beside = async (q: Project, sounds: Record<string, Float32Array>, made: Record<string, Float32Array>, called: Record<string, string>, name: string, step: (q: number) => void, off: () => boolean, saved = new Map<string, TrackRef>(), also = '') => {
    const own = openMixer(rate);
    if (saved.size) sharedTracks.current = true;
    try {
      const heardSo = await heardOf(q, sounds, made, rate, own);
      if (off()) return false;
      const files = await makeFiles({ p: q, heard: heardSo, mixer: own, sources: made, names: called, saved }, (x) => step(0.62 + x * 0.18));
      if (off()) return false;
      online();
      const { mediaId, archiveId } = await store(files, name, (_, x) => step(0.8 + x * 0.2));
      const whole = await files.project;
      setNote(`Made “${name}”. It’s in your recordings.${whole ? '' : ' We couldn’t save its separate tracks, so it opens as one track.'}${also}`, { label: 'Open it', go: () => navigate(recordingEditorUrl(classId, mediaId, archiveId)) });
      return true;
    } finally { own.close(); }
  };
  // The same words said another way, by the same voices: one line, or the whole recording.
  const [again, setAgain] = useState<{ line?: Line } | null>(null);
  const voiced = voicedLines(p, source.aiMade), way = wayOf(p, source.way);
  // One sentence recorded again. A voice made with AI makes the line again instead (MakeAgain), and music has neither.
  const [saying, setSaying] = useState<{ track: string; parts: SayPart[] } | null>(null);
  const isVoiced = (l: Line) => voiced.some((x) => x.id === l.id);
  const sayTrack = (id: string, a: number, b: number) => p.tracks.find((t) => t.id === id && canEven(t) && !t.room && t.clips.some((c) => c.src !== 'silence' && c.at < b - 0.02 && clipEnd(c) > a + 0.02));
  const voiceOf = (id: string) => (clean.project.tracks.find((t) => t.id === id)?.clips ?? []).flatMap((c) => (c.src === 'silence' || !voicesIn ? [] : voicesIn(c))).sort((x, y) => x[0] - y[0]);
  const sayLine = (l: Line) => {
    if (recordingNow()) return;
    if (l.untimed) return setNote(tapWords('The script doesn’t show when this sentence is said. Drag along the time ruler over the words, then choose Record this part again.'));
    const id = lineTrack(l);
    stop();
    setSaying({ track: id, parts: sayParts(l, p.lines.filter((x) => lineTrack(x) === id), voiceOf(id)) });
  };
  const keepSaid = ([a, b]: [number, number], take: NewTake) => {
    const id = newId(), at = saying!.track;
    addSource(id, take.samples, 'Recorded again');
    const next = replacePart(p, at, a, b, { src: id, a: take.a, b: take.b, gain: take.gain }, newId);
    edit(() => next);
    setSaying(null); setSel(null); setHead(a);
    if (pick?.kind === 'clip') setPick(null);
    setNote(`The new ${saying!.parts[0].text ? 'sentence' : 'part'} is in the recording.`, { label: 'Undo', go: () => tidyLatest.current.undo() }, next);
  };
  const makeAgain = async (rows: AgainLine[], takes: SpeechTake[], as: Way, name: string, step: (q: number) => void) => {
    online();
    const put = async (plain: boolean, step: (q: number) => void) => {
      const { project, sources: said } = again?.line || !rows.every((r) => r.line.ai) ? freshAgain(p, rows, takes, as, rate, newId, plain) : wholeAgain(p, rows, takes, as, rate, newId, plain);
      const sounds: Record<string, Float32Array> = {}, called: Record<string, string> = {};
      for (const src of new Set(project.tracks.flatMap((t) => t.clips.map((c) => c.src)))) if (sources.current[src]) { sounds[src] = sources.current[src]; if (src !== 'silence') called[src] = names.current[src]; }
      for (const s of said) { sounds[s.id] = s.samples; called[s.id] = s.name; }
      const { silence: _, ...raw } = sounds;
      return beside(project, sounds, raw, called, name, step, () => false, new Map([...keptTracks.current].filter(([id]) => sounds[id])), plain ? PLAIN : as === 'messy' ? ' Listen to it before you use it in a lesson.' : '');
    };
    let storing = false;
    try { if (await put(false, (q) => { storing ||= q >= 0.8; step(q); })) setAgain(null); }
    catch (e) {
      // The voices couldn’t be put over each other: a recording where they take turns is better than none.
      if (as !== 'messy' || storing) throw e;
      console.error(e);
      if (await put(true, step)) setAgain(null);
    }
  };
  // Files made from what is on the screen. Nothing is stored and nothing is sent.
  const [fileBusy, setFileBusy] = useState<FileKind | ''>('');
  const download = async (k: FileKind) => {
    if (fileBusy) return;
    setFileBusy(k);
    setError('');
    try {
      const lines = recordingScript(p), text = (s: string, type: string) => new Blob([s], { type: type + ';charset=utf-8' });
      let blob: Blob;
      if (k === 'mp3' || k === 'wav') {
        await soundReady();
        const out = await settled();
        blob = k === 'mp3' ? await exactMp3(await encodeMp3(out, rate, quality), out.length / rate) : wavFile(out, rate);
      } else if (k === 'txt') blob = text(scriptFile({ title: title.trim() || 'Recording', place, seconds: total, lines }), 'text/plain');
      else if (k === 'vtt') blob = text(vttFile(lines, total, p.markers), 'text/vtt');
      else blob = text(srtFile(lines, total), 'application/x-subrip');
      give(blob, `${fileName(title)}${k === 'txt' ? ' - script' : ''}.${k}`);
    } catch (e) {
      console.error(e);
      setError('We couldn’t make that file. Try again. Your recording is still here.');
    }
    setFileBusy('');
  };
  const give = (blob: Blob, name: string) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  // Save, and Ctrl S. The first time it asks only what to call it, unless the teacher has named it already or it is an
  // uploaded file, which keeps its own name (Name in the bar changes it). A recording
  // that lessons use says where the new one goes before it takes the old one's place.
  const named = useRef(!!replace || !!source.title || !!draft && draft.title !== 'Recording' || !!source.file && source.name !== 'Recording');
  // A recording made here names itself: its first words, or the task or lesson it is for, or the day. It follows the
  // script while nobody has typed a name. The folder may add a number, so only new words change it again.
  const auto = useRef(!!source.blank && !source.title && !replace && (!draft || draft.title === 'Recording')), autoName = useRef('');
  useEffect(() => {
    if (!auto.current || rec || !p.tracks.some((t) => t.clips.length)) return;
    const base = firstWords(p.lines.filter((l) => !l.untimed)) || autoName.current || about?.trim() || dayName();
    if (base === autoName.current) return;
    autoName.current = base;
    named.current = true;
    setTitle(base);
  }, [p, rec]); // eslint-disable-line react-hooks/exhaustive-deps
  const saveNew = async () => {
    if (!named.current) {
      const name = (await askText('Name of the recording', title === 'Recording' ? dayName() : title, { ok: 'Save', check: (v) => (v.trim() ? '' : 'Give the recording a name you’ll recognise later.') }))?.trim();
      if (!name) return void (leaving.current = null);
      named.current = true;
      setTitle(name);
      return void save(name);
    }
    void save();
  };
  const pressSave = () => {
    if (saving || rec || count.left || !hasSound) return;
    if (!inLessons) return void keeper.flush(); // it keeps itself: this only does it now
    if (transcribing) return setNote('The script isn’t ready yet. Wait for it to finish, then save.');
    void (replace || file.current ? askReplace() : saveNew());
  };
  const saveCopy = async () => {
    if (saving || rec || !hasSound || transcribing) return;
    if (!inLessons) await keptUntil(() => false); // this one stays as it is now
    const name = (await askText('Name of the new recording', `${title.trim() || 'Recording'} 2`, { ok: 'Save' }))?.trim();
    if (name) void save(name);
  };

  // ------------------------------------------------------------ the timeline: sizes and pointers
  const scroller = useRef<HTMLDivElement>(null);
  const [vw, setVw] = useState(900);
  const [scroll, setScroll] = useState(0);
  useLayoutEffect(() => {
    const s = scroller.current;
    if (!s) return;
    const ro = new ResizeObserver(() => setVw(Math.max(200, s.clientWidth - HEAD_W)));
    ro.observe(s);
    setVw(Math.max(200, s.clientWidth - HEAD_W));
    return () => ro.disconnect();
  }, [atStart]);
  const viewLen = Math.max(total + 4, rec ? rec.at + recNow + 6 : 0, source.blank && !p.tracks.some((t) => t.clips.length) ? 30 : 8);
  const width = vw * zoom;
  // While a clip or a line is dragged the scale stays as it was, however far it goes, so it never slips from under the pointer.
  const [heldLen, setHeldLen] = useState(0);
  const pps = width / (heldLen || viewLen);
  const ppsNow = useRef(pps);
  ppsNow.current = pps;
  const X = (t: number) => t * pps;
  const T = (clientX: number) => {
    const s = scroller.current!;
    const r = s.getBoundingClientRect();
    return Math.max(0, (clientX - r.left - HEAD_W + s.scrollLeft) / ppsNow.current);
  };
  // Keep the playhead in view while playing.
  useEffect(() => {
    const s = scroller.current;
    if (!s || !(playing || rec)) return;
    const x = X(head);
    if (x < s.scrollLeft || x > s.scrollLeft + vw - 40) s.scrollLeft = Math.max(0, x - vw * 0.15);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [(playing || !!rec) && Math.floor(X(head) / Math.max(1, vw * 0.7))]);
  // Snapping to the playhead and to clip edges, like other editors (hold Alt to move freely).
  const snaps = useMemo(() => [0, ...p.tracks.flatMap((t) => t.clips.flatMap((c) => [c.at, clipEnd(c)])), ...p.lines.flatMap((l) => [l.a, l.b]), ...(p.markers ?? []).map((m) => m.t)], [p]);
  const [guide, setGuide] = useState<number | null>(null);
  useEffect(() => {
    const off = () => setGuide(null);
    window.addEventListener('pointerup', off);
    return () => window.removeEventListener('pointerup', off);
  }, []);
  const snap = (t: number, alt: boolean, except?: number[]) => {
    if (alt) return setGuide(null), t;
    const near = [...snaps, head].filter((s) => !except?.includes(s)).find((s) => Math.abs(s - t) * pps < 7);
    if (near !== undefined) setGuide(near);
    return near ?? t;
  };

  // Right-click menus: on a clip, and on an empty part of a track.
  const clipMenu = (tr: Track, c: Clip) => (e: React.MouseEvent) => {
    const t = Math.max(0, T(e.clientX));
    setPick({ kind: 'clip', track: tr.id, id: c.id });
    const inside = t > c.at + 0.02 && t < clipEnd(c) - 0.02;
    openMenu(e, [
      { label: 'Play from here', icon: 'present', onClick: () => playFrom(t) },
      { label: 'Play this clip', icon: 'present', onClick: () => playFrom(c.at, clipEnd(c)) },
      'sep',
      { label: 'Split here', icon: 'videoSplit', hint: hintOf('split'), disabled: !inside, onClick: () => (setHead(t), split(t, c.id)) },
      { label: 'Duplicate', icon: 'duplicate', hint: hintOf('duplicate'), onClick: () => latest.current.duplicate() },
      { label: 'Cut', icon: 'cut', hint: hintOf('cut'), onClick: () => ((clipBoard.current = { clip: c, kind: tr.kind }), latest.current.removePicked()) },
      { label: 'Copy', icon: 'copyall', hint: hintOf('copyClip'), onClick: () => (clipBoard.current = { clip: c, kind: tr.kind }) },
      'sep',
      { label: c.fadeIn ? 'No fade in' : 'Fade in', icon: 'sync', onClick: () => setClip(tr.id, c.id, { fadeIn: c.fadeIn ? 0 : Math.min(0.5, clipLen(c) / 3) }) },
      { label: c.fadeOut ? 'No fade out' : 'Fade out', icon: 'sync', onClick: () => setClip(tr.id, c.id, { fadeOut: c.fadeOut ? 0 : Math.min(0.5, clipLen(c) / 3) }) },
      ...(tr.kind === 'voice' ? [{ label: 'Add 1 second of silence here', icon: 'silence', onClick: () => insertSilence(1, inside ? t : clipEnd(c), tr.id) } as MenuItem] : []),
      'sep',
      { label: 'Delete', icon: 'trash', hint: hintOf('remove'), danger: true, onClick: () => latest.current.removePicked() },
      { label: 'Delete and close the gap', icon: 'trash', hint: hintOf('closeGap'), danger: true, onClick: () => latest.current.removeAndClose() },
    ]);
  };
  // One track on its own, as an MP3 file: what that speaker (or the effects) says, nothing else.
  const [trackBusy, setTrackBusy] = useState('');
  const downloadTrack = async (tr: Track) => {
    if (trackBusy) return;
    setTrackBusy(tr.id);
    try {
      const now = await soundReady(), only = { ...now.project, tracks: now.project.tracks.filter((t) => t.id === tr.id).map((t) => ({ ...t, mute: false, solo: false })) };
      const out = await mixer().once(only, now.sources);
      const blob = await encodeMp3(out, rate, quality);
      give(blob, `${fileName(title)} - ${tr.name.replace(/[\\/:*?"<>|]/g, '')}.mp3`);
    } catch (err) {
      console.error(err);
      setError('We couldn’t download that track. Try again.');
    }
    setTrackBusy('');
  };
  const renameTrack = async (tr: Track) => {
    const name = await askText('Name this track', tr.name, { ok: 'Rename' });
    if (name !== null && name.trim()) setTrack(tr.id, { name: name.trim().slice(0, 40) });
  };
  const trackItems = (tr: Track): MenuItem[] => [
    { label: tr.mute ? 'Unmute the track' : 'Mute the track', icon: 'beep', onClick: () => setTrack(tr.id, { mute: !tr.mute }) },
    { label: trackBusy === tr.id ? 'Getting the track ready…' : `Download “${tr.name}” (MP3)`, icon: 'import', disabled: !tr.clips.length || !!trackBusy, onClick: () => void downloadTrack(tr) },
    { label: 'Rename the track', icon: 'rename', onClick: () => void renameTrack(tr) },
  ];
  // On a track’s name. The last voice track stays: a recording always has one.
  const headItems = (tr: Track): MenuItem[] => [
    ...trackItems(tr),
    ...(tr.kind === 'voice' && voice.length > 1 ? ['sep' as const, { label: 'Delete the track', icon: 'trash', danger: true, disabled: off, onClick: () => (edit((x) => ({ ...x, tracks: x.tracks.filter((t) => t.id !== tr.id) })), setPick(null), say('Track removed.')) } as MenuItem] : []),
  ];
  const laneMenu = (tr: Track | null) => (e: React.MouseEvent) => {
    const t = Math.max(0, T(e.clientX));
    const cb = clipBoard.current;
    const into = cb ? (tr && tr.kind === cb.kind ? tr : p.tracks.find((x) => x.kind === cb.kind)) : null;
    openMenu(e, [
      { label: 'Play from here', icon: 'present', onClick: () => (setHead(t), playFrom(t)) },
      { label: 'Move the playhead here', icon: 'pointer', onClick: () => setHead(t) },
      'sep',
      ...(cb && into
        ? [{ label: 'Paste here', icon: 'paste', hint: hintOf('paste'), onClick: () => { const c = { ...cb.clip, id: newId(), at: t }; edit((x) => ({ ...x, tracks: x.tracks.map((k) => (k.id === into.id ? { ...k, clips: [...k.clips, c] } : k)) })); setPick({ kind: 'clip', track: into.id, id: c.id }); } } as MenuItem]
        : []),
      { label: 'Add 1 second of silence here', icon: 'silence', onClick: () => insertSilence(1, t, tr?.kind === 'voice' ? tr.id : undefined) },
      { label: 'Add silence by dragging', icon: 'silence', onClick: () => setSilMode(true) },
      { label: 'Add a script line here', icon: 'script', onClick: () => (setHead(t), window.setTimeout(() => addLine(tr?.kind === 'voice' ? tr.id : undefined), 0)) },
      { label: 'Record from here', icon: 'mic', hint: hintOf('record'), onClick: () => (setHead(t), window.setTimeout(() => void startRec(), 0)) },
      'sep',
      { label: 'Select all', icon: 'selectAll', hint: hintOf('wholePart'), onClick: () => setSel({ a: 0, b: total }) },
      ...(sel ? [{ label: 'Cut out the selection', icon: 'trash', hint: hintOf('remove'), onClick: () => cutOut(sel.a, sel.b) } as MenuItem, { label: 'Keep only the selection', icon: 'pick', onClick: () => keepRange(sel.a, sel.b) } as MenuItem] : []),
      ...(tr ? (['sep', ...trackItems(tr)] as MenuItem[]) : []),
      'sep',
      { label: 'Show every shortcut', icon: 'help', hint: hintOf('shortcuts'), onClick: () => openShortcuts() },
    ]);
  };
  const silenceDown = (e: React.PointerEvent, track?: string) => {
    e.stopPropagation();
    e.preventDefault();
    needSilence();
    const t0 = Math.max(0, snap(T(e.clientX), e.altKey, []));
    const x0 = e.clientX;
    setGap({ t: t0, d: 0, track });
    const mv = (ev: PointerEvent) => setGap({ t: t0, d: Math.round(Math.max(0, Math.min(120, (ev.clientX - x0) / pps)) * 20) / 20, track });
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', mv);
      window.removeEventListener('pointerup', up);
      const d = Math.round(Math.max(0, (ev.clientX - x0) / pps) * 20) / 20;
      setGap(null);
      setSilMode(false);
      if (d >= 0.05) insertSilence(Math.min(120, d), t0, track);
    };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
  };
  const backgroundDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    if (silMode) return silenceDown(e, (e.currentTarget as HTMLElement).closest('[data-track]')?.getAttribute('data-track') ?? undefined);
    chooseStretch(e, T, {
      onStretch: (a, b) => setSel({ a, b }),
      onEnd: setHead,
      onClick: (t) => {
        setSel(null);
        setPick(null);
        setHead(t);
        if (playing) playFrom(t);
      },
    });
  };
  // Dragging a clip: the middle moves it; the sides trim it; the top corners set its fades.
  const clipDown = (tr: Track, c: Clip, mode: 'move' | 'l' | 'r' | 'fi' | 'fo') => (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    if (silMode) return silenceDown(e, tr.kind === 'voice' ? tr.id : undefined);
    e.stopPropagation();
    setPick({ kind: 'clip', track: tr.id, id: c.id });
    setSel(null);
    const x0 = e.clientX;
    const t0 = T(x0);
    const src = sources.current[c.src];
    const srcLen = src ? src.length / rate : c.b;
    let moved = false;
    let cur = tr.id;
    const group = 'drag-' + c.id + '-' + Date.now();
    const mv = (ev: PointerEvent) => {
      if (!moved && Math.abs(ev.clientX - x0) < 3) return;
      const dt = T(ev.clientX) - t0;
      if (!moved) setHeldLen(viewLen);
      if (!moved && mode === 'move') setDragId(c.id);
      moved = true;
      setGuide(null);
      if (mode === 'move') {
        const raw = c.at + dt;
        const at = Math.max(0, snap(raw, ev.altKey, [c.at]));
        const at2 = Math.max(0, snap(raw + clipLen(c), ev.altKey, [clipEnd(c)]) - clipLen(c));
        const first = Math.abs(at - raw) <= Math.abs(at2 - raw) && (at !== raw || at2 === raw);
        const chosen = first ? at : at2;
        // The line shows the edge it lines up with.
        setGuide(chosen === raw ? null : first ? chosen : chosen + clipLen(c));
        // Over another track of the same kind, the piece moves to that track.
        const lane = (document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null)?.closest<HTMLElement>('[data-track]');
        const to = lane?.dataset.track;
        if (to && to !== cur && p.tracks.find((t) => t.id === to)?.kind === tr.kind) {
          const from = cur;
          cur = to;
          setPick({ kind: 'clip', track: to, id: c.id });
          edit((x) => {
            const piece = x.tracks.find((t) => t.id === from)?.clips.find((k) => k.id === c.id);
            if (!piece) return x;
            return { ...x, tracks: x.tracks.map((t) => (t.id === from ? { ...t, clips: t.clips.filter((k) => k.id !== c.id) } : t.id === to ? { ...t, clips: [...t.clips, { ...piece, at: chosen }] } : t)) };
          }, group);
        } else setClip(cur, c.id, { at: chosen }, group);
      } else if (mode === 'l') {
        const a = Math.max(0, Math.min(c.b - 0.05, c.a + dt));
        const at = c.at + (a - c.a);
        if (at < 0) return;
        const sa = snap(at, ev.altKey, [c.at]);
        setClip(tr.id, c.id, { a: a + (sa - at), at: sa }, group);
      } else if (mode === 'r') {
        const b = Math.min(srcLen, Math.max(c.a + 0.05, c.b + dt));
        const end = snap(c.at + (b - c.a), ev.altKey, [clipEnd(c)]);
        setClip(tr.id, c.id, { b: Math.min(srcLen, c.a + (end - c.at)) }, group);
      } else if (mode === 'fi') setClip(tr.id, c.id, { fadeIn: Math.max(0, Math.min(clipLen(c) - c.fadeOut, c.fadeIn + dt)) }, group);
      else setClip(tr.id, c.id, { fadeOut: Math.max(0, Math.min(clipLen(c) - c.fadeIn, c.fadeOut - dt)) }, group);
    };
    const up = () => {
      window.removeEventListener('pointermove', mv);
      window.removeEventListener('pointerup', up);
      setDragId('');
      setHeldLen(0);
      if (!moved && mode === 'move') setHead(T(x0));
    };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
  };
  // Script lines move and stretch, but never into another line.
  const lineDown = (l: Line, mode: 'move' | 'l' | 'r') => (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    setPick({ kind: 'line', id: l.id });
    setSel(null);
    const x0 = e.clientX;
    const y0 = e.clientY;
    // Only the lines of the same speaker's script are in the way: each track has its own script.
    const t0 = T(x0);
    const home = lineTrack(l);
    const bounds = (tk: string) => {
      const others = p.lines.filter((o) => o.id !== l.id && lineTrack(o) === tk);
      return {
        others,
        prevEnd: others.filter((o) => o.b <= l.a + 0.001).reduce((m, o) => Math.max(m, o.b), 0),
        nextStart: others.filter((o) => o.a >= l.b - 0.001).reduce((m, o) => Math.min(m, o.a), Infinity),
      };
    };
    const { prevEnd, nextStart } = bounds(home);
    const group = 'line-' + l.id + '-' + Date.now();
    let moved = false;
    const mv = (ev: PointerEvent) => {
      if (!moved && Math.abs(ev.clientX - x0) < 3 && Math.abs(ev.clientY - y0) < 3) return;
      const dt = T(ev.clientX) - t0;
      if (!moved) setHeldLen(viewLen);
      if (!moved && mode === 'move') setDragId(l.id);
      moved = true;
      const len = l.b - l.a;
      if (mode === 'move') {
        // Dragged up or down onto another track's script (or the track itself): the line moves to that speaker.
        const over = (document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null)?.closest<HTMLElement>('[data-script-track], [data-track]');
        const to = over?.dataset.scriptTrack ?? over?.dataset.track ?? home;
        const target = p.tracks.some((t) => t.id === to && t.kind === 'voice') ? to : home;
        if (target !== home) {
          const want = snap(l.a + dt, ev.altKey, [l.a]);
          const { others } = bounds(target);
          // the free space nearest to where it was dropped
          const gaps: [number, number][] = [];
          let from = 0;
          for (const o of [...others].sort((x, y) => x.a - y.a)) {
            if (o.a - from >= len) gaps.push([from, o.a]);
            from = Math.max(from, o.b);
          }
          gaps.push([from, Infinity]);
          const fit = gaps.map(([g0, g1]) => Math.max(g0, Math.min(g1 - len, want))).sort((x, y) => Math.abs(x - want) - Math.abs(y - want))[0];
          if (fit !== undefined) setLine(l.id, { a: fit, b: fit + len, track: target }, group);
          return;
        }
        const a = Math.max(prevEnd, Math.min(nextStart - len, snap(l.a + dt, ev.altKey, [l.a])));
        setLine(l.id, { a, b: a + len, track: home }, group);
      } else if (mode === 'l') setLine(l.id, { a: Math.max(prevEnd, Math.min(l.b - 0.2, snap(l.a + dt, ev.altKey, [l.a]))) }, group);
      else setLine(l.id, { b: Math.min(nextStart, Math.max(l.a + 0.2, snap(l.b + dt, ev.altKey, [l.b]))) }, group);
    };
    const up = () => {
      window.removeEventListener('pointermove', mv);
      window.removeEventListener('pointerup', up);
      setDragId('');
      setHeldLen(0);
      if (!moved && mode === 'move') setHead(l.a);
    };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
  };
  // The zoom keys and buttons keep the playhead where it is on the screen, or the middle of the view when it is out of sight.
  const nextScroll = useRef<number | null>(null);
  const view = (z: number, to: number) => {
    if (z === zoom) return void (scroller.current!.scrollLeft = to);
    nextScroll.current = to;
    setZoom(z);
  };
  useLayoutEffect(() => {
    if (nextScroll.current !== null && scroller.current) scroller.current.scrollLeft = nextScroll.current;
    nextScroll.current = null;
  }, [zoom]);
  const zoomBy = (by: number) => {
    const to = Math.max(1, Math.min(80, zoom * by)), z = to < 1.01 ? 1 : to;
    view(z, keepPlace({ head, scroll: scroller.current!.scrollLeft, width: vw, pps, next: (vw * z) / viewLen }));
  };
  // Z: the selected stretch, or the picked clip, fills the view.
  const stretch = sel ?? (pickedClip ? { a: pickedClip.at, b: clipEnd(pickedClip) } : null);
  const zoomFit = () => {
    if (!stretch) return;
    const all = vw / viewLen, fit = fitStretch(stretch.a, stretch.b, vw, { min: all, max: all * 80 });
    view(fit.pps / all, fit.scroll);
  };
  const wheel = (e: React.WheelEvent) => {
    const by = zoomWheel(e);
    if (!by) return;
    e.preventDefault();
    const s = scroller.current!;
    const r = s.getBoundingClientRect();
    const tAt = T(e.clientX);
    setZoom((z) => {
      const nz = Math.max(1, Math.min(80, z * by));
      requestAnimationFrame(() => (s.scrollLeft = Math.max(0, tAt * ((vw * nz) / viewLen) - (e.clientX - r.left - HEAD_W))));
      return nz;
    });
  };

  const hasSound = total >= 0.2 && p.tracks.some((t) => t.clips.length);
  // Unsaved work: anything recorded or changed since this opened. A draft that was carried on with, and a sound that was
  // just uploaded and is nowhere in ELT Suite yet, are unsaved from the start.
  const opened = useRef<{ p: Project; title: string } | null>(draft || (!replace && !source.blank && !source.mixOnly) ? null : { p: initial, title: source.title || source.name });
  const changed = !opened.current || p !== opened.current.p || title !== opened.current.title;
  const place = useMediaPlace(classId);
  const unsaved = !!rec || (inLessons ? changed : (hasSound && changed) || keeping || (!!keptNow.current && keptNow.current.quality !== quality));
  const letGo = useUnloadWarning(unsaved);

  // The draft: the project a few seconds after each change, and straight away when there is a new sound to keep.
  const draftId = useRef({ uid: user!.uid, rec: recId, id: draft?.id ?? newId() });
  const work = useRef({ title, project: p, changed, quality, sound: hasSound });
  work.current = { title, project: p, changed, quality, sound: hasSound };
  const kept = useRef({ timer: 0, sounds: 0, at: draft ? { p, title } : null as { p: Project; title: string } | null, ended: false, told: false, failed: false, line: Promise.resolve() as Promise<unknown> });
  const keepDraft = () => {
    const k = kept.current, w = work.current;
    window.clearTimeout(k.timer);
    if (k.ended || !w.changed || (!inLessons && !w.sound) || (k.at?.p === w.project && k.at.title === w.title)) return;
    k.at = { p: w.project, title: w.title };
    k.line = k.line.then(async () => {
      if (k.ended) return;
      await drafts.save(draftId.current, { title: w.title, project: w.project, refs: [...keptTracks.current.values()], rate, sources: sources.current, names: names.current, away: awayNow() });
      flagDrafts(true);
    }).catch(() => {
      if (k.told || k.ended) return;
      k.told = true;
      k.failed = true;
      if (inLessons || stuck) setNote('This browser couldn’t keep a draft. Save your recording before you close the page.');
    });
  };
  // Closed before all of it was there: the next time ELT Suite is open it goes by itself (goOn.ts). A song’s parts need the editor.
  // Also when only its tracks are missing: they are what every other browser waits for.
  const awayNow = () => { const f = file.current, w = work.current, only = tracksToGo.current && keptNow.current?.sound === soundOf(w.project) && keptNow.current.quality === w.quality; return (left.current || tracksToGo.current) && !w.project.tracks.some((t) => t.songRole) ? { classId, folder, quality: w.quality, way: source.way, ...(f ? { file: { archiveId: f.archiveId, v: f.v } } : {}), ...(only ? { tracks: true } : {}) } : undefined; };
  // It is in My Files as it is now: the draft goes, until the next change.
  const dropDraft = () => { const k = kept.current; window.clearTimeout(k.timer); k.at = null; k.line = k.line.then(() => drafts.remove(draftId.current)).catch(() => {}); };
  // Once it has a file, a draft of it is offered when that recording is opened again.
  const heldDraft = useRef(() => {});
  const rebind = (mediaId: string) => {
    const was = draftId.current, k = kept.current;
    heldDraft.current();
    k.line = k.line.then(() => drafts.remove(was)).catch(() => {});
    k.at = null;
    draftId.current = { ...was, rec: mediaId };
    heldDraft.current = holdDraft(draftId.current);
  };
  // Saved, discarded or left: the draft goes, and nothing is kept again.
  const endDraft = async () => {
    const k = kept.current;
    k.ended = true;
    window.clearTimeout(k.timer);
    letGo();
    await k.line;
    await drafts.remove(draftId.current).catch(() => {});
  };
  useEffect(() => {
    const k = kept.current;
    if (k.ended) return;
    if (!changed) {
      // Undone back to how it opened: there is nothing to keep.
      window.clearTimeout(k.timer);
      if (k.at) { k.at = null; k.line = k.line.then(() => drafts.remove(draftId.current)).catch(() => {}); }
      return;
    }
    const n = usedSounds.length;
    window.clearTimeout(k.timer);
    if (n > k.sounds) keepDraft();
    else k.timer = window.setTimeout(keepDraft, 2500);
    k.sounds = n;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p, title]);
  const keepNow = useRef(keepDraft);
  keepNow.current = keepDraft;
  useEffect(() => {
    keeper.start();
    heldDraft.current = holdDraft(draftId.current);
    const hidden = () => { if (document.visibilityState === 'hidden') keepNow.current(), void keeper.flush(); };
    const backOnline = () => void keeper.flush();
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('online', backOnline);
    return () => { document.removeEventListener('visibilitychange', hidden); window.removeEventListener('online', backOnline); if (left.current) return; keepNow.current(); keeper.stop(); heldDraft.current(); };
  }, []);

  // Every change goes to My Files by itself: a new sound at once, the rest when it settles.
  const heardSounds = useRef(0);
  useEffect(() => {
    if (inLessons || kept.current.ended) return;
    const n = usedSounds.length, more = n > heardSounds.current;
    heardSounds.current = n;
    if (dirtyNow.current()) keeper.touch(more);
  }, [p, title, quality, inLessons]); // eslint-disable-line react-hooks/exhaustive-deps
  // Whether lessons play it, asked once as it opens, so the way to change them there is in the bar from the start.
  useEffect(() => {
    if (!replace?.file || !user) return;
    void archiveGet(user.uid, replace.file.archiveId).then(async (row) => { if (row && (await usedByLessons(row))) setInLessons(true); }).catch(() => {}); // asked again before anything is kept
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // What was being recorded joins the timeline first.
  const takeDone = async () => { if (rec) stopRec(); for (let k = 0; k < 600 && takeOn.current; k++) await new Promise((ok) => setTimeout(ok, 50)); await new Promise((ok) => setTimeout(ok, 50)); };
  // Until `there`, or all of it, is in My Files. False when that can’t be, or the connection has gone quiet. Something is
  // shown only when it takes longer than a moment.
  const keptUntil = async (there: () => boolean): Promise<boolean> => {
    await takeDone();
    if (!dirtyNow.current() || there()) return true;
    stop();
    const show = window.setTimeout(() => setSaving({ stage: '', p: 0.3 }), 400);
    let look = 0;
    const quiet = new Promise<false>((ok) => { window.setTimeout(() => ok(false), 45_000); window.addEventListener('offline', () => ok(false), { once: true }); });
    const soon = new Promise<true>((ok) => { look = window.setInterval(() => { if (there()) ok(true); }, 40); });
    const ok = await Promise.race([keeper.flush(), quiet, soon]);
    window.clearTimeout(show);
    window.clearInterval(look);
    setSaving(null);
    return ok;
  };
  // Takes that were thrown away here have nothing else that plays them, so they go. Others go with the recording.
  const tidy = async () => {
    const f = file.current;
    if (!f || !user || sharedTracks.current) return;
    const row = await archiveGet(user.uid, f.archiveId);
    if (!row?.kept || row.usedAt) return;
    const now = new Set((parseProject((await loadManifest(classId, f.mediaId))?.project)?.sources ?? []).map((t) => t.mediaId));
    for (const id of sentUp.current) { const t = keptTracks.current.get(id); if (t && now.size && !now.has(t.mediaId)) await dropMedia(t.classId, t.mediaId); }
  };
  // All that is left to do needs no editor: it goes on by itself, and its draft stays here until it is there.
  const goOn = async (): Promise<boolean> => {
    const k = kept.current;
    left.current = true;
    k.at = null;
    keepDraft();
    await k.line;
    if (k.failed) return (left.current = false);
    keeper.stop(); // tried again from the panel, when the connection is back, or the next time
    const first = !replace;
    void goesOn({
      name: work.current.title.trim() || nameFor(''), mediaId: () => file.current?.mediaId,
      run: () => { keeper.again(); return keeper.flush(); },
      why: () => { const w = keeper.why(); return w && w !== 'used' ? NOT_KEPT[w] : NOT_KEPT.failed; },
      done: async () => { await endDraft(); heldDraft.current(); void tidy().catch(() => {}); if (first && file.current) showToast(`“${work.current.title}” is in My Files.`); },
    });
    letGo();
    return true;
  };
  const leaveKept = async (go: () => void) => {
    const first = !replace, ok = await keptUntil(() => pastNow.current === work.current.project);
    if (ok && dirtyNow.current()) {
      // Nearly there: a short sound is in My Files before the next page has opened.
      await Promise.race([keeper.flush(), new Promise((r) => window.setTimeout(r, 250))]);
      if (dirtyNow.current() && (await goOn())) return go();
    }
    if (ok && dirtyNow.current()) setSaving({ stage: '', p: 0.3 }); // this browser can’t hold it meanwhile
    const all = ok && (await keeper.flush());
    setSaving(null);
    if (!all && keeper.why() === 'used') return void leaveBy(go);
    if (!all && !(await askGoWithout(keeper.why(), !kept.current.failed))) return;
    if (all) { await endDraft(); void tidy().catch(() => {}); if (first && file.current) showToast(`“${work.current.title}” is in My Files.`); }
    else { keepDraft(); await kept.current.line; letGo(); }
    go();
  };
  // Where the recording was made for: it goes there once its sound is in My Files. Its tracks follow by themselves.
  const addIt = async () => {
    const soundThere = () => { const k = keptNow.current; return !!file.current && !!k && k.quality === work.current.quality && k.sound === soundOf(work.current.project); };
    if (saving || !(await keptUntil(soundThere))) return;
    const f = file.current;
    if (!f || !user) return;
    if (dirtyNow.current() && !(await goOn()) && !(await keeper.flush())) return;
    await markUsed(user.uid, f.archiveId).catch(() => {});
    if (!left.current) { await endDraft(); void tidy().catch(() => {}); }
    onSaved({ mediaId: f.mediaId, archiveId: f.archiveId, title: work.current.title, script: recordingScript(work.current.project) });
  };

  // Share and Add to a lesson, for a recording that is in My Files: what is there first goes there whole.
  const withClasses = useAppOn()('classes');
  const canGive = !add && (!replace || !!replace.file);
  const [giving, setGiving] = useState<{ to: 'share' | 'lesson'; item: ArchiveItem } | null>(null);
  const handOn = async (to: 'share' | 'lesson') => {
    if (!user || (!inLessons && !(await keptUntil(() => false)))) return;
    const f = file.current, item = f && (await archiveGet(user.uid, f.archiveId).catch(() => null));
    if (item) setGiving({ to, item });
    else setNote('We couldn’t find this recording in My Files. Check your connection and try again.');
  };

  // Its own file has gone, or has something newer in it: this one goes beside it, as a new recording.
  const asNew = async () => {
    file.current = null; keptNow.current = null; opened.current = null; tried.current = 0; work.current.changed = true;
    sharedTracks.current = true;
    keeper.again();
    await keeper.flush();
  };

  // Leaving with work that isn’t saved: it asks. A recording that lessons use still says so before it is replaced.
  const saveNow = useRef(() => {});
  saveNow.current = () => void (replace || file.current ? askReplace() : saveNew());
  const leaveBy = async (how: 'mark' | (() => void)) => {
    if (!inLessons) return leaveKept(how === 'mark' ? onBack : how);
    if (rec) stopRec(); // what was being recorded joins the timeline while the question is open
    const a = await askLeave('recording', !!rec || hasSound);
    if (a === 'stay') return;
    if (a === 'discard') { await endDraft(); return how === 'mark' ? onBack() : how(); }
    leaving.current = how;
    saveNow.current();
  };
  // A video chosen here opens in video mode, once this recording is saved, kept or left.
  const openAsVideo = (f: File) => {
    const go = () => { if (onOpenVideo) return onOpenVideo(f); openInVideo(f); navigate('/media/video/new'); };
    if (unsaved) void leaveBy(go);
    else go();
  };
  const discard = async () => {
    // One that keeps itself goes back to how it was when it was opened, and Undo brings the changes back.
    if (!inLessons) { edit(() => initial); return setTitle(source.title || source.name); }
    if (!unsaved) return onBack();
    if (rec) stopRec();
    if (!(await askDiscard('recording'))) return;
    await endDraft();
    onBack();
  };
  const goTo = (to: string) => { const go = () => navigate(to); if (unsaved) void leaveBy(go); else go(); };
  const newMedia = (k: NewKind) => {
    setAsking(false);
    if (k === 'together') { stop(); return setTogether(true); }
    goTo(k === 'video' ? '/media/video/new' : '/media/recording/new');
  };
  useLeaveGuard(unsaved && !saving, (go) => void leaveBy(go));

  // The pane: the sound and its script always, and the thing that was clicked, which opens by itself.
  // A stretch chosen after a clip or a track was picked shows what it can do, though they stay picked.
  const over = useRef({ sel, pick });
  if (over.current.sel !== sel) over.current = { sel, pick };
  const onStretch = sel && !atStart && over.current.pick === pick;
  const picked = take ? 'Take' : onStretch ? 'Selection' : pickedClip ? 'Clip' : pickedLine ? 'Line' : pickedTrack ? 'Track' : sel && !atStart ? 'Selection' : '';
  type PaneTab = 'sound' | 'script' | 'picked';
  const paneTab: PaneTab = picked ? 'picked' : transcriptOpen ? 'script' : 'sound';
  const openTab = (t: PaneTab) => { if (t === 'picked') return; setPick(null); setTake(null); setSel(null); if ((t === 'script') !== transcriptOpen) chooseTranscript(t === 'script'); };
  const listening = transcribing ? 'Writing the script from your voice…' : '';
  const notKept = !inLessons && stuck && stuck !== 'used' ? NOT_KEPT[stuck] : '';
  const foot = silMode ? 'Press the track where you want the silence, then drag right.' : note || importBusy || recError || error || notKept || listening;
  useEffect(() => { if (foot) say(foot); }, [foot]);
  const pv = gap && gap.d > 0 ? withSilence(p, gap.t, gap.d, silTrack(gap.track), { id: 'gap', src: 'silence', a: 0, b: gap.d, at: gap.t, gain: 1, fx: '', fadeIn: 0, fadeOut: 0 }) : p;
  const voice = pv.tracks.filter((t) => t.kind === 'voice');
  const inTime = [...(pv.markers ?? [])].sort((a, b) => a.t - b.t);
  const dips = speechDips(pv);
  const sfxTracks = pv.tracks.filter((t) => t.kind === 'sfx');
  const inOrder = (cs: Clip[]) => [...cs].sort((x, y) => x.at - y.at);
  const thingName = (t: Track, c: Clip) => `${t.name}, ${c.src === 'silence' ? (c.caption === 'Repeat' ? 'gap to repeat' : 'silence') : 'clip'}, ${short(c.at)} to ${short(clipEnd(c))}`;
  const pickedLabel = pickedClip ? names.current[pickedClip.src] ?? 'Clip' : '';

  const taking = take && p.tracks.find((t) => t.id === take.track);
  // Who says the picked line: the track it is on. Only a line with no track has a speaker of its own.
  const lineOwner = pickedLine?.track ? p.tracks.find((t) => t.id === pickedLine.track) : undefined;
  // Quieter under speech, for music and for the sound effects.
  const under = (t: Track) => (
    <>
      <label className="switch-row"><span>Quieter under speech</span><input type="checkbox" role="switch" checked={!!t.under} onChange={(e) => setTrack(t.id, { under: e.target.checked, dip: t.dip ?? 12 })} /></label>
      {t.under && (
        <span className="daw-row col">
          <span className="daw-lab">How much quieter</span>
          <span className="seg small-seg" role="group" aria-label="How much quieter">
            {DIPS.map((d) => <button key={d.db} type="button" aria-pressed={dipDb(t) === d.db} className={dipDb(t) === d.db ? 'on' : ''} onClick={() => setTrack(t.id, { dip: d.db })}>{d.label}</button>)}
          </span>
        </span>
      )}
      <span className="hint">{t.kind === 'sfx' ? 'For a background sound, such as café chatter.' : 'Gets quieter when someone speaks, then louder again.'}</span>
    </>
  );
  const insertSpeech = (rows: SpeechInsertion[], where: 'head' | 'end', spoken: Way) => {
    stop();
    const add = (lines: SpeechInsertion[], way?: Way) => speechTimeline(p, lines, rate, newId, where === 'head' ? head : undefined, way);
    let result: ReturnType<typeof add>;
    try { result = add(rows, spoken); }
    catch (e) {
      if (spoken !== 'messy') throw e;
      console.error(e);
      result = add(rows.map((r) => ({ ...r, gap: Math.max(0.25, r.gap) })));
      setNote(`The speech is in your recording.${PLAIN}`);
    }
    for (const src of result.sources) addSource(src.id, src.samples, src.name);
    edit(() => result.project);
    setHead(Math.min(...result.project.lines.slice(-rows.length).map(l => l.a)));
  };
  const insertSong = (song: SongMade, where: 'head' | 'end') => {
    stop();
    // The empty track a new recording starts with goes: a song brings its own.
    const inUse = (x: Project): Project => ({ ...x, tracks: x.tracks.filter((t) => !(/^Speaker \d+$/.test(t.name) && !t.clips.length && t.id !== take?.track && !x.lines.some((l) => (l.track ?? firstVoice) === t.id))) });
    if (source.blank && !p.tracks.some((t) => t.clips.length)) { auto.current = false; setTitle((current) => (current === source.name || current === autoName.current ? song.title : current)); }
    const result = songTimeline(inUse(p), song, where === 'end' ? projectLen(p) : head, rate, newId);
    for (const src of result.sources) addSource(src.id, src.samples, src.name);
    edit(() => result.project);
  };
  // Make a listening and Make a song open over the page (make/MakeHost.tsx) and can work on while this changes, so
  // they are given what is here at the moment they add something.
  const adding = useRef({ insertSpeech, insertSong, head, any: hasSound });
  adding.current = { insertSpeech, insertSong, head, any: hasSound };
  const maker = useMaker({ into: 'recording', classId, head: () => (adding.current.any ? adding.current.head : null), onSpeech: (rows, where, spoken) => adding.current.insertSpeech(rows, where, spoken), onSong: (song, where) => adding.current.insertSong(song, where) });
  const off = !!rec || !!count.left || !!saving, noSound = off || !hasSound, giveOff = noSound || transcribing || keeping;
  const row = (label: string, value: string, input: ReactNode) => <Row label={label} value={value}>{input}</Row>;
  const seg = (label: string, names: string[], value: number, set: (i: number) => void) => <Choice label={label} names={names} value={value} onPick={set} />;
  const flip = (label: string, on: boolean, set: (v: boolean) => void) => <Flip label={label} on={on} set={set} />;
  const act = (label: string, onClick: () => void, icon: ReactNode, o: { off?: boolean; danger?: boolean } = {}) => <Do icon={icon} onClick={onClick} {...o}>{label}</Do>;
  const trackSettings = pickedTrack && (
    <>
      {seg('Background noise', ['Leave', 'Reduce', 'More'], pickedTrack.noise, (i) => setTrack(pickedTrack.id, { noise: i as 0 | 1 | 2 }))}
      {pickedTrack.noise > 0 && <NoiseFiner value={pickedTrack.noise} onSet={(v) => setTrack(pickedTrack.id, { noise: v })} />}
      {pickedTrack.noise > 0 && <BeforeAfter key={`${pickedTrack.id}|${pickedTrack.noise}|${pickedTrack.echo}`} off="" ready={() => new Set(pickedTrack.clips.map((c) => c.src)).forEach((src) => { if (src !== 'silence' && sources.current[src]) void backgroundOf(sources.current[src], rate); })} load={() => sample(pickedTrack)} ctx={ac} rate={rate} onStart={stop} />}
      {seg('Room echo', ['Leave', 'Reduce', 'More'], pickedTrack.echo, (i) => setTrack(pickedTrack.id, { echo: i as 0 | 1 | 2 }))}
      {cleanBusy && <span className="hint">{cleanBusy}</span>}
      {canEven(pickedTrack) && flip('Even out this voice', !!pickedTrack.even, (even) => setTrack(pickedTrack.id, { even }))}
      {canEven(pickedTrack) && pickedTrack.even && <span className="hint"><Levels track={pickedTrack} level={levels[pickedTrack.id]} /></span>}
      {flip('This is music', !!pickedTrack.music, (on) => setTrack(pickedTrack.id, on ? { music: true, under: true, dip: pickedTrack.dip ?? 12 } : { music: false, under: false }))}
      {pickedTrack.music && under(pickedTrack)}
      {voice.length > 1 && <div className="sx-dos">{act('Delete the track', removePicked, 'trash', { danger: true })}</div>}
    </>
  );
  // What was clicked, and nothing else.
  const part = sel && <StretchActions a={sel.a} b={sel.b} off={!!rec || !!saving} onPlay={() => playFrom(sel.a, sel.b)} onKeep={() => keepRange(sel.a, sel.b)} onCut={() => cutOut(sel.a, sel.b)}
    more={(() => { const t = voiceIn(sel.a, sel.b); return t && sayTrack(t.id, sel.a, sel.b) && !p.lines.some((l) => lineTrack(l) === t.id && l.a < sel.b && l.b > sel.a && isVoiced(l)) && act('Record this part again', () => { if (recordingNow()) return; stop(); setSaying({ track: t.id, parts: [{ text: '', a: sel.a, b: sel.b, room: [sel.a, sel.b] }] }); }, 'mic', { off: off || transcribing }); })()} />;
  const thing = take && taking ? (
    <>
      <h4>{taking.name}{take.b !== undefined && `, ${short(take.a!)} to ${short(take.b)}`}</h4>
      <MicInput label="Microphone" mic={mic} mics={mics} onChange={setMic} />
      {check.error ? <span className="hint warn" role="alert">{check.error}</span> : <MicMeter check={check} />}
      {flip('Count in 3, 2, 1', counting, setCounting)}
      {flip('Read from a script', take.read, (read) => setTake({ ...take, read }))}
      {!take.read && !taking.music && flip('Write a script from my voice with AI', autoScript, setAutoScript)}
      {take.read && <textarea aria-label="Script for this take" className="sx-scriptin" rows={8} value={take.text} onChange={(e) => setTake({ ...take, text: e.target.value })} placeholder="Type or paste it here, one sentence to a line." />}
      <button type="button" className="btn primary sx-start-take" onClick={() => void startRec()}>Record from {short(take.a ?? head)}</button>
      <span className="hint">Wear headphones, so the other tracks aren’t recorded again.{take.stop !== undefined ? ` It stops by itself at ${short(take.stop)}.` : ''}</span>
    </>
  ) : onStretch ? part : pickedClip && pick?.kind === 'clip' ? (
    <>
      <h4>{pickedClip.src === 'silence' ? pickedClip.caption || 'Silence' : pickedLabel}</h4>
      <span className="sx-when">{short(pickedClip.at)} to {short(clipEnd(pickedClip))}</span>
      {pickedClip.src !== 'silence' && (
        <>
          {row('Volume', `${Math.round(pickedClip.gain * 100)}%`, <input type="range" min={0} max={3} step={0.05} value={pickedClip.gain} onChange={(e) => setClip(pick.track, pickedClip.id, { gain: Number(e.target.value) }, 'cg' + pickedClip.id)} aria-label="Clip volume" />)}
          {(['fadeIn', 'fadeOut'] as const).map((k) => <Fragment key={k}>{row(k === 'fadeIn' ? 'Fade in' : 'Fade out', pickedClip[k] ? `${pickedClip[k].toFixed(1)} s` : 'None', <input type="range" min={0} max={Math.max(0.1, +Math.min(5, clipLen(pickedClip) / 2).toFixed(1))} step={0.1} value={pickedClip[k]} onChange={(e) => setClip(pick.track, pickedClip.id, { [k]: Number(e.target.value) }, k + pickedClip.id)} aria-label={k === 'fadeIn' ? 'Fade in' : 'Fade out'} />)}</Fragment>)}
        </>
      )}
      {pickedTrack?.kind === 'sfx' && <label className="field"><span>In the script</span><input value={pickedClip.caption ?? ''} placeholder="phone rings" onChange={(e) => setClip(pick.track, pickedClip.id, { caption: e.target.value }, 'caption' + pickedClip.id)} /></label>}
      {pickedTrack?.kind === 'voice' && pickedClip.src !== 'silence' && (
        <>
          <label className="field"><span>Voice</span>
            <NSelect aria-label="Voice" value={pickedClip.fx} onChange={(e) => setClip(pick.track, pickedClip.id, { fx: e.target.value as VoiceFx })}>{VOICE_FX.map((f) => <option key={f.k || 'none'} value={f.k}>{f.label}</option>)}</NSelect>
          </label>
          <div className="sx-dos">
            {act('Trim the quiet ends', trimQuiet, 'cut')}
            {act('Shorten long pauses', tighten, 'silence')}
            {!pickedTrack.music && act('Write a script from this clip', () => void makeTranscript(pickedClip), 'script', { off: off || transcribing })}
          </div>
          {tightened !== null && <span className="hint">{tightened ? `${tightened} long ${tightened === 1 ? 'pause' : 'pauses'} shortened.` : 'No long pauses found.'}</span>}
        </>
      )}
      <div className="sx-dos">{act('Delete', removePicked, 'trash', { danger: true })}</div>
    </>
  ) : pickedLine ? (
    <>
      <h4>Script line</h4>
      <span className="sx-when">{short(pickedLine.a)} to {short(pickedLine.b)}</span>
      {pickedLine.ai && <WayNow way={pickedLine.ai.way} />}
      <label className="field"><span>What is said</span><textarea aria-label="What is said" className="sx-line-text" rows={3} value={pickedLine.text} onChange={(e) => setLine(pickedLine.id, { text: e.target.value }, 'lt' + pickedLine.id)} /></label>
      {lineOwner ? <div className="field sx-speaker"><span>Speaker</span><span className="sx-speaker-row"><b>{lineOwner.name}</b><button type="button" className="sx-link" onClick={() => void renameTrack(lineOwner)}>Rename</button></span></div>
        : <label className="field"><span>Speaker</span><SuggestionInput aria-label="Speaker" value={pickedLine.who ?? ''} suggestions={p.lines.map(l => l.who ?? '')} onChange={(next) => setLine(pickedLine.id, { who: next || undefined }, 'lw' + pickedLine.id)} placeholder="A, B, or a name" /></label>}
      <div className="sx-dos">
        {act('Play this line', () => playFrom(pickedLine.a, pickedLine.b), <PlayIcon size={16} />)}
        {!isVoiced(pickedLine) && sayTrack(lineTrack(pickedLine), pickedLine.a, pickedLine.b) && act('Record this sentence again', () => sayLine(pickedLine), 'mic', { off: off || transcribing })}
        {isVoiced(pickedLine) && act('Make it again as…', () => { stop(); setAgain({ line: pickedLine }); }, <AiMark size={16} />, { off })}
        {act('Delete', removePicked, 'trash', { danger: true })}
      </div>
    </>
  ) : pickedTrack ? (
    <>
      <label className="field"><span>Name</span><input value={pickedTrack.name} onChange={(e) => setTrack(pickedTrack.id, { name: e.target.value }, 'tn' + pickedTrack.id)} /></label>
      {pickedTrack.kind === 'voice' ? trackSettings : under(pickedTrack)}
    </>
  ) : part;
  const room = roomTrack(p);
  const whole = (
    <>
      {way && <WayNow way={way} />}
      <div className="sx-tidy">
        <button type="button" className="btn" disabled={!plan || nothingToTidy(plan) || transcribing || !!rec || !!saving} onClick={tidyNow}>Tidy up</button>
        <span className="hint">{transcribing ? 'You can tidy up when the script is ready.' : plan ? toTidy(plan) : 'Looking for silence…'}</span>
      </div>
      {row('Volume', `${Math.round(p.gain * 100)}%`, <input type="range" min={0.2} max={3} step={0.05} value={p.gain} onChange={(e) => edit((x) => ({ ...x, gain: Number(e.target.value) }), 'mg')} aria-label="Volume" />)}
      {flip('Maximum volume', p.loud, (loud) => edit((x) => ({ ...x, loud })))}
      {overlaps(p) && seg('Talking over each other', ['Full', 'Less', 'Off'], OVERLAPS.indexOf(p.over ?? 'full'), (i) => edit((x) => setOverlap(x, OVERLAPS[i], newId)))}
      {room && seg('Room sound', ['Full', 'Quieter', 'Off'], room.mute || !room.gain ? 2 : room.gain < 1 ? 1 : 0, (i) => setTrack(room.id, { gain: ROOM_GAINS[i] || 1, mute: !ROOM_GAINS[i] }))}
      <ListeningTools p={p} heard={clean} voicesIn={voicesIn} levels={levels} onPausePoint={() => addMarker(true)} onOpenMarker={(m) => { setHead(m.t); openMarker(m); }} onEven={evenAll} onRepeats={repeats} onShorten={shorten} onSlower={() => { stop(); setSlow(true); }} onAgain={voiced.length ? () => { stop(); setAgain({}); } : undefined} />
    </>
  );
  const pane = (
    <div className="sx-pane">
      {paneTab === 'picked' ? thing : paneTab === 'script'
        ? <RecordingTranscript project={p} onLine={(id, patch) => setLine(id, patch, 'script' + id)} onEffect={(track, id, patch) => setClip(track, id, patch, 'caption' + id)} onSeek={(t) => { setHead(t); playFrom(t); }} onAdd={() => addLine()}
            tool={(l) => (isVoiced(l) ? <button type="button" className="sx-sayagain" aria-label="Make it again as…" data-tip="Make it again as…" disabled={off} onClick={() => { stop(); setAgain({ line: l }); }}><AiMark size={16} /></button> : sayTrack(lineTrack(l), l.a, l.b) && <SayAgainButton label="Record this sentence again" off={off || transcribing} onClick={() => sayLine(l)} />)} />
        : whole}
    </div>
  );
  const pickFile = () => fileIn.current?.click();
  const size = (kbps: number) => formatBytes((total * kbps * 1000) / 8);
  const q = SOUND_QUALITY.find((x) => x.k === quality)!;
  const adds: DocumentMenuItem[] = [
    { label: 'Sounds from this device…', icon: 'upload', disabled: off, run: pickFile },
    { label: 'Sound effect…', icon: 'bell', disabled: off, run: () => window.setTimeout(() => root.current?.querySelector<HTMLElement>('.sx-sfx .sx-sfxmenu > button')?.click(), 0) },
    { label: 'Make a listening…', icon: 'announce', disabled: off, run: () => { stop(); maker('listening'); } },
    { label: 'Make a song…', icon: 'music', disabled: off, run: () => { stop(); maker('song'); } },
    'sep',
    { label: 'Recording on a new track', icon: 'mic', disabled: off || transcribing, run: () => addVoiceTrack() },
    { label: 'Recording from a script', icon: 'script', disabled: off || transcribing, run: readFromScript },
    { label: 'Recording with others…', icon: 'groups', disabled: off, run: () => { stop(); setTogether(true); } },
    'sep',
    { label: 'Script line', icon: 'edit', disabled: off, run: () => addLine() },
    { label: 'Silence', icon: 'silence', disabled: noSound, run: () => setSilMode(true) },
    { label: 'Marker', icon: 'flag', hint: hintOf('marker'), disabled: noSound, run: () => addMarker() },
  ];
  const menus: { label: string; items: DocumentMenuItem[] }[] = [
    { label: 'File', items: [
      { label: 'New…', icon: 'plus', disabled: off, run: () => setAsking(true) },
      { label: 'Open from the list…', icon: 'folder', disabled: off, run: () => goTo('/media?show=recordings') },
      'sep',
      ...(inLessons ? [{ label: 'Update lessons…', icon: 'check', hint: hintOf('save'), disabled: noSound || transcribing || !unsaved, run: pressSave }] : []),
      { label: 'Save as a new recording…', icon: 'copyall', disabled: noSound || transcribing, run: () => void saveCopy() },
      ...(onSaveScript ? [{ label: 'Save only the script', icon: 'script', disabled: scriptSaving || transcribing || off, run: () => void saveScriptOnly() }] : []),
      { label: `Quality: ${q.label}`, icon: 'more', items: SOUND_QUALITY.map((x) => ({ label: x.label, checked: quality === x.k, hint: hasSound ? size(x.kbps) : undefined, run: () => setQuality(x.k) })) },
      { label: 'Download', icon: 'export', disabled: noSound || !!fileBusy, items: [
        { label: 'Sound (MP3)', icon: 'audio', hint: size(q.kbps), run: () => void download('mp3') },
        { label: 'Sound (WAV)', icon: 'audio', hint: formatBytes(44 + total * rate * 2), run: () => void download('wav') },
        { label: 'Script', icon: 'script', run: () => void download('txt') },
        { label: 'Captions (WebVTT)', icon: 'captions', run: () => void download('vtt') },
        { label: 'Captions (SRT)', icon: 'captions', run: () => void download('srt') },
      ] },
      'sep',
      ...(inLessons ? [{ label: 'Discard changes', icon: 'trash', danger: true, disabled: !unsaved || !!saving, run: () => void discard() }]
        : replace ? [{ label: 'Go back to the version you opened', icon: 'undo', disabled: p === initial || off, run: () => void discard() }] : []),
    ] },
    { label: 'Edit', items: [
      { label: 'Undo', icon: 'undo', hint: hintOf('undo'), disabled: !past.current.length || off, run: undo },
      { label: 'Redo', icon: 'redo', hint: hintOf('redo'), disabled: !future.current.length || off, run: redo },
      'sep',
      { label: 'Cut', icon: 'cut', hint: hintOf('cut'), disabled: !pickedClip, run: () => { if (copyClip()) removePicked(); } },
      { label: 'Copy', icon: 'copy', hint: hintOf('copyClip'), disabled: !pickedClip, run: () => void copyClip() },
      { label: 'Paste', icon: 'paste', hint: hintOf('paste'), disabled: !clipBoard.current || off, run: pasteClip },
      { label: 'Duplicate', icon: 'duplicate', hint: hintOf('duplicate'), disabled: !pickedClip, run: duplicate },
      { label: 'Split at the playhead', icon: 'videoSplit', hint: hintOf('split'), disabled: noSound, run: () => split() },
      'sep',
      { label: 'Select all', icon: 'selectAll', hint: hintOf('wholePart'), disabled: noSound, run: () => setSel({ a: 0, b: total }) },
      { label: 'Keep only the selection', icon: 'pick', disabled: !sel || off, run: () => sel && keepRange(sel.a, sel.b) },
      { label: 'Delete', icon: 'trash', hint: hintOf('remove'), disabled: off || !(sel || pick), run: () => (sel ? cutOut(sel.a, sel.b) : removePicked()) },
      { label: 'Delete and close the gap', icon: 'trash', hint: hintOf('closeGap'), disabled: off || !pickedClip, run: removeAndClose },
    ] },
    { label: 'Add', items: adds },
  ];
  return (
    <div ref={root} className={'daw sx side-pane-shell' + (silMode ? ' sil-mode' : '')} data-own-keys="" onPointerDownCapture={(e) => { e.currentTarget.dataset.by = 'mouse'; }}
      onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); }}
      onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); void importFiles(e.dataTransfer.files); } }}
      onPointerUp={(e) => {
        // A tick box, a choice or a slider worked with the mouse gives the keys back to the editor, so Space plays.
        const el = (e.target as HTMLElement).closest('label, input');
        const box = el instanceof HTMLLabelElement ? el.control : el;
        if (box instanceof HTMLInputElement && ['checkbox', 'radio', 'range'].includes(box.type)) window.setTimeout(() => box.blur(), 0);
      }}>
      {giving?.to === 'share' && <Suspense fallback={null}><ShareMedia item={giving.item} onClose={() => setGiving(null)} /></Suspense>}
      {giving?.to === 'lesson' && <AddToLesson media={giving.item} onClose={() => setGiving(null)} />}
      {together && <Suspense fallback={null}><RecordTogether onClose={() => setTogether(false)} /></Suspense>}
      <EditorBar
        mark={{ kind: 'audio', where: place === 'My Files' ? undefined : place, back: { to: '/media', label: backLabel, name: `Leave the Recording editor: ${backLabel}`, onClick: (e) => {
          e.preventDefault();
          if (unsaved) void leaveBy('mark');
          else onBack();
        } } }}
        name={<FileName className="sx-name" label="Name" least={18} value={title} onType={(v) => { named.current = true; auto.current = false; setTitle(v); }} placeholder="Name the recording" />}
        menus={menus} menusLabel="Recording menus"
        tools={canGive ? <>
          <EditorTool className="sx-words" label="Share" icon="lock" tip="Share this recording with colleagues" disabled={giveOff} onClick={() => void handOn('share')} />
          {withClasses && inLessons && <EditorTool className="sx-words" label="Add to a lesson" icon="plus" tip={unsaved ? 'Update lessons first' : 'Add to a lesson'} disabled={giveOff || unsaved} onClick={() => void handOn('lesson')} />}
        </> : undefined}
        main={inLessons ? { label: 'Update lessons', icon: 'check', tip: tipOf('Use the new version in your lessons', 'save'), disabled: noSound || transcribing || (!unsaved && quality === openedQuality.current), onClick: pressSave }
          : add ? { label: add, icon: 'plus', tip: add, disabled: noSound || transcribing || !!rec || keeping, onClick: () => void addIt() }
          : canGive && withClasses ? { label: 'Add to a lesson', tip: 'Add to a lesson', disabled: giveOff, onClick: () => void handOn('lesson') } : undefined}
      />
      <input ref={fileIn} type="file" accept="audio/*,video/*" multiple hidden onChange={(e) => (e.target.files && void importFiles(e.target.files), (e.target.value = ''))} />
      {atStart ? (
        <StartScreen
          recording={!!rec} busy={keeping || !!importBusy || !!count.left} seconds={recNow} peaks={livePeaks} reading={cueLines} cue={cue.current} error={recError || importBusy} mic={mics.find((d) => d.deviceId === mic.device)?.label || 'Microphone'}
          onRecord={() => void startRec()} onStop={stopRec} onMic={() => setMicOpen(true)} onDropRead={() => { setScriptText(''); takeScript(''); }}
          ways={[
            { label: 'Upload a sound', art: <UploadArt />, onClick: pickFile },
            { label: 'Make a listening', art: <SpeechArt />, onClick: () => maker('listening') },
            { label: 'Make a song', art: <SongArt />, onClick: () => maker('song') },
            { label: 'Read from a script', art: <ReadArt />, onClick: () => setReadOpen(true) },
          ]}
        />
      ) : <>
      <SidePaneLayout panels={panels} label="Settings" tabs={[['sound', 'Sound'], ['script', 'Script'], ...(picked ? [['picked', picked] as [PaneTab, string]] : [])]} tab={paneTab} onTab={openTab} pane={pane}>
      <Transport
        head={head} total={rec && head >= projectLen(p) ? null : projectLen(p)} playing={playing} meter={meter} 
        onStart={() => (setHead(0), playing && playFrom(0))} onNudge={nudge} onPlay={() => (rec ? stopRec() : toggle())}
        record={{ on: !!rec, label: rec ? 'Stop recording' : 'Record a new track', tip: rec ? tipOf('Stop recording', 'record') : `${tipOf('Record a new track from the playhead', 'record')}. Wear headphones.`, note: rec ? `Recording ${short(recNow)}` : undefined, onClick: () => (rec ? stopRec() : void startRec()) }}
        loop={{ on: loop, label: 'Loop the selection', onClick: () => setLoop((v) => !v) }}
        split={{ onClick: () => split() }}
        undo={{ disabled: !past.current.length, onClick: undo }}
        redo={{ disabled: !future.current.length, onClick: redo }}
        zoom={{ label: zoom <= 1 ? 'All' : `${Math.round(zoom * 10) / 10}×`, canOut: zoom > 1, onOut: () => zoomBy(1 / 1.6), onAll: () => view(1, 0), onIn: () => zoomBy(1.6), fit: { off: !stretch, onClick: zoomFit } }}
      />

        {rec && !cueLines.length && overTrack && (() => {
          const t = rec.at + recNow;
          const ls = p.lines.filter((l) => lineTrack(l) === overTrack && l.b > rec.at - 0.5 && l.text.trim()).sort((u, v) => u.a - v.a);
          if (!ls.length) return null;
          let i = ls.findIndex((l) => t < l.b);
          if (i < 0) i = ls.length - 1;
          return (
            <Prompter lines={ls} now={i} reading={t >= ls[i].a && t < ls[i].b} note={`The script uses the old timing. ${hintOf('record') ? 'Press R to stop.' : 'Press Stop when you’re done.'}`} />
          );
        })()}
        {rec && cueLines.length > 0 && <Prompter lines={cueLines} now={Math.max(0, cue.current - 1)} note={cue.current >= cueLines.length ? hintOf('record') ? 'Last line. Press R to stop.' : 'Last line. Press Stop when you’re done.' : cue.current ? 'Space for the next line' : 'Press Space as you start the first line'} />}
        {/* The timeline */}
        <div className="sx-tl" ref={scroller} onScroll={(e) => setScroll((e.target as HTMLElement).scrollLeft)} onWheel={wheel}>
          <div className="sx-inner" style={{ width: width + HEAD_W }}>
            <Ruler label="Tracks" add={adds} pps={pps} scroll={scroll} width={vw} onPointerDown={backgroundDown}>
              {inTime.map((m, i) => (
                <button key={m.id} type="button" className={'sx-flag' + (m.pause ? ' pause' : '') + (pickedMarker?.id === m.id ? ' picked' : '')} data-marker={m.id} style={{ left: X(m.t), maxWidth: Math.max(14, Math.min(180, i + 1 < inTime.length ? X(inTime[i + 1].t - m.t) - 2 : 180)) }} aria-label={`${m.name}, ${m.pause ? 'pause point' : 'marker'} at ${short(m.t)}`} aria-haspopup="dialog" aria-expanded={card === m.id} data-tip={`${m.name} · ${short(m.t)}`}
                  onPointerDown={markerDown(m)} onFocus={(e) => e.currentTarget.matches(':focus-visible') && setPick({ kind: 'marker', id: m.id })} onClick={() => { if (dragged.current) return void (dragged.current = false); if (card === m.id) return setCard(''); openMarker(m); }}>
                  <svg width="10" height="12" viewBox="0 0 10 12" aria-hidden="true"><path d={m.pause ? 'M1 0h8v8L5 12 1 8z' : 'M1 0v12M1 1h7L6 3.5 8 6H1'} /></svg><span>{m.name}</span>
                </button>
              ))}
            </Ruler>
            {voice.map((tr) => [
              <div key={tr.id} className={'sx-row sx-voice' + (tr.mute ? ' muted' : '') + (pickedTrack?.id === tr.id ? ' picked' : '')}>
                <TrackHead name={tr.name} onPick={() => setPick({ kind: 'track', id: tr.id })} onRename={() => void renameTrack(tr)} onMenu={(e) => openMenu(e, headItems(tr))} tip="Double-click to rename"
                  mute={{ on: tr.mute, onClick: () => setTrack(tr.id, { mute: !tr.mute }) }} solo={{ on: tr.solo, onClick: () => setTrack(tr.id, { solo: !tr.solo }) }} gain={{ value: tr.gain, onChange: (v) => setTrack(tr.id, { gain: v }, 'tg' + tr.id) }}>
                  {(tr.noise > 0 || tr.echo > 0) && <span className="sx-clean" data-tip="Cleaned up">✦</span>}
                  {take?.track === tr.id && !rec && <em className="sx-armed">Ready</em>}
                </TrackHead>
                <span className="sx-lane" data-track={tr.id} onPointerDown={backgroundDown} onContextMenu={laneMenu(tr)}>
                  {inOrder(tr.clips).map((c) => (
                    <ClipView key={c.id} c={c} kind="voice" name={thingName(tr, c)} track={pv.tracks.indexOf(tr)} onKeys={() => (setPick({ kind: 'clip', track: tr.id, id: c.id }), setSel(null))} onGain={(g, grp) => setClip(tr.id, c.id, { gain: g }, grp)} dips={dipDb(tr) ? dips : undefined} db={dipDb(tr)} src={heard.project.tracks.find((t) => t.id === tr.id)?.clips.find((x) => x.id === c.id)?.src ?? c.src} sounds={heard.sources} mixer={mixer} rate={rate} pps={pps} scroll={scroll} vw={vw} label={c.caption || names.current[c.src] || ''} dragging={dragId === c.id} picked={pick?.kind === 'clip' && pick.id === c.id} onDown={(m) => clipDown(tr, c, m)} onMenu={clipMenu(tr, c)} onPick={(x) => (setPick({ kind: 'clip', track: tr.id, id: c.id }), setSel(null), setHead(T(x)))} />
                  ))}
                  {rec && (recTrack.current ? recTrack.current === tr.id : voice[voice.length - 1].id === tr.id) && <span className="sx-recclip" style={{ left: X(rec.at), width: Math.max(4, livePeaks.length * 0.05 * pps, recNow * pps) }}>
                      <svg width="100%" height="100%" preserveAspectRatio="none" aria-hidden="true">
                        {livePeaks.map((v, i) => {
                          const h = Math.max(2, Math.min(1, v * 1.4) * 100);
                          return <rect key={i} x={i * 0.05 * pps} y={`${50 - h / 2}%`} width={Math.max(1, 0.05 * pps - 1)} height={`${h}%`} rx={1} />;
                        })}
                      </svg>
                    </span>}
                </span>
              </div>,
            // Music has no script, so it has no lane for one unless lines are there already.
            (!tr.music || pv.lines.some((l) => lineTrack(l) === tr.id)) && <div className="sx-row sx-script" key={'s-' + tr.id}>
              <span className="sx-head-cell">
                <b className="sx-tname">Script</b>
                <button type="button" className="sx-addto" onClick={() => addLine(tr.id)} aria-label="Add a line" data-tip="Add a line at the playhead"><PlusIcon /></button>
              </span>
              <span className="sx-lane" data-script-track={tr.id} onPointerDown={backgroundDown}>
                {pv.lines.filter((l) => lineTrack(l) === tr.id).sort((x, y) => x.a - y.a).map((l) => (
                  <button type="button" key={l.id} data-thing={l.id} data-order={pv.tracks.indexOf(tr)} data-at={l.a} aria-label={`${tr.name}, line, ${short(l.a)} to ${short(l.b)}: ${l.text.trim() || 'no words yet'}`} aria-pressed={pick?.kind === 'line' && pick.id === l.id} onFocus={(e) => e.currentTarget.matches(':focus-visible') && (setPick({ kind: 'line', id: l.id }), setSel(null))} className={'sx-line' + (dragId === l.id ? ' dragging' : '') + (pick?.kind === 'line' && pick.id === l.id ? ' picked' : '') + (l.text.trim() ? '' : ' blank')} style={{ left: X(l.a), width: Math.max(6, X(l.b) - X(l.a)) }} onPointerDown={lineDown(l, 'move')} title={l.text}>
                    <span className="sx-edge l" onPointerDown={lineDown(l, 'l')} />
                    <span className="sx-line-t">
                      {l.who && <b>{l.who}</b>}
                      {l.text || 'Type the line'}
                    </span>
                    <span className="sx-edge r" onPointerDown={lineDown(l, 'r')} />
                  </button>
                ))}
              </span>
            </div>
            ])}
            {sfxTracks.map((tr) => {
              const rows = stackRows(tr.clips);
              const n = Math.max(1, ...Object.values(rows).map((r) => r + 1));
              return (
                <div key={tr.id} className={'sx-row sx-sfx' + (tr.mute ? ' muted' : '') + (pickedTrack?.id === tr.id ? ' picked' : '')} style={{ height: Math.max(62, n * 30 + 12) }}>
                  <TrackHead name={tr.name} onPick={() => setPick({ kind: 'track', id: tr.id })} onRename={() => void renameTrack(tr)} onMenu={(e) => openMenu(e, headItems(tr))} tip="Double-click to rename"
                    mute={{ on: tr.mute, onClick: () => setTrack(tr.id, { mute: !tr.mute }) }}>
                    <EffectMenu onAdd={(k) => void addSfx(k)} onHear={(k) => void hearSfx(k)} mine={mySfx} />
                  </TrackHead>
                  <span className="sx-lane" onPointerDown={backgroundDown}>
                    {inOrder(tr.clips).map((c) => (
                      <ClipView key={c.id} c={c} kind="sfx" name={thingName(tr, c)} track={pv.tracks.indexOf(tr)} onKeys={() => (setPick({ kind: 'clip', track: tr.id, id: c.id }), setSel(null))} row={rows[c.id] ?? 0} dips={dipDb(tr) ? dips : undefined} db={dipDb(tr)} src={c.src} sounds={heard.sources} mixer={mixer} rate={rate} pps={pps} scroll={scroll} vw={vw} label={names.current[c.src] ?? ''} dragging={dragId === c.id} picked={pick?.kind === 'clip' && pick.id === c.id} onDown={(m) => clipDown(tr, c, m)} onMenu={clipMenu(tr, c)} />
                    ))}
                  </span>
                </div>
              );
            })}
            {/* the selection and the playhead run through every track */}
            {sel && <Stretch a={sel.a} b={sel.b} pps={pps} />}
            <Playhead at={X(head)} />
            {guide !== null && <span className="sx-guide" style={{ left: HEAD_W + X(guide) }} />}
          </div>
        </div>

      </SidePaneLayout>
      </>}

      <span className="sr" role="status">{said}</span>
      {count.left > 0 && <CountIn words="Recording starts in" left={count.left} note="Press Esc to stop." />}
      {!atStart && <EditorNote text={foot} busy={!silMode && !note && (!!importBusy || !recError && !error && !notKept && transcribing)} act={foot === note ? noteAct : foot === notKept && (stuck === 'changed' || stuck === 'gone') ? { label: 'Save as a new recording', go: () => void asNew() } : null} onClose={foot === note && noteAct ? () => setNote('') : undefined} />}
      {saving && <EditorBusy words="Saving in My Files…" done={saving.p} />}
      {micOpen && <MicWindow mic={mic} mics={mics} onMic={setMic} check={check} onOpen={setChecking} counting={counting} onCounting={setCounting} script={autoScript} onScript={setAutoScript} onClose={() => setMicOpen(false)} />}
      {readOpen && <ReadWindow value={scriptText} onUse={(t) => { setScriptText(t); takeScript(t); setReadOpen(false); }} onClose={() => setReadOpen(false)} />}
      {asking && <NewMedia onPick={newMedia} onClose={() => setAsking(false)} />}
      {cardMarker && <MarkerCard key={cardMarker.id} marker={cardMarker} question={askFirst} at={() => flagOf(cardMarker.id)?.getBoundingClientRect()} full={pausePoints(p).length >= MOST_POINTS} onChange={(patch, group) => setMarker(cardMarker.id, patch, group)} onDelete={() => { setCard(''); setPick(null); edit((x) => ({ ...x, markers: x.markers?.filter((m) => m.id !== cardMarker.id) })); say('Marker removed.'); }} onClose={closeCard} />}
      {saying && <SayAgain {...saying} voice={voiceOf(saying.track)} project={heard.project} sources={heard.sources} mix={mix} rate={rate} mixer={mixer} ac={ac} mic={mic} mics={mics} onMic={setMic} onKeep={keepSaid} onClose={() => setSaying(null)} />}
      {again && <MakeAgain p={p} made={!!source.aiMade} title={title} line={again.line} now={again.line ? again.line.ai?.way ?? way : way} onMake={makeAgain} onClose={() => setAgain(null)} />}
      {slow && <SlowerWindow p={p} title={title} onMake={makeSlower} onClose={() => setSlow(false)} />}
    </div>
  );
}

// A clip on its track: its own wave (after its effect and volume), edges to trim, corners to fade.
function ClipView({ c, dips, db = 0, name, track, onKeys, kind, row = 0, src, sounds, mixer, rate, pps, scroll, vw, label, picked, dragging, onDown, onMenu, onGain, onPick }: { c: Clip; dips?: Dip[]; db?: number; name: string; track: number; onKeys: () => void; dragging?: boolean; kind: 'voice' | 'sfx'; row?: number; src: string; sounds: Record<string, Float32Array>; mixer: () => Mixer; rate: number; pps: number; scroll: number; vw: number; label: string; picked: boolean; onDown: (m: 'move' | 'l' | 'r' | 'fi' | 'fo') => (e: React.PointerEvent) => void; onMenu?: (e: React.MouseEvent) => void; onGain?: (gain: number, group: string) => void; onPick?: (clientX: number) => void }) {
  // The clip's volume: a line across it, dragged up (louder, to 200%) or down (quieter, to silent). A click on
  // it picks the clip and a sideways drag moves it, as anywhere else on the clip.
  const [gainDrag, setGainDrag] = useState(false);
  const gainDown = (e: React.PointerEvent) => {
    if (!onGain || e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    const box = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect();
    const y0 = e.clientY;
    const g0 = c.gain;
    const x0 = e.clientX;
    const group = 'gain-' + c.id + '-' + Date.now();
    let on = false;
    const mv = (ev: PointerEvent) => {
      if (!on) {
        const dx = Math.abs(ev.clientX - x0), dy = Math.abs(ev.clientY - y0);
        if (Math.max(dx, dy) < 3) return;
        if (dx >= dy) return off(), onDown('move')(e);
        on = true;
        setGainDrag(true);
      }
      let g = g0 - ((ev.clientY - y0) / Math.max(20, box.height)) * 2;
      g = Math.max(0, Math.min(2, g));
      if (Math.abs(g - 1) < 0.04) g = 1; // a pull towards 100%
      onGain(Math.round(g * 100) / 100, group);
    };
    const off = () => {
      window.removeEventListener('pointermove', mv);
      window.removeEventListener('pointerup', up);
      setGainDrag(false);
    };
    const up = () => {
      off();
      if (!on) onPick?.(x0);
    };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
  };
  const cv = useRef<HTMLCanvasElement>(null);
  const [look] = useThemePref(); // light or dark: the wave takes its colour when it is drawn
  const left = c.at * pps;
  const w = Math.max(3, clipLen(c) * pps);
  // As recorded: drawn from the raw sound, with the clip’s fades and volume. With a voice effect: from the sound the
  // effect gives, which the worker makes; until it is here the last one stays.
  const data = sounds[src] as Float32Array | undefined;
  const [idx, setIdx] = useState<PeakIndex | null>(null);
  useEffect(() => {
    if (!data || c.src === 'silence') return;
    return sourcePeaks(data, setIdx);
  }, [data, c.src]);
  const [wave, setWave] = useState<Wave | null>(null);
  useEffect(() => {
    if (!c.fx || !data) return setWave(null);
    let on = true;
    void mixer().wave({ ...c, src }, sounds).then((x) => on && setWave(x)).catch(() => {});
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.fx, data, c.a, c.b, c.fadeIn, c.fadeOut]);
  // Only the visible part of a long clip is drawn.
  const from = Math.max(0, scroll - left - 50);
  const to = Math.min(w, scroll + vw - left + 50);
  useLayoutEffect(() => {
    const el = cv.current;
    if (!el || to <= from || !(c.fx ? wave : data && idx)) return;
    const dpr = window.devicePixelRatio || 1;
    const cw = Math.max(1, Math.round(to - from));
    const h = el.clientHeight;
    el.width = Math.round(cw * dpr);
    el.height = Math.round(h * dpr);
    const g = el.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, cw, h);
    g.fillStyle = getComputedStyle(el).color;
    drawWave(g, { width: cw, height: h, from, pps, rate, clip: c, ...(c.fx ? { y: wave!.y, idx: wave!.idx, done: true } : { y: data!, idx: idx! }) });
  }, [wave, idx, data, from, to, pps, rate, c, look]);
  const fi = c.fadeIn * pps;
  const fo = c.fadeOut * pps;
  return (
    <ClipBox kind={kind} state={(c.src === 'silence' ? ' silence' : '') + (picked ? ' picked' : '') + (dragging ? ' dragging' : '') + (c.fx ? ' has-fx' : '')} style={{ left, width: w, ...(kind === 'sfx' ? { top: 5 + row * 30, height: 26 } : {}) }} onDown={onDown} onMenu={onMenu} button={{ label: name, picked, thing: { id: c.id, track, at: c.at }, onKeys }}>
      <canvas ref={cv} className="sx-clip-wave" style={{ left: from, width: Math.max(0, to - from) }} />
      {w > 30 && (
        <span className="sx-clip-name">
          {c.src === 'silence' ? (c.caption && w < 84 ? c.caption : `${c.caption || 'Silence'} ${clipLen(c).toFixed(1)} s`) : label}
          {c.fx && <em>{VOICE_FX.find((f) => f.k === c.fx)?.label}</em>}
          {c.gain !== 1 && <em>{Math.round(c.gain * 100)}%</em>}
        </span>
      )}
      {dips && c.src !== 'silence' && <DipLine dips={dips} width={w} pps={pps} at={c.at} share={db / 18} />}
      {/* fades: a shaded slope, and a handle at each top corner */}
      {fi > 1 && (
        <svg className="sx-fade" style={{ left: 0, width: fi }} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 0 L0 100 Q 60 95 100 0 Z" />
        </svg>
      )}
      {fo > 1 && (
        <svg className="sx-fade" style={{ right: 0, width: fo }} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path d="M100 0 L100 100 Q 40 95 0 0 Z" />
        </svg>
      )}
      {onGain && c.src !== 'silence' && w > 24 && (
        <span className={'sx-gain' + (gainDrag ? ' on' : '')} style={{ top: `${(1 - c.gain / 2) * 100}%` }} onPointerDown={gainDown} onDoubleClick={(e) => (e.stopPropagation(), onGain(1, 'gain-reset-' + c.id))} data-tip="Drag up or down for this clip’s volume; double-click for 100%">
          {gainDrag && <b>{Math.round(c.gain * 100)}%</b>}
        </span>
      )}
      {w > 24 && (
        <>
          <span className="sx-fh" style={{ left: Math.min(w - 8, fi) - 5 }} onPointerDown={onDown('fi')} data-tip="Drag to fade in" />
          <span className="sx-fh" style={{ left: Math.max(0, w - fo) - 5 }} onPointerDown={onDown('fo')} data-tip="Drag to fade out" />
        </>
      )}
    </ClipBox>
  );
}

