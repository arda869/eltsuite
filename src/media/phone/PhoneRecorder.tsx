import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { PhoneSheet } from '../../components/phone';
import { archiveGet, type ArchiveItem, type ScriptLine } from '../../lib/archive';
import type { From } from '../../lib/openFile';
import { useLeaveGuard } from '../../lib/leaveGuard';
import { recordingEditorUrl } from '../../lib/recordingScript';
import { newId } from '../../lib/tasks';
import { encodeSoFar, savedQ } from '../../lib/audioEncode';
import { saveScript } from '../../editor/MediaNode';
import { drafts, flagDrafts, type KeptTake } from '../draftStore';
import { encodeAhead } from '../encodeAhead';
import { downloadTake } from '../keptTakes';
import { makeKeeper, Stuck, type Why } from '../keeper';
import { letGo, micError, openMic } from '../TakeCheck';
import { NOT_KEPT } from '../unsavedWork';
import { ListenView, PhoneMediaBar, SoundCard } from './ListenView';
import { clock, everyMs, spoken } from './takeTimes';
import { holdTake, keepSound, firstShape, makeSound, nameSound, putShape, reshape, voiceIn, LEFT, WHERE, writeProject, type Kept, type Made, type Shape } from './takes';
import { recordingScript } from '../../lib/recordingScript';
import { dayName, firstWords } from '../../lib/recordingName';
import { nothingToTidy, tidied, tidyPlan, tidyUp, toTidy } from '../../lib/tidy';
import { replacePart, sayParts, type SayPart } from '../../lib/resay';
import { openMixer, type Mixer } from '../../lib/soundJobs';
import { SayAgain, type NewTake } from '../SayAgain';
import type { Mic } from '../TakeCheck';
import type { TrackRef } from '../trackStore';
import { useRecordingMenu } from './useRecordingMenu';

// Recording on a phone: Record, Pause, Stop, and it is in My Files. There is no Save.
// What has been said so far is written to this browser all the time (takes.ts), so a call that takes the microphone, or
// the page being closed, never loses it. Only Cancel throws it away, and it asks.

type Step = 'ready' | 'opening' | 'on' | 'making' | 'done' | 'unread';
type Now = { rec: MediaRecorder; stream: MediaStream; ctx: AudioContext; parts: Blob[]; take: KeptTake; free: () => void; timer: number; thrown: boolean; written: number; safe: boolean; ahead: () => void };
const BARS = 42;

