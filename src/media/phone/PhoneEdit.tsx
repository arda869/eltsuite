import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AddWindow } from '../../components/AddWindow';
import { PhoneSheet, SheetRow } from '../../components/phone';
import { ArchivePicker } from '../../editor/PictureDialog';
import type { ArchiveItem } from '../../lib/archive';
import { keepQ, SOUND_QUALITY, savedQ } from '../../lib/audioEncode';
import { Chevron } from '../../components/Chevron';
import { Loader } from '../../components/Loader';
import { carry, mayCarry, pinch, useBackCloses } from '../../lib/touch';
import { addRepeats, byTime, canEven, isSilence, longPauses, MOST_POINTS, nextMarker, shortenPauses, slowName } from '../../lib/listening';
import { clipEnd, clipLen, SFX, VOICE_FX, type Clip, type Marker, type Track } from '../../lib/mix';
import { covered, moved, type Span } from '../../lib/recordingPart';
import { sfxSamples, samplesOf, useMySfx } from '../../lib/sfxAudio';
import { bufferOf, peaks, type NoiseLevel } from '../../lib/sound';
import { songTimeline } from '../../lib/songTimeline';
import { speechTimeline } from '../../lib/speechTimeline';
import { newId } from '../../lib/tasks';
import { closeGap, cutTime, takeSilence } from '../../lib/timelineEdits';
import { nextSpeaker } from '../../lib/transcriptTimeline';
import { nothingToTidy, toTidy } from '../../lib/tidy';
import { effectGroups, justUsed, lately } from '../EffectMenu';
import { Handle } from '../PartPick';
import { Wave } from '../Player';
import { drawWave, sourcePeaks } from '../wave';
import { WAITS } from '../ListeningTools';
import { useMaker, type MakeKind } from '../make/maker';
import { PhoneMediaBar } from './ListenView';
import { clipAt, cutsAt, effectAt, keepOnly, lasts, moveClip, newClip, setClip, setTrack, silenceAt, silenceLong, soundEnd, soundOn, splitAt, tenths, twice, voiceTrack, without } from './edits';
import { Acts, Few, Jump, PlayMark, Slide, Step, TOOL } from './parts';
import { fileAt, samplesFrom, samplesIn, voiceIn, writtenIn, type Kept, type Shape } from './takes';
import type { Changes } from './useChanges';
import { VoiceTake } from './VoiceTake';
import './phone-edit.css';

// Cutting a recording on a phone. The sound moves under a line that stays in the middle; what is done is done at the line,
// or to the sound that is tapped. Every change is kept by itself and has Undo, as everywhere on a phone.

export function PhoneEdit({ changes, name, uid, onOpen, onClose }: { changes: Changes; name: string; uid: string; /** A recording made from this one. */ onOpen: (kept: Kept) => void; onClose: () => void }) {
  useBackCloses(true, onClose);
  useEffect(() => { if (!changes.shape) changes.open(); window.scrollTo(0, 0); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (changes.shape && !changes.stopped) return <Desk c={changes} shape={changes.shape} name={name} uid={uid} onOpen={onOpen} onClose={onClose} />;
  return (
    <div className="pm"><PhoneMediaBar title={name} label="Recording" onBack={onClose} />
      {changes.failed || changes.stopped ? <main className="pm-ready"><p role="alert">{changes.stopped || changes.failed}</p>{!changes.stopped && <button type="button" className="btn primary" onClick={changes.open}>Try again</button>}</main> : <Loader label="Getting the recording ready" />}
    </div>
  );
}

type Sheet = { k: 'trim' | 'add' | 'sound' | 'files' | 'effects' | 'voice' | 'more' | 'tracks' | 'gaps' | 'pauses' | 'slower' | 'quality' | 'markers' } | { k: 'clip' | 'track' | 'marker'; id: string };
const NEAREST = 6, FURTHEST = 320;
const secondsOf = (s: number) => `${(Math.round(s * 10) / 10).toString()} ${s === 1 ? 'second' : 'seconds'}`;

function Desk({ c, shape, name, uid, onOpen, onClose }: { c: Changes; shape: Shape; name: string; uid: string; onOpen: (kept: Kept) => void; onClose: () => void }) {
  const { p } = shape, rate = c.rate, end = Math.max(soundEnd(p), 0.1);
  const box = useRef<HTMLDivElement>(null), clockAt = useRef<HTMLElement>(null), [view, setView] = useState(360), [pps, setPps] = useState(() => Math.max(14, Math.min(48, 320 / end)));
  const head = useRef(0), [at, setAt] = useState(0), [playing, setPlaying] = useState(false), [sheet, setSheet] = useState<Sheet | null>(null);
  const scale = useRef(pps);
  scale.current = pps;
  useLayoutEffect(() => { const b = box.current!; const look = () => setView(b.clientWidth); look(); const eye = new ResizeObserver(look); eye.observe(b); return () => eye.disconnect(); }, []);
  // The line keeps its moment when the sound is drawn closer or further, or gets shorter.
  useLayoutEffect(() => { head.current = Math.min(head.current, end); box.current!.scrollLeft = head.current * pps; setAt(head.current); }, [pps, view, end]);
  const show = (t: number) => { head.current = t; if (clockAt.current) clockAt.current.textContent = tenths(t); };

  // ------------------------------------------------------------ playing
  const ctx = useRef<AudioContext | null>(null), node = useRef<{ s: AudioBufferSourceNode; frame: number } | null>(null), sound = useMemo(() => bufferOf(shape.mix, rate), [shape.mix, rate]);
  const ac = () => (ctx.current ??= new AudioContext());
  const stop = () => { const n = node.current; if (!n) return; node.current = null; cancelAnimationFrame(n.frame); n.s.onended = null; try { n.s.stop(); } catch { /* it had ended */ } setPlaying(false); setAt(head.current); };
  const play = (from = head.current >= end - 0.05 ? 0 : head.current, to?: number, move = true, again = false) => {
    stop();
    const a = ac(), s = a.createBufferSource(), n = { s, frame: 0 };
    void a.resume();
    s.buffer = sound; s.connect(a.destination);
    const began = a.currentTime + 0.03;
    if (again && to !== undefined) { s.loop = true; s.loopStart = from; s.loopEnd = to; }
    s.start(began, from, to === undefined || again ? undefined : Math.max(0.05, to - from));
    s.onended = () => { if (node.current === n) stop(); };
    const step = () => { if (node.current !== n) return; if (move) { const t = Math.min(end, Math.max(from, from + a.currentTime - began)); show(t); box.current!.scrollLeft = t * scale.current; } n.frame = requestAnimationFrame(step); };
    node.current = n; n.frame = requestAnimationFrame(step); setPlaying(true);
  };
  useEffect(() => () => { stop(); void ctx.current?.close(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => stop, [shape.mix]); // eslint-disable-line react-hooks/exhaustive-deps
  const go = (t: number) => { const on = playing, to = Math.max(0, Math.min(end, t)); stop(); show(to); setAt(to); box.current!.scrollLeft = to * pps; if (on) play(to); };
  const hear = async (k: string) => {
    stop();
    const mineOf = mine.find((x) => 'u:' + x.id === k), fx = SFX.find((x) => x.k === k), a = ac();
    void a.resume();
    const data = mineOf ? await samplesOf(mineOf.data, rate) : (await sfxSamples(k, rate, fx!.def ?? fx!.dur)).data, s = a.createBufferSource(), n = { s, frame: 0 };
    s.buffer = bufferOf(data, rate); s.connect(a.destination); s.onended = () => { if (node.current === n) stop(); }; s.start(); node.current = n;
  };

  // ------------------------------------------------------------ closer and further, with two fingers or the buttons
  const closer = (by: number) => setPps((v) => Math.max(NEAREST, Math.min(FURTHEST, v * by)));
  useEffect(() => pinch(box.current!, { start: stop, move: (s) => closer(s.scale) }), []); // eslint-disable-line react-hooks/exhaustive-deps

  // ------------------------------------------------------------ what can be done
  const mine = useMySfx(), file = useRef<HTMLInputElement>(null), line = () => Math.min(head.current, end), close = () => setSheet(null);
  const effect = (k: string) => {
    const own = mine.find((x) => 'u:' + x.id === k), fx = SFX.find((x) => x.k === k), label = own?.label ?? fx!.label, t = line();
    justUsed(k); close();
    c.edit(`${label} is in the recording.`, async (x, r) => {
      const id = 'sfx:' + k, had = x.raw[id], got = had ? { data: had, recorded: true } : own ? { data: await samplesOf(own.data, r), recorded: true } : await sfxSamples(k, r, fx!.dur);
      return { p: effectAt(x.p, id, label, t, fx?.def ?? got.data.length / r, newId), more: had ? undefined : { id, samples: got.data, name: label } };
    });
  };
  const newVoice = (samples: Float32Array, t: number, called: string, words: string) => c.edit(words, async (x, r) => {
    const id = newId(), clip = newClip(id, t, samples.length / r, newId), next = soundOn(x.p, { ...voiceTrack(`Speaker ${nextSpeaker(x.p.tracks)}`, newId), clips: [clip] });
    return { p: await writtenIn(next, clip.id, samples, r), more: { id, samples, name: called } };
  });
  const fromFile = (f: File) => {
    const t = line(), title = f.name.replace(/\.[a-z0-9]+$/i, '');
    c.edit(`“${title}” is in the recording.`, async (x, r) => {
      const samples = await samplesIn(f, r), id = newId(), clip = newClip(id, t, samples.length / r, newId), next = soundOn(x.p, { ...voiceTrack(title || 'Sound', newId), clips: [clip] });
      return { p: await writtenIn(next, clip.id, samples, r), more: { id, samples, name: title || 'Sound' } };
    });
  };
  // One from My Files comes with its script.
  const [fetching, setFetching] = useState(false), [wrong, setWrong] = useState('');
  const fromMyFiles = async (item: ArchiveItem) => {
    if (!item.home) return setWrong(`“${item.name}” is a link, so you can’t add it to a recording. Choose another sound.`);
    const t = line(); setWrong(''); setFetching(true);
    try {
      const { samples, script } = await samplesFrom(item, rate), id = newId();
      if (!here.current) return;
      close(); c.edit(`“${item.name}” is in the recording.`, async (x, r) => ({ p: await fileAt(x.p, id, item.name, t, samples, script, r), more: { id, samples, name: item.name } }));
    } catch (e) { console.warn(e); setWrong('We couldn’t add that sound. Check your connection and try again, or choose another. Your recording is as it was.'); }
    finally { setFetching(false); }
  };
  const here = useRef(true);
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  // A listening or a song is made over this page, and comes in at the line or at the end. If this page has gone, it is in My Files.
  const maker = useMaker({ into: 'recording', classId: 'user:' + uid, head: line,
    onSpeech: (rows, where, way) => { const t = line(); c.edit('The listening is in the recording.', (x, r) => {
      const add = (plain: boolean) => speechTimeline(x.p, plain ? rows.map((y) => ({ ...y, gap: Math.max(0.25, y.gap) })) : rows, r, newId, where === 'head' ? t : undefined, plain ? undefined : way);
      let made: ReturnType<typeof add>;
      try { made = add(false); } catch (e) { if (way !== 'messy') throw e; console.error(e); made = add(true); }
      return { p: made.project, more: made.sources };
    }); },
    onSong: (song, where) => { const t = line(); c.edit(`“${song.title}” is in the recording.`, (x, r) => { const made = songTimeline(x.p, song, where === 'head' ? t : soundEnd(x.p), r, newId); return { p: made.project, more: made.sources }; }); } });
  const make = (kind: MakeKind) => { stop(); close(); maker(kind); };
  const mark = (pause: boolean) => {
    const m: Marker = { id: newId(), t: Math.round(line() * 1000) / 1000, name: nextMarker(p), ...(pause ? { pause } : {}) };
    c.edit(pause ? `Learners’ players stop at ${tenths(m.t)}.` : `${m.name} is at ${tenths(m.t)}.`, (x) => ({ p: { ...x.p, markers: [...(x.p.markers ?? []), m] } }));
    setSheet({ k: 'marker', id: m.id });
  };
  const markers = byTime(p), points = markers.filter((m) => m.pause).length, voices = p.tracks.filter((t) => canEven(t) && t.clips.some((x) => !isSilence(x)));
  const sources = shape.raw, half = view / 2, steps = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300].find((s) => s * pps >= 64) ?? 600;
  const drop = (clip: Clip) => {
    let x0 = 0, x1 = 0;
    return (e: React.PointerEvent<HTMLElement>) => {
      stop(); x0 = x1 = e.clientX;
      const el = e.currentTarget;
      carry(e, { hold: 380, onto: '.pe-lane', within: box.current, move: (_, x) => { x1 = x; }, menu: { after: 700, open: () => setSheet({ k: 'clip', id: clip.id }) },
        drop: (place) => { if (!place || !el.isConnected) return; const to = clip.at + (x1 - x0) / scale.current; c.edit('The sound is in its new place.', (y) => ({ p: moveClip(y.p, clip.id, to, place.dataset.track ?? null, [line()], 12 / scale.current) })); } });
    };
  };
  // Why Split is off, said when it is tapped, until the line moves.
  const [why, setWhy] = useState<{ t: number; words: string } | null>(null);
  const noSplit = () => {
    const t = line();
    for (const tr of p.tracks) for (const x of tr.clips) {
      const start = Math.abs(t - x.at) <= 0.03;
      if (start || Math.abs(t - clipEnd(x)) <= 0.03) return `The line is at the ${start ? 'start' : 'end'} of ${isSilence(x) ? 'a silence' : `“${tr.kind === 'voice' ? tr.name : shape.names[x.src] ?? tr.name}”`}. Move the line into the sound to split it.`;
    }
    return 'There’s no sound at the line. Move a sound under the line to split it.';
  };
  const status = c.failed || c.busy || (why?.t === at && why.words) || c.last || c.told;
  return (
    <div className="pm pe">
      <PhoneMediaBar title={name} label="Recording" onBack={onClose} end={<button type="button" className="pm-more" aria-label="Undo" disabled={!c.undo || !!c.busy} onClick={c.undo}>{TOOL.undo}</button>} />
      <main className="pe-main">
        <p className={'pe-say' + (c.failed ? ' is-bad' : '')} role={c.failed ? 'alert' : 'status'}>{status || 'Move the sound under the line. Tap a sound to change it.'}</p>
        <div className="pe-time">
          <button type="button" aria-label="Show more of the recording" disabled={pps <= NEAREST} onClick={() => closer(1 / 1.6)}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m20 20-4.8-4.8M8 10.5h5" /></svg></button>
          <span><strong ref={clockAt}>{tenths(at)}</strong><small>of {tenths(end)}</small></span>
          <button type="button" aria-label="Show the recording closer" disabled={pps >= FURTHEST} onClick={() => closer(1.6)}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m20 20-4.8-4.8M8 10.5h5M10.5 8v5" /></svg></button>
        </div>
        <div className="pe-desk">
          <div className="pe-scroll" ref={box}
            onPointerDown={() => { if (node.current) stop(); }} onScroll={(e) => { if (!node.current) { const t = Math.max(0, Math.min(end, e.currentTarget.scrollLeft / pps)); show(t); setAt(t); } }}>
            <div className="pe-in" style={{ width: end * pps + view }}>
              <div className="pe-ruler" aria-hidden="true">{Array.from({ length: Math.floor(end / steps) + 1 }, (_, i) => <i key={i} style={{ left: half + i * steps * pps }}>{steps < 1 ? tenths(i * steps) : `${Math.floor((i * steps) / 60)}:${String((i * steps) % 60).padStart(2, '0')}`}</i>)}</div>
              {markers.length > 0 && <div className="pe-flags">{markers.map((m) => <button key={m.id} type="button" className={m.pause ? 'is-pause' : ''} style={{ left: half + m.t * pps }} aria-label={`${m.pause ? 'Pause point' : m.name}, ${tenths(m.t)}`} onClick={() => setSheet({ k: 'marker', id: m.id })}><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{m.pause ? <path d="M7 5h3.4v14H7zM13.6 5H17v14h-3.4z" /> : <path d="M6 3h2v18H6zM8 4h11l-3 4 3 4H8z" />}</svg></button>)}</div>}
              {p.tracks.filter((t) => t.clips.length > 0 || t.kind === 'voice').map((t) => (
                <section key={t.id} className={'pe-track is-' + t.kind + (t.mute ? ' is-off' : '')} aria-label={t.name}>
                  <button type="button" className="pe-name" onClick={() => { stop(); setSheet({ k: 'track', id: t.id }); }} aria-label={`Settings for ${t.name}`}>{t.name}{t.mute && <i>Off</i>}<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg></button>
                  <div className="pe-lane" data-track={t.id}>
                    <LaneWave track={t} sources={sources} rate={rate} pps={pps} half={half} view={view} box={box} />
                    {t.clips.map((x) => <button key={x.id} type="button" className={'pe-clip' + (isSilence(x) ? ' is-silence' : '')} ref={mayCarry} style={{ left: half + x.at * pps, width: Math.max(10, clipLen(x) * pps) }} onPointerDown={drop(x)} onClick={() => { stop(); setSheet({ k: 'clip', id: x.id }); }} aria-haspopup="dialog"
                      aria-label={`${isSilence(x) ? 'Silence' : x.caption ? shape.names[x.src] ?? 'Sound' : 'Sound'}, ${tenths(x.at)} to ${tenths(clipEnd(x))}`}>{t.kind === 'sfx' && <span>{shape.names[x.src]}</span>}{isSilence(x) && clipLen(x) * pps > 58 && <span>Silence</span>}</button>)}
                  </div>
                </section>
              ))}
            </div>
          </div>
          <i className="pe-line" tabIndex={0} role="slider" aria-label="Place in the recording" aria-valuemin={0} aria-valuemax={Math.round(end)} aria-valuenow={Math.round(at)} aria-valuetext={tenths(at)}
            onKeyDown={(e) => { const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (by && e.target === e.currentTarget) { e.preventDefault(); go(head.current + by); } }} />
        </div>
        <div className="pe-play">
          <button type="button" aria-label="Back 5 seconds" onClick={() => go(head.current - 5)}><Jump by={-5} /></button>
          <button type="button" className="pe-go" aria-label={playing ? 'Pause' : 'Play'} onClick={() => (playing ? stop() : play())}><PlayMark on={playing} /></button>
          <button type="button" aria-label="Forward 5 seconds" onClick={() => go(head.current + 5)}><Jump by={5} /></button>
        </div>
      </main>
      <nav className="pe-tools" aria-label="Change the recording">
        {([['Trim', TOOL.trim, () => setSheet({ k: 'trim' })], ['Split', TOOL.split, () => c.edit(`Split at ${tenths(line())}.`, (x) => ({ p: splitAt(x.p, line(), newId) })), !cutsAt(p, at)], ['Silence', TOOL.silence, () => { const t = line(); c.edit(`A silence of 2 seconds is at ${tenths(t)}. Tap the silence to change it.`, (x, r) => ({ p: silenceAt(x.p, t, 2, newId), more: x.raw.silence ? undefined : { id: 'silence', samples: new Float32Array(Math.round(r * 120)), name: 'Silence' } })); }], ['Add', TOOL.add, () => setSheet({ k: 'add' })], ['More', TOOL.more, () => setSheet({ k: 'more' })]] as [string, ReactNode, () => void, boolean?][])
          .map(([label, icon, act, off]) => <button key={label} type="button" aria-disabled={off || undefined} onClick={() => { stop(); if (off) setWhy({ t: at, words: noSplit() }); else act(); }}>{icon}<span>{label}</span></button>)}
      </nav>
      <input ref={file} type="file" accept="audio/*,video/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) fromFile(f); }} />

      {sheet?.k === 'trim' && <Trim shape={shape} end={end} at={at} playing={playing} play={(a, b, again) => play(a, b, false, again)} stop={stop} onClose={close}
        onKeep={(s) => { close(); c.edit(`Only ${tenths(s.a)} to ${tenths(s.b)} is kept.`, (x) => ({ p: keepOnly(x.p, s.a, s.b, newId) })); }} onCut={(s) => { close(); c.edit(`${tenths(s.a)} to ${tenths(s.b)} is cut out.`, (x) => ({ p: cutTime(x.p, s.a, s.b, newId, 0.01) })); }} />}
      {sheet?.k === 'add' && <PhoneSheet title="Add at the line" sub={tenths(at)} onClose={close}>
        <SheetRow icon="bell" label="A sound effect" hint="A bell, a phone, rain and more" onClick={() => setSheet({ k: 'effects' })} />
        <SheetRow icon="mic" label="Another voice" hint="Recorded while you listen, on its own track" onClick={() => { c.seeMics(); setSheet({ k: 'voice' }); }} />
        <SheetRow icon="audio" label="A sound" hint="From My Files or this phone, or one you make" onClick={() => setSheet({ k: 'sound' })} />
        <SheetRow icon="flag" label="A marker" hint="A place for you to find again" onClick={() => mark(false)} />
        <SheetRow icon="pause" label="A pause point" hint={points >= MOST_POINTS ? 'This recording has 50 pause points, which is the maximum.' : 'Learners’ players stop here, for a question'} disabled={points >= MOST_POINTS} onClick={() => mark(true)} />
      </PhoneSheet>}
      {sheet?.k === 'sound' && <PhoneSheet title="Add a sound" sub={`At the line, ${tenths(at)}`} onClose={close} back={() => setSheet({ k: 'add' })}>
        <SheetRow icon="folder" label="My Files" hint="Recordings, songs and videos you have" onClick={() => { setWrong(''); setSheet({ k: 'files' }); }} />
        <SheetRow icon="upload" label="From this phone" onClick={() => { close(); file.current?.click(); }} />
        <SheetRow icon="announce" label="Make a listening" hint="AI writes a script and reads it aloud" onClick={() => make('listening')} />
        <SheetRow icon="music" label="Make a song" hint="AI writes lyrics and sings them" onClick={() => make('song')} />
      </PhoneSheet>}
      {sheet?.k === 'files' && <AddWindow title="Add a sound" source="files" onSource={() => {}} onClose={close} status={fetching ? 'Adding…' : wrong || undefined}
        sources={[{ k: 'files', label: 'My Files', icon: 'folder', about: 'Your recordings, songs and videos.' }]}>
        <ArchivePicker uid={uid} kind="sound" busy={fetching} onPick={(l) => { if (l[0]) void fromMyFiles(l[0]); }} onUpload={() => { close(); file.current?.click(); }} />
      </AddWindow>}
      {sheet?.k === 'effects' && <Effects mine={mine} onHear={(k) => void hear(k)} onAdd={effect} back={() => setSheet({ k: 'add' })} onClose={() => { stop(); close(); }} />}
      {sheet?.k === 'voice' && <VoiceTake mic={c.mic} mics={c.mics} onMic={c.setMic} rate={rate} play={() => play()} stop={stop} onClose={close} onDone={(() => { const t = line(); return (samples: Float32Array) => { close(); newVoice(samples, t, 'Another voice', 'The new voice is in the recording.'); }; })()} />}
      {sheet?.k === 'more' && <PhoneSheet title="The whole recording" onClose={close}>
        {c.plan && !nothingToTidy(c.plan) && <SheetRow icon="check" label="Tidy up" hint={toTidy(c.plan)} onClick={() => { close(); c.tidy(); }} />}
        {voices.length > 0 && <SheetRow icon={TOOL.even} label="Even out voices" hint="Every voice as loud as the others" checked={voices.every((t) => t.even)} onClick={() => { const on = !voices.every((t) => t.even); c.edit(on ? 'The voices are even now.' : 'The voices are as recorded.', (x) => ({ p: { ...x.p, tracks: x.p.tracks.map((t) => (canEven(t) ? { ...t, even: on } : t)) } })); }} />}
        <SheetRow icon={TOOL.tracks} label="Tracks" hint={p.tracks.map((t) => t.name).join(', ')} onClick={() => setSheet({ k: 'tracks' })} />
        {markers.length > 0 && <SheetRow icon="flag" label="Markers and pause points" hint={`${markers.length}`} onClick={() => setSheet({ k: 'markers' })} />}
        <SheetRow icon={TOOL.silence} label="Shorter pauses" onClick={() => setSheet({ k: 'pauses' })} />
        <SheetRow icon="reply" label="Gaps to repeat" hint="A silence after each line, for learners to say the line" onClick={() => setSheet({ k: 'gaps' })} />
        <SheetRow icon="timer" label="Slower version" hint="A new recording for a lower level" onClick={() => setSheet({ k: 'slower' })} />
        <SheetRow icon="audio" label="Sound quality" hint={SOUND_QUALITY.find((x) => x.k === savedQ())!.label} onClick={() => setSheet({ k: 'quality' })} />
        <SheetRow icon="duplicate" label="Save as a new recording" hint="This one stays as it is" onClick={() => { close(); void c.asNew(uid, `${name} 2`).then((k) => { if (k) onOpen(k); }); }} />
      </PhoneSheet>}
      {sheet?.k === 'quality' && <PhoneSheet title="Sound quality" sub="For this recording, and the ones you save after it." onClose={close} back={() => setSheet({ k: 'more' })}>
        <Few label="Quality" value={savedQ()} list={SOUND_QUALITY.map((x) => ({ k: x.k, label: x.label }))} onSet={(k) => { const x = SOUND_QUALITY.find((q) => q.k === k)!; close(); keepQ(k); c.edit(`The quality is ${x.label.toLowerCase()} now.`, (y) => ({ p: { ...y.p } })); }} />
        <p className="pe-none">{SOUND_QUALITY.find((x) => x.k === savedQ())!.about}.</p>
      </PhoneSheet>}
      {sheet?.k === 'tracks' && <PhoneSheet title="Tracks" onClose={close} back={() => setSheet({ k: 'more' })}>{p.tracks.map((t) => <SheetRow key={t.id} label={t.name} hint={t.mute ? 'Off' : `${Math.round(t.gain * 100)}%`} onClick={() => setSheet({ k: 'track', id: t.id })} />)}</PhoneSheet>}
      {sheet?.k === 'markers' && <PhoneSheet title="Markers and pause points" onClose={close} back={() => setSheet({ k: 'more' })}>{markers.map((m) => <SheetRow key={m.id} icon={m.pause ? 'pause' : 'flag'} label={m.ask || m.name} hint={tenths(m.t)} onClick={() => { go(m.t); setSheet({ k: 'marker', id: m.id }); }} />)}</PhoneSheet>}
      {sheet?.k === 'gaps' && <Gaps c={c} shape={shape} onClose={close} back={() => setSheet({ k: 'more' })} />}
      {sheet?.k === 'pauses' && <Pauses c={c} shape={shape} onClose={close} back={() => setSheet({ k: 'more' })} />}
      {sheet?.k === 'slower' && <Slower c={c} name={name} uid={uid} end={end} onOpen={onOpen} onClose={close} back={() => setSheet({ k: 'more' })} />}
      {sheet && 'id' in sheet && sheet.k === 'clip' && clipAt(p, sheet.id) && <ClipSheet c={c} shape={shape} id={sheet.id} hear={(a, b) => (playing ? stop() : play(a, b, false))} playing={playing} onClose={() => { stop(); close(); }} />}
      {sheet && 'id' in sheet && sheet.k === 'track' && p.tracks.some((t) => t.id === sheet.id) && <TrackSheet c={c} t={p.tracks.find((t) => t.id === sheet.id)!} last={p.tracks.filter((t) => t.kind === 'voice').length < 2} onClose={close} />}
      {sheet && 'id' in sheet && sheet.k === 'marker' && markers.some((m) => m.id === sheet.id) && <MarkerSheet c={c} m={markers.find((m) => m.id === sheet.id)!} full={points >= MOST_POINTS} end={end} onClose={close} />}
    </div>
  );
}

// The sounds of one track as they are on the screen now: only what can be seen is drawn.
function LaneWave({ track, sources, rate, pps, half, view, box }: { track: Track; sources: Record<string, Float32Array>; rate: number; pps: number; half: number; view: number; box: React.RefObject<HTMLDivElement | null> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current!, b = box.current!, dpr = Math.min(3, window.devicePixelRatio || 1), h = 64;
    let frame = 0, offs: (() => void)[] = [];
    const known = new Map<string, Parameters<typeof drawWave>[1]['idx']>();
    const draw = () => {
      frame = 0;
      const g = el.getContext('2d');
      if (!g) return;
      el.width = Math.round(view * dpr); el.height = h * dpr;
      g.scale(dpr, dpr); g.fillStyle = getComputedStyle(el).color;
      const left = b.scrollLeft - half;
      for (const c of track.clips) {
        const idx = known.get(c.src), x = c.at * pps - left, w = clipLen(c) * pps;
        if (!idx || x > view || x + w < 0) continue;
        const from = Math.max(0, Math.floor(-x));
        g.save(); g.translate(x + from, 4); drawWave(g, { width: Math.min(view, w - from), height: h - 8, from, pps, rate, clip: c, y: sources[c.src], idx }); g.restore();
      }
    };
    const soon = () => { frame ||= requestAnimationFrame(draw); };
    offs = [...new Set(track.clips.map((c) => c.src))].filter((s) => s !== 'silence' && sources[s]).map((s) => sourcePeaks(sources[s], (idx) => { known.set(s, idx); soon(); }));
    draw(); b.addEventListener('scroll', soon, { passive: true });
    return () => { b.removeEventListener('scroll', soon); cancelAnimationFrame(frame); offs.forEach((f) => f()); };
  }, [track, sources, rate, pps, half, view, box]);
  return <canvas ref={canvas} aria-hidden="true" style={{ width: view, height: 64 }} />;
}

/** Two handles on the whole recording: keep what is between them, or cut it out. */
function Trim({ shape, end, at, playing, play, stop, onKeep, onCut, onClose }: { shape: Shape; end: number; at: number; playing: boolean; play: (a: number, b: number, again: boolean) => void; stop: () => void; onKeep: (s: Span) => void; onCut: (s: Span) => void; onClose: () => void }) {
  const [again, setAgain] = useState(false), [s, setS] = useState<Span>({ a: 0, b: end }), wave = useMemo(() => peaks(shape.mix, 600), [shape.mix]), whole = s.a < 0.02 && s.b > end - 0.02;
  const set = (x: Span) => { stop(); setS(x); };
  const lines = useMemo(() => shape.p.lines.filter((l) => l.text.trim() && !l.untimed).sort((a, b) => a.a - b.a), [shape.p.lines]), on = covered(lines.map((l, i) => ({ text: l.text, a: l.a, b: l.b, i })), s);
  return (
    <PhoneSheet title="Trim" sub="Choose a part. Then keep only that part, or cut that part out." onClose={() => { stop(); onClose(); }} className="pe-sheet">
      <div className="pe-trim"><Wave wave={wave} duration={end} time={0} height={72} range={s} label="Place in the recording" onSeek={() => {}} onRange={(r) => { if (r && r.b - r.a >= 0.5) set(moved(r, 'b', r.b, end)); }} />
        <Handle side="a" t={s.a} long={end} from={0} onMove={(t) => set(moved(s, 'a', t, end))} /><Handle side="b" t={s.b} long={end} from={0} onMove={(t) => set(moved(s, 'b', t, end))} /></div>
      <Step label="Start" value={s.a} words={tenths} by={0.1} max={s.b - 0.5} onSet={(a) => set(moved(s, 'a', a, end))} />
      <Step label="End" value={s.b} words={tenths} by={0.1} min={s.a + 0.5} max={end} onSet={(b) => set(moved(s, 'b', b, end))} />
      <div className="pe-pair">
        <button type="button" className="btn" disabled={at > s.b - 0.5} onClick={() => set(moved(s, 'a', at, end))}>Start at the line</button><button type="button" className="btn" disabled={at < s.a + 0.5} onClick={() => set(moved(s, 'b', at, end))}>End at the line</button>
      </div>
      {lines.length > 1 && <details className="pe-lines"><summary>Choose by sentence<Chevron size={18} /></summary>{lines.map((l, i) => { const chosen = !!on && !whole && i >= on[0] && i <= on[1]; return <button key={l.id} type="button" aria-pressed={chosen} onClick={() => set(moved({ a: l.a, b: Math.min(end, l.b) }, 'b', l.b, end))}><small>{tenths(l.a)}</small>{l.text}</button>; })}</details>}
      <SheetRow label="Play the part again and again" checked={again} onClick={() => { stop(); setAgain(!again); }} />
      <Acts><button type="button" className="btn pe-hear" aria-label={playing ? 'Stop' : 'Play the part'} onClick={() => (playing ? stop() : play(s.a, s.b, again))}><PlayMark on={playing} size={22} /></button>
        <button type="button" className="btn" disabled={whole} onClick={() => { stop(); onCut(s); }}>Cut out</button><button type="button" className="btn primary" disabled={whole} onClick={() => { stop(); onKeep(s); }}>Keep this part</button></Acts>
    </PhoneSheet>
  );
}

function Effects({ mine, onHear, onAdd, onClose, back }: { mine: ReturnType<typeof useMySfx>; onHear: (k: string) => void; onAdd: (k: string) => void; onClose: () => void; back: () => void }) {
  const [q, setQ] = useState(''), [recent] = useState(lately), groups = effectGroups(q, mine, [], recent);
  return (
    <PhoneSheet title="Sound effects" onClose={onClose} back={back} className="pe-sheet pe-tall">
      <input className="pe-find" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the sounds" aria-label="Search the sounds" enterKeyHint="search" />
      {groups.length ? groups.map((g) => <section key={g.name} className="pe-fx"><h3>{g.name}</h3>{g.items.map((x) => <div key={x.k}><button type="button" className="pe-hear" aria-label={`Hear ${x.label}`} onClick={() => onHear(x.k)}><PlayMark on={false} size={20} /></button><button type="button" onClick={() => onAdd(x.k)} aria-label={`Add ${x.label}`}><span>{x.label}</span><small>{lasts(x.dur)}</small></button></div>)}</section>)
        : <p className="pe-none" role="status">No sounds match “{q.trim()}”. Try another word.</p>}
    </PhoneSheet>
  );
}

function ClipSheet({ c, shape, id, hear, playing, onClose }: { c: Changes; shape: Shape; id: string; hear: (a: number, b: number) => void; playing: boolean; onClose: () => void }) {
  const { track, clip } = clipAt(shape.p, id)!, quiet = isSilence(clip), long = clipLen(clip), fade = Math.floor(Math.min(5, long / 2) * 10) / 10;
  const set = (words: string, patch: Partial<Clip>, k: string) => c.edit(words, (x) => ({ p: setClip(x.p, id, patch) }), k + id);
  if (quiet) return (
    <PhoneSheet title="Silence" sub={`${tenths(clip.at)} to ${tenths(clipEnd(clip))}`} onClose={onClose} className="pe-sheet">
      <Step label="Length" value={Math.round(long * 10) / 10} words={secondsOf} by={0.5} min={0.5} max={60} onSet={(d) => c.edit(`The silence is ${secondsOf(d)} long.`, (x) => ({ p: silenceLong(x.p, id, d, newId) }), 'long' + id)} />
      <SheetRow icon="trash" danger label="Take the silence out" onClick={() => { onClose(); c.edit('The silence is out.', (x) => ({ p: takeSilence(x.p, id) })); }} />
    </PhoneSheet>
  );
  return (
    <PhoneSheet title={track.kind === 'sfx' ? shape.names[clip.src] ?? 'Sound effect' : track.name} sub={`${tenths(clip.at)} to ${tenths(clipEnd(clip))}`} onClose={onClose} className="pe-sheet">
      <Slide label="Volume" value={clip.gain} min={0} max={2} step={0.05} words={(v) => `${Math.round(v * 100)}%`} onSet={(gain) => set('The volume is changed.', { gain }, 'gain')} />
      {track.kind === 'voice' && <Few label="Effect" value={clip.fx} list={VOICE_FX.map((f) => ({ k: f.k, label: f.label }))} onSet={(fx) => set(fx ? 'The effect is on.' : 'The effect is off.', { fx }, 'fx')} />}
      <Step label="Fade in" value={clip.fadeIn} words={secondsOf} by={0.1} max={fade} onSet={(fadeIn) => set('The sound fades in.', { fadeIn }, 'in')} />
      <Step label="Fade out" value={clip.fadeOut} words={secondsOf} by={0.1} max={fade} onSet={(fadeOut) => set('The sound fades out.', { fadeOut }, 'out')} />
      <Step label="Starts at" value={clip.at} words={tenths} by={0.1} onSet={(at) => c.edit('The sound is in its new place.', (x) => ({ p: moveClip(x.p, id, at, null) }), 'at' + id)} />
      <SheetRow icon={playing ? 'pause' : 'play'} label={playing ? 'Stop' : 'Play this sound'} onClick={() => hear(clip.at, clipEnd(clip))} />
      <SheetRow icon="duplicate" label="Duplicate" onClick={() => { onClose(); c.edit('There are two of the sound now.', (x) => ({ p: twice(x.p, id, newId) })); }} />
      <SheetRow icon="trash" danger label="Delete and close the gap" onClick={() => { onClose(); c.edit('', (x) => { const { project, by } = closeGap(x.p, id); return { p: project, words: by ? 'The sound is out, and the gap is closed.' : 'The sound is out. Something on another track plays there, so the gap stays.' }; }); }} />
      <SheetRow icon="trash" danger label="Delete and leave a gap" onClick={() => { onClose(); c.edit('The sound is out.', (x) => ({ p: without(x.p, id) })); }} />
    </PhoneSheet>
  );
}

function TrackSheet({ c, t, last, onClose }: { c: Changes; t: Track; last: boolean; onClose: () => void }) {
  const set = (words: string, patch: Partial<Track>, k: string) => c.edit(words, (x) => ({ p: setTrack(x.p, t.id, patch) }), k + t.id), [text, setText] = useState(t.name);
  const named = () => { const n = text.trim().slice(0, 40); if (!n) setText(t.name); else if (n !== t.name) set(`The track is called ${n}.`, { name: n }, 'name'); };
  return (
    <PhoneSheet title={t.name} onClose={() => { named(); onClose(); }} className="pe-sheet">
      <label className="pe-field"><span>Name</span><input value={text} maxLength={40} enterKeyHint="done" onChange={(e) => setText(e.target.value)} onBlur={named} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} /></label>
      <Slide label="Volume" value={t.gain} min={0} max={2} step={0.05} words={(v) => `${Math.round(v * 100)}%`} onSet={(gain) => set('The volume is changed.', { gain }, 'gain')} />
      <SheetRow label="Learners hear this track" checked={!t.mute} onClick={() => set(t.mute ? `${t.name} is on.` : `${t.name} is off.`, { mute: !t.mute }, 'mute')} />
      {t.kind === 'voice' && !t.room && <>
        {canEven(t) && <SheetRow label="Even out this voice" checked={!!t.even} onClick={() => set(t.even ? 'The voice is as recorded.' : 'The voice is even now.', { even: !t.even }, 'even')} />}
        <Few label="Background noise" value={Math.round(t.noise) as NoiseLevel} list={[{ k: 0, label: 'Leave' }, { k: 1, label: 'Reduce' }, { k: 2, label: 'More' }]} onSet={(noise) => set(noise ? 'The background is quieter.' : 'The background is as recorded.', { noise }, 'noise')} />
        <Few label="Room echo" value={t.echo} list={[{ k: 0, label: 'Leave' }, { k: 1, label: 'Reduce' }, { k: 2, label: 'More' }]} onSet={(echo) => set(echo ? 'There is less echo.' : 'The echo is as recorded.', { echo }, 'echo')} />
        <SheetRow label="This is music" checked={!!t.music} onClick={() => set(t.music ? `${t.name} is a voice.` : `${t.name} is music.`, t.music ? { music: false, under: false } : { music: true, under: true, dip: t.dip ?? 12 }, 'music')} />
        {t.music && <SheetRow label="Quieter under speech" checked={!!t.under} onClick={() => set(t.under ? 'The music stays as loud.' : 'The music is quieter under speech.', { under: !t.under, dip: t.dip ?? 12 }, 'under')} />}
      </>}
      {!(last && t.kind === 'voice') && <SheetRow icon="trash" danger label="Delete the track" onClick={() => { onClose(); c.edit(`${t.name} is out of the recording.`, (x) => ({ p: { ...x.p, tracks: x.p.tracks.filter((y) => y.id !== t.id), lines: x.p.lines.filter((l) => l.track !== t.id) } })); }} />}
    </PhoneSheet>
  );
}

function MarkerSheet({ c, m, full, end, onClose }: { c: Changes; m: Marker; full: boolean; end: number; onClose: () => void }) {
  const [name, setName] = useState(m.name), [ask, setAsk] = useState(m.ask ?? '');
  const set = (patch: Partial<Marker>, words = m.pause ? 'The pause point is changed.' : 'The marker is changed.') => c.edit(words, (x) => ({ p: { ...x.p, markers: x.p.markers?.map((y) => (y.id === m.id ? { ...y, ...patch } : y)) } }), 'mark' + m.id);
  const kept = () => { const n = name.trim() || m.name, a = ask.trim(); if (n !== m.name || a !== (m.ask ?? '')) set({ name: n, ask: a || undefined }); };
  const leave = () => { kept(); onClose(); };
  return (
    <PhoneSheet title={m.pause ? 'Pause point' : 'Marker'} sub={tenths(m.t)} onClose={leave} className="pe-sheet">
      <SheetRow label="Learners’ players stop here" checked={!!m.pause} disabled={full && !m.pause} onClick={() => set({ pause: !m.pause })} />
      {m.pause ? <>
        <label className="pe-field"><span>Question for learners (optional)</span><textarea rows={2} maxLength={500} value={ask} onChange={(e) => setAsk(e.target.value)} onBlur={kept} /></label>
        <Few label="The player waits" value={m.wait ?? 0} list={WAITS.map((w) => ({ k: w.s, label: w.label }))} onSet={(s) => set({ wait: s || undefined })} />
        <SheetRow label="Learners write an answer" hint={m.answer ? 'One line, saved with each learner’s other answers and not marked.' : undefined} checked={!!m.answer} onClick={() => set({ answer: m.answer ? undefined : true })} />
      </> : <label className="pe-field"><span>Name</span><input value={name} maxLength={80} enterKeyHint="done" onChange={(e) => setName(e.target.value)} onBlur={kept} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} /></label>}
      <Step label="Time" value={m.t} words={tenths} by={0.1} max={end} onSet={(t) => set({ t })} />
      <SheetRow icon="trash" danger label={m.pause ? 'Delete the pause point' : 'Delete the marker'} onClick={() => { onClose(); c.edit(m.pause ? 'The pause point is out.' : 'The marker is out.', (x) => ({ p: { ...x.p, markers: x.p.markers?.filter((y) => y.id !== m.id) } })); }} />
    </PhoneSheet>
  );
}