export function PhoneRecorder({ uid }: { uid: string }) {
  const navigate = useNavigate(), place = useLocation(), sent = place.state as { from?: From; record?: boolean } | null;
  const back = { label: 'Media Editor', to: sent?.from?.to ?? '/media', state: sent?.from?.state };
  const [step, setStep] = useState<Step>('ready'), [error, setError] = useState('');
  const [paused, setPaused] = useState(false), [taken, setTaken] = useState(false), [secs, setSecs] = useState(0), [bars, setBars] = useState<number[]>([]);
  const [leaving, setLeaving] = useState<{ go: (() => void) | null; wasOn: boolean } | null>(null);
  const now = useRef<Now | null>(null), alive = useRef(true);
  const [unsafe, setUnsafe] = useState(false);

  // ------------------------------------------------------------ while it records
  const write = async (n: Now, ask = false) => {
    if (ask && n.rec.state !== 'inactive') { try { n.rec.requestData(); } catch { /* between two states */ } await new Promise((ok) => setTimeout(ok, 0)); }
    if (n.thrown || !n.parts.length) return;
    n.take = { ...n.take, blob: new Blob(n.parts, { type: n.rec.mimeType || 'audio/webm' }) };
    n.written = performance.now();
    try { await drafts.keepTake(n.take); if (n.thrown) await drafts.dropTake(n.take); else flagDrafts(true); n.safe = true; } catch { n.safe = false; if (alive.current) setUnsafe(true); }
  };
  const starting = useRef(false);
  const start = async () => {
    if (starting.current || now.current) return;
    starting.current = true;
    setStep('opening'); setError('');
    let stream: MediaStream | undefined;
    try {
      stream = await openMic({ device: '', noise: true, echo: true, auto: true });
      if (!alive.current) return letGo(stream);
      const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find((t) => MediaRecorder.isTypeSupported?.(t));
      const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined), ctx = new AudioContext();
      void ctx.resume();
      const ears = ctx.createAnalyser(), buf = new Float32Array((ears.fftSize = 1024)); ctx.createMediaStreamSource(stream).connect(ears);
      const id = newId(), n: Now = { rec, stream, ctx, parts: [], take: { id, uid, where: WHERE, at: Date.now(), name: dayName(), blob: new Blob() }, free: holdTake(id), timer: 0, thrown: false, written: performance.now(), safe: false, ahead: () => {} };
      now.current = n;
      let heard = 0, last = performance.now(), size = 0; const list: number[] = [];
      rec.ondataavailable = (e) => {
        if (!e.data.size) return;
        n.parts.push(e.data); size += e.data.size;
        if (rec.state === 'recording' && performance.now() - n.written > everyMs(size)) void write(n);
      };
      rec.onpause = () => alive.current && setPaused(true);
      rec.onresume = () => { if (alive.current) { setPaused(false); setTaken(false); } };
      // However it stops, by Stop, or because the phone took the microphone away, what there is becomes the recording.
      rec.onstop = () => void finish(n);
      const track = stream.getAudioTracks()[0];
      track.onended = () => { if (rec.state !== 'inactive') rec.stop(); };
      // A phone call: it waits, and says so.
      track.onmute = () => { if (rec.state === 'recording') { rec.pause(); setTaken(true); void write(n, true); } };
      n.timer = window.setInterval(() => {
        const t = performance.now(), on = rec.state === 'recording';
        if (on) { heard += (t - last) / 1000; ears.getFloatTimeDomainData(buf); let top = 0; for (const v of buf) top = Math.max(top, Math.abs(v)); list.push(top); if (alive.current) { setSecs(heard); setBars(list.slice(-BARS)); } }
        last = t;
      }, 100);
      n.ahead = encodeAhead(() => new Blob(n.parts, { type: rec.mimeType || 'audio/webm' }), () => heard, (x, rate, off) => encodeSoFar(x, rate, savedQ(), off));
      rec.start(1000);
      setSecs(0); setBars([]); setPaused(false); setTaken(false); setUnsafe(false); setStep('on');
    } catch (e) {
      letGo(stream);
      now.current = null;
      if (alive.current) { setError(micError(e)); setStep('ready'); }
    } finally { starting.current = false; }
  };
  const shut = (n: Now) => { n.ahead(); window.clearInterval(n.timer); n.stream.getAudioTracks().forEach((t) => { t.onended = null; t.onmute = null; }); letGo(n.stream); void n.ctx.close().catch(() => {}); };
  const throwAway = (n: Now) => { n.thrown = true; now.current = null; if (n.rec.state !== 'inactive') n.rec.stop(); shut(n); void drafts.dropTake(n.take).catch(() => {}).then(n.free); };

  // ------------------------------------------------------------ what was said, in My Files
  const made = useRef<Made | null>(null), file = useRef<Kept | null>(null), named = useRef(''), lines = useRef<ScriptLine[]>([]), typed = useRef(false); // typed: the teacher chose the name
  const [url, setUrl] = useState<string | null>(null), [name, setName] = useState(''), [script, setScript] = useState<ScriptLine[]>([]), [writing, setWriting] = useState(''), [stuck, setStuck] = useState<Why | null>(null), [item, setItem] = useState<ArchiveItem | null>(null);
  // What the teacher changes here, once the script is there: Tidy up, and a sentence recorded again. Each change can be undone.
  // shape is the recording as it is now, keptAs what My Files has. Every sound that was recorded stays whole.
  const [shape, setShape] = useState<Shape | null>(null), [undo, setUndo] = useState<{ words: string; was: Shape }[]>([]), [busy, setBusy] = useState(false), [failed, setFailed] = useState(''), [inLesson, setInLesson] = useState(false);
  const wish = useRef<Shape | null>(null), keptAs = useRef<Shape | null>(null), tracks = useRef(new Map<string, TrackRef>());
  const mixer = useRef<Mixer | null>(null), ctx = useRef<AudioContext | null>(null);
  useEffect(() => () => { mixer.current?.close(); mixer.current = null; void ctx.current?.close(); ctx.current = null; }, []);
  const theMixer = () => (mixer.current ??= openMixer(made.current!.rate));
  const wear = (x: Shape) => {
    wish.current = x;
    setShape(x); setScript(recordingScript(x.p));
    setUrl((was) => { if (was) URL.revokeObjectURL(was); return URL.createObjectURL(x.blob); });
  };
  const change = async (p: Shape['p'], words: string, sorry: string, more?: { id: string; samples: Float32Array; name: string }) => {
    if (!shape || busy) return;
    setBusy(true); setFailed('');
    try { const x = await reshape(shape, p, made.current!.rate, theMixer(), more); if (alive.current) { setUndo((u) => [...u, { words, was: shape }]); wear(x); void keeper.flush(); } }
    catch (e) { console.warn(e); if (alive.current) setFailed(sorry); }
    if (alive.current) setBusy(false);
  };
  const plan = useMemo(() => (shape ? tidyPlan(shape.p, voiceIn(shape, made.current!.rate)) : null), [shape]);
  const [saying, setSaying] = useState<{ track: string; parts: SayPart[]; voice: [number, number][] } | null>(null);
  const [micOf, setMicOf] = useState<Mic>({ device: '', noise: true, echo: true, auto: false }), [mics, setMics] = useState<MediaDeviceInfo[]>([]);
  const sayLine = (i: number) => {
    const p = shape!.p, l = p.lines.filter((x) => x.text.trim()).sort((x, y) => x.a - y.a)[i], first = p.tracks[0].id, of = (x: typeof l) => x.track ?? first, t = l && p.tracks.find((x) => x.id === of(l));
    if (!t) return;
    const voice = t.clips.flatMap(voiceIn(shape!, made.current!.rate)).sort((x, y) => x[0] - y[0]);
    void navigator.mediaDevices.enumerateDevices().then((d) => { if (alive.current) setMics(d.filter((x) => x.kind === 'audioinput')); }).catch(() => {});
    setSaying({ track: t.id, voice, parts: sayParts(l, p.lines.filter((x) => of(x) === t.id), voice) });
  };
  const keepSaid = ([a, b]: [number, number], take: NewTake) => {
    const id = newId(), at = saying!.track;
    setSaying(null);
    void change(replacePart(shape!.p, at, a, b, { src: id, a: take.a, b: take.b, gain: take.gain }, newId), 'The new sentence is in the recording.', 'We couldn’t put the new sentence in the recording. Try again. Your recording is as it was.', { id, samples: take.samples, name: 'Recorded again' });
  };
  const keepNow = useRef<() => Promise<void>>(async () => {});
  keepNow.current = async () => {
    const n = now.current!, want = named.current;
    if (!file.current) {
      file.current = await keepSound(uid, n.take, made.current!, want);
      n.free();
      if (alive.current) {
        // A reload opens this recording, not a new one.
        if (window.location.pathname === '/media/recording/new') window.history.replaceState(window.history.state, '', recordingEditorUrl('user:' + uid, file.current.mediaId, file.current.archiveId));
        if (named.current === want && file.current.name !== want) { named.current = file.current.name; setName(file.current.name); }
      }
    }
    if (file.current.name !== named.current) {
      const to = named.current, is = await nameSound(uid, file.current.archiveId, to, !typed.current);
      file.current.name = is;
      if (named.current === to && is !== to) { named.current = is; if (alive.current) setName(is); }
    }
    if (lines.current.length) { await saveScript(uid, 'user:' + uid, file.current.mediaId, file.current.archiveId, lines.current); lines.current = []; }
    const x = wish.current;
    if (x && x !== keptAs.current) {
      try { await putShape(uid, file.current.archiveId, x, made.current!.rate, tracks.current); keptAs.current = x; }
      catch (e) {
        if (!(e instanceof Stuck) || e.why !== 'used') throw e;
        // It went in a lesson meanwhile: learners hear it, so what is on the screen goes back to what they hear.
        wish.current = keptAs.current;
        if (alive.current && keptAs.current) { wear(keptAs.current); setUndo([]); setInLesson(true); }
      }
    }
    const row = await archiveGet(uid, file.current.archiveId).catch(() => null);
    if (alive.current && row) setItem(row);
  };
  const [keeper] = useState(() => makeKeeper({ keep: () => keepNow.current(), dirty: () => !!made.current && (!file.current || file.current.name !== named.current || !!lines.current.length || wish.current !== keptAs.current), settle: () => 200, told: (w) => alive.current && setStuck(w) }));
  const begin = (p?: Shape['p']) => { const x = firstShape(made.current!, p); wish.current = keptAs.current = x; setShape(x); };
  const finish = async (n: Now) => {
    shut(n);
    if (n.thrown) return;
    if (alive.current) { setLeaving(null); setStep('making'); }
    await write(n);
    // The page has gone: the start page puts it in My Files the next time (LeftTakes).
    if (!alive.current) { n.free(); return void window.dispatchEvent(new Event(LEFT)); }
    try {
      made.current = await makeSound(n.take.blob);
    } catch (e) {
      console.warn(e);
      // Too short to hear, or this browser can’t read its own sound. It stays, to download.
      setStep('unread');
      return;
    }
    named.current = n.take.name; setName(n.take.name);
    if (!alive.current) return n.free();
    setUrl(URL.createObjectURL(made.current.blob)); setStep('done');
    void keeper.flush();
    setWriting('Writing the script…');
    try {
      const heard = await writeProject(made.current), said = recordingScript(heard);
      if (alive.current) { setScript(said); setWriting(said.length ? '' : 'No words were heard.'); begin(heard); }
      lines.current = said;
      // Named after its first words, unless the teacher has named it.
      const words = firstWords(said);
      if (words && !typed.current) { named.current = words; if (alive.current) setName(words); }
      if (said.length) void keeper.flush();
    } catch { if (alive.current) { setWriting('We couldn’t write the script. Your recording is safe.'); begin(); } }
  };

  // ------------------------------------------------------------ the page
  useEffect(() => {
    alive.current = true; keeper.start();
    const hidden = () => { const n = now.current; if (document.visibilityState === 'hidden' && n && n.rec.state !== 'inactive') void write(n, true); };
    const online = () => void keeper.flush();
    document.addEventListener('visibilitychange', hidden); window.addEventListener('pagehide', hidden); window.addEventListener('online', online);
    return () => {
      alive.current = false; keeper.stop();
      document.removeEventListener('visibilitychange', hidden); window.removeEventListener('pagehide', hidden); window.removeEventListener('online', online);
      const n = now.current;
      if (!n) return;
      if (n.rec.state !== 'inactive') n.rec.stop();
      // What is going up finishes; what can't is the start page's to try again.
      else void keeper.flush().then(n.free, n.free);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Record on the start page was the press that starts it; a reload waits for one here.
  useEffect(() => {
    if (!sent?.record) return;
    window.history.replaceState({ ...window.history.state, usr: { ...sent, record: undefined } }, '');
    void start();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // The screen stays on while it records: a phone that locks itself lets the microphone go.
  useEffect(() => {
    if (step !== 'on' || !navigator.wakeLock) return;
    let live = true, held: WakeLockSentinel | null = null;
    const hold = () => { if (document.visibilityState === 'visible') void navigator.wakeLock.request('screen').then((l) => { if (live) held = l; else void l.release(); }).catch(() => {}); };
    hold(); document.addEventListener('visibilitychange', hold);
    return () => { live = false; document.removeEventListener('visibilitychange', hold); void held?.release().catch(() => {}); };
  }, [step]);

  // Cancel, the arrow and Back ask first. It waits meanwhile, and goes on if the answer is no.
  const askFirst = (go: (() => void) | null) => {
    const n = now.current;
    if (leaving || !n || n.rec.state === 'inactive') return;
    const wasOn = n.rec.state === 'recording';
    if (wasOn) n.rec.pause();
    setLeaving({ go, wasOn });
  };
  useLeaveGuard(step === 'on', (go) => askFirst(go));
  const carryOn = () => { const n = now.current, was = leaving; setLeaving(null); if (was?.wasOn && n?.rec.state === 'paused') n.rec.resume(); };
  const drop = () => { const n = now.current, go = leaving?.go; setLeaving(null); if (n) throwAway(n); setStep('ready'); if (go) go(); else navigate(back.to, { state: back.state, replace: true }); };
  const another = () => navigate('/media/recording/new', { replace: true, state: { from: sent?.from, record: true } });
  const extra = useRecordingMenu(uid, item, () => navigate(back.to, { state: back.state }));

  if (step === 'done') return (
    <>
      <ListenView name={name} onName={(to) => { typed.current = true; named.current = to; setName(to); const n = now.current; if (n && !file.current) { n.take = { ...n.take, name: to }; void drafts.keepTake(n.take).catch(() => {}); } void keeper.flush(); }}
        card={<SoundCard title={name} url={url} length={shape?.duration ?? made.current?.duration ?? 0} />}
        changes={inLesson || !shape ? [] : [
          ...(failed ? [{ words: failed }] : []),
          ...(busy ? [{ words: 'Changing the recording…' }] : undo.length ? [{ words: undo[undo.length - 1].words, label: 'Undo', go: () => { wear(undo[undo.length - 1].was); setUndo(undo.slice(0, -1)); setFailed(''); void keeper.flush(); } }] : []),
          ...(!busy && plan && !nothingToTidy(plan) ? [{ words: toTidy(plan), label: 'Tidy up', go: () => void change(tidyUp(shape.p, plan, newId), tidied(plan), 'We couldn’t tidy up the recording. Try again. Your recording is as it was.') }] : []),
        ]} onAgain={inLesson || !shape || busy ? undefined : sayLine}
        script={script} writing={writing}
        note={inLesson ? 'A lesson plays this recording now. To change the recording, use a computer.' : stuck && stuck !== 'used' ? NOT_KEPT[stuck] : item ? 'This recording is in My Files. To cut the recording or add sounds, use a computer.' : 'One moment…'}
        onMenu={item ? extra.open : undefined} back={back} onAnother={another} onAdd={item ? extra.add : undefined} />
      {extra.windows}
      {saying && shape && <SayAgain {...saying} project={shape.heard.project} sources={shape.heard.sources} mix={shape.mix} rate={made.current!.rate} mixer={theMixer} ac={() => (ctx.current ??= new AudioContext())} mic={micOf} mics={mics} onMic={setMicOf} onKeep={keepSaid} onClose={() => setSaying(null)} />}
    </>
  );
  if (step === 'unread') return (
    <div className="pm"><PhoneMediaBar title="Recording" {...back} />
      <main className="pm-ready"><h2>We couldn’t hear anything in this recording</h2><p>The recording may be too short. Try again, or download the recording.</p>
        <button type="button" className="btn primary" onClick={() => { const n = now.current; if (n) throwAway(n); setStep('ready'); }}>Record again</button>
        <button type="button" className="btn" onClick={() => now.current && downloadTake(now.current.take)}>Download</button></main></div>
  );
  const on = step === 'on';
  return (
    <div className="pm">
      <PhoneMediaBar title="New recording" {...back} onBack={on ? () => askFirst(null) : undefined} />
      {step === 'ready' ? (
        <main className="pm-ready">
          <button type="button" className="pm-big" onClick={() => void start()}><i aria-hidden="true" /><span>Record</span></button>
          {error && <p className="pm-err" role="alert">{error}</p>}
        </main>
      ) : (
        <main className="pm-rec">
          <div className="pm-top">
            <strong className="pm-time" role="timer">{clock(secs)}</strong>
            <p role="status">{!on ? 'One moment…' : taken ? 'Paused. Something else needed the microphone. What you’ve said is saved.' : paused && !leaving ? 'Paused.' : unsafe ? 'This browser couldn’t keep a copy. Press Stop before you leave this page.' : 'Keep this page open while you talk.'}</p>
          </div>
          <div className={'pm-live' + (paused ? ' is-paused' : '')} aria-hidden="true">{Array.from({ length: BARS }, (_, i) => <i key={i} style={{ height: `${Math.max(5, Math.min(1, (bars[i - (BARS - bars.length)] ?? 0) * 1.6) * 100)}%` }} />)}</div>
          <div className="pm-acts">
            <button type="button" disabled={!on} onClick={() => askFirst(null)}><i><UiX /></i>Cancel</button>
            <button type="button" className="pm-stop" disabled={!on} onClick={() => { const n = now.current; if (n && n.rec.state !== 'inactive') n.rec.stop(); }}><i><b /></i>Stop</button>
            <button type="button" disabled={!on} onClick={() => { const r = now.current?.rec; if (r?.state === 'recording') r.pause(); else if (r?.state === 'paused') r.resume(); }}><i>{paused ? <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7.5" fill="var(--pm-red)" /></svg> : <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6.5" y="4.5" width="3.6" height="15" rx="1.2" /><rect x="13.9" y="4.5" width="3.6" height="15" rx="1.2" /></svg>}</i>{paused ? 'Carry on' : 'Pause'}</button>
          </div>
        </main>
      )}
      {leaving && <PhoneSheet title="Delete this recording?" onClose={carryOn} className="pm-ask">
        <p>The {spoken(secs)} you’ve recorded will be deleted. You can’t undo this.</p>
        <div><button type="button" className="btn pm-del" onClick={drop}>Delete recording</button><button type="button" className="btn primary" onClick={carryOn}>Keep recording</button></div>
      </PhoneSheet>}
    </div>
  );
}
const UiX = () => <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>;