function Gaps({ c, shape, onClose, back }: { c: Changes; shape: Shape; onClose: () => void; back: () => void }) {
  const [how, setHow] = useState<'line' | number>('line'), any = shape.p.lines.some((l) => l.text.trim() && !l.untimed);
  return (
    <PhoneSheet title="Gaps to repeat" sub={any ? 'A silence after each line, for learners to say the line.' : 'Add a script first, so we know where each line ends.'} onClose={onClose} back={back} className="pe-sheet">
      {any && <><Few label="Length of each gap" value={how} list={[{ k: 'line', label: 'As long as the line' }, ...[2, 3, 5, 8].map((n) => ({ k: n as 'line' | number, label: `${n} seconds` }))]} onSet={setHow} />
        <Acts><button type="button" className="btn primary" onClick={() => { onClose(); c.edit('', (x, r) => { const { project, added } = addRepeats(x.p, how, newId); return { p: added ? project : x.p, words: `${added} ${added === 1 ? 'gap' : 'gaps'} added.`, more: x.raw.silence || !added ? undefined : { id: 'silence', samples: new Float32Array(Math.round(r * 120)), name: 'Silence' } }; }); }}>Add the gaps</button></Acts></>}
    </PhoneSheet>
  );
}
function Pauses({ c, shape, onClose, back }: { c: Changes; shape: Shape; onClose: () => void; back: () => void }) {
  const [keep, setKeep] = useState(0.5), found = useMemo(() => longPauses(shape.heard.project, voiceIn(shape, c.rate), keep), [shape, c.rate, keep]);
  return (
    <PhoneSheet title="Shorter pauses" onClose={onClose} back={back} className="pe-sheet">
      <Slide label="Longest pause to keep" value={keep} min={0.3} max={1} step={0.1} words={secondsOf} onSet={setKeep} />
      <p className="pe-none" role="status">{found.length ? `${found.length} ${found.length === 1 ? 'pause is' : 'pauses are'} longer.` : 'No pause is longer.'}</p>
      <Acts><button type="button" className="btn primary" disabled={!found.length} onClick={() => { onClose(); c.edit('', (x) => { const { project, count, saved } = shortenPauses(x.p, longPauses(x.heard.project, voiceIn(x, c.rate), keep), keep, newId); return { p: project, words: `${count} ${count === 1 ? 'pause' : 'pauses'} shortened. The recording is ${secondsOf(saved)} shorter.` }; }); }}>Shorten the pauses</button></Acts>
    </PhoneSheet>
  );
}
function Slower({ c, name, uid, end, onOpen, onClose, back }: { c: Changes; name: string; uid: string; end: number; onOpen: (k: Kept) => void; onClose: () => void; back: () => void }) {
  const [speed, setSpeed] = useState(0.9);
  return (
    <PhoneSheet title="Make a slower version" sub="The voices keep their pitch. This recording stays as it is." onClose={onClose} back={back} className="pe-sheet">
      <Few label="Speed" value={speed} list={[{ k: 0.9, label: '90%' }, { k: 0.8, label: '80%' }]} onSet={setSpeed} />
      <p className="pe-none">The new one is {tenths(end / speed)} long.</p>
      <Acts><button type="button" className="btn primary" onClick={() => { onClose(); void c.asNew(uid, slowName(name, speed), speed).then((k) => { if (k) onOpen(k); }); }}>Make a slower version</button></Acts>
    </PhoneSheet>
  );
}
