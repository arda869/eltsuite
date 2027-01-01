import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { PhoneSheet, SheetRow, usePhotos } from '../../components/phone';
import { Loader } from '../../components/Loader';
import { UiIcon } from '../../components/UiIcon';
import { isProxyTab } from '../../lib/proxy';
import { useStockOn } from '../../lib/stock';
import { carry, mayCarry, pinch } from '../../lib/touch';
import { VideoArt } from '../../media/startCards';
import { Handle } from '../../media/PartPick';
import { PhoneMediaBar } from '../../media/phone/ListenView';
import { tenths } from '../../media/phone/edits';
import { Acts, Few, Jump, PlayMark, Slide, Step, TOOL } from '../../media/phone/parts';
import type { MediaFrom } from '../AddMedia';
import { ClipFilm } from '../ClipFilm';
import { VIDEO_SIZES } from '../finish';
import { SPEEDS } from '../Inspector';
import { clipFor, end, length, splitClip, type VideoAsset, type VideoClip, type VideoProject, type VideoTrack } from '../model';
import { cutStretch, detachAudio, keepStretch } from '../operations';
import { inOrder, patch, placeAt, putAt, reorder, reshape, rowOf, takeOut, where } from './row';
import '../../media/phone/phone-media.css';
import '../../media/phone/phone-edit.css';
import './phone-video.css';

// The video editor on a phone. The video is on top; under it its clips are a row that moves under a line in the middle.
// Tap a clip for what it can do, hold it to carry it to another place. Every change is kept by itself and has Undo.

export type VideoDesk = {
  canvas: RefObject<HTMLCanvasElement>; project: VideoProject; assets: VideoAsset[]; ready: boolean; begun: boolean;
  head: number; long: number; playing: boolean; locked: boolean; busy: string; message: string; saved: string;
  /** Seconds of a voice-over so far, or null. */ take: number | null; canUndo: boolean; back: string; taken: ReactNode;
  edit: (next: VideoProject, together?: string) => boolean; say: (words: string) => void; undo: () => void;
  seek: (t: number) => void; play: () => void; playPart: (a: number, b: number) => void; pause: () => void;
  upload: (files: File[]) => void; add: (from: MediaFrom) => void; voice: () => void; question: () => Promise<string | undefined>;
  finish: () => void; asNew: () => void; leave: () => void; others: boolean;
};
type Sheet = { k: 'add' | 'words' | 'more' | 'part' | 'tracks' } | { k: 'clip' | 'place' | 'track'; id: string };
const NEAREST = 0.5, FURTHEST = 160, MEDIA = 'video/*,image/*';
const seconds = (s: number) => `${Math.round(s * 10) / 10} ${s === 1 ? 'second' : 'seconds'}`, percent = (v: number) => `${Math.round(v * 100)}%`;
const plain = (n: string) => n.replace(/\.[a-z0-9]{2,4}$/i, '');
const glass = (d: string) => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d={'m20 20-4.8-4.8M8 10.5h5' + d} /></svg>;

export function PhoneVideo({ v, children }: { v: VideoDesk; children: ReactNode }) {
  const stock = useStockOn(!isProxyTab()), file = useRef<HTMLInputElement>(null), pick = (accept: string) => { file.current!.accept = accept; file.current!.click(); };
  const input = <input ref={file} type="file" multiple hidden onChange={(e) => { const list = Array.from(e.target.files ?? []); e.target.value = ''; if (list.length) v.upload(list); }} />;
  const photos = usePhotos(v.upload, { title: 'Add a photo' });
  if (!v.ready || !v.begun) return (
    <div className="pm"><PhoneMediaBar title={v.ready ? 'New video' : v.project.title} label={v.back} onBack={v.leave} />
      {v.taken}
      {v.busy ? <Loader label={v.busy.replace(/…$/, '')} /> : !v.ready ? (v.message ? <main className="pm-ready"><p role="alert">{v.message}</p></main> : <Loader label="Opening your video" />) : (
        <main className="phv-start">
          <i aria-hidden="true"><VideoArt /></i>
          <h2>Make a video</h2>
          <p>Choose videos and pictures. They play one after another, and you can add words, music and your voice.</p>
          {v.message && <p className="pm-err" role="alert">{v.message}</p>}
          <button type="button" className="btn primary" onClick={() => pick(MEDIA)}>Choose from this phone</button>
          <div>
            <SheetRow icon="camera" label="Take a photo" onClick={photos.take} />
            <SheetRow icon="folder" label="Choose from My Files" onClick={() => v.add('files')} />
            {stock && <SheetRow icon="search" label="Stock videos and pictures" onClick={() => v.add('stock')} />}
            <SheetRow icon="mic" label="Record your voice first" onClick={v.voice} />
          </div>
        </main>
      )}
      {input}{photos.fields}{children}
    </div>
  );
  return <Desk v={v} stock={stock} pick={pick} snap={photos.take}>{input}{photos.fields}{children}</Desk>;
}

function Desk({ v, stock, pick, snap, children }: { v: VideoDesk; stock: boolean; pick: (accept: string) => void; /** The camera. */ snap: () => void; children: ReactNode }) {
  const { project: p, head, playing } = v, total = Math.max(v.long, 0.1), row = rowOf(p);
  const box = useRef<HTMLDivElement>(null), screen = useRef<HTMLDivElement>(null), [view, setView] = useState(360), [pps, setPps] = useState(() => Math.max(4, Math.min(40, 320 / total)));
  const [sheet, setSheet] = useState<Sheet | null>(null), [gap, setGap] = useState<number | null>(null), [low, setLow] = useState(0);
  const scale = useRef(pps), mine = useRef(-1), carried = useRef(0), now = useRef(v), close = () => setSheet(null);
  scale.current = pps; now.current = v;
  useLayoutEffect(() => { const b = box.current!, look = () => { setView(b.clientWidth); setLow(screen.current!.getBoundingClientRect().bottom); }; look(); const eye = new ResizeObserver(look); eye.observe(b); eye.observe(screen.current!); return () => eye.disconnect(); }, []);
  // The row follows the video. When a finger moves the row, the video follows that.
  useLayoutEffect(() => { if (mine.current !== head || playing) box.current!.scrollLeft = head * pps; mine.current = -1; }, [head, playing]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => { box.current!.scrollLeft = now.current.head * pps; }, [pps, view, total]);
  // A video that opens, or gets its first clip, is shown whole.
  const fresh = useRef(true);
  useEffect(() => { if (fresh.current && v.long) { fresh.current = false; setPps(Math.max(4, Math.min(40, 320 / v.long))); } }, [v.long]);
  useEffect(() => () => window.clearInterval(carried.current), []);
  const closer = (by: number) => setPps((x) => Math.max(NEAREST, Math.min(FURTHEST, x * by)));
  useEffect(() => pinch(box.current!, { start: () => now.current.pause(), move: (s) => closer(s.scale) }), []);

  const change = (words: string, next: VideoProject, together = '') => { if (now.current.edit(next, together)) v.say(words); };
  // Once what was changed is on the screen, the video shows this moment of it.
  const show = (t: number) => void window.setTimeout(() => now.current.seek(t), 40);
  const at = Math.min(head, v.long), under = row?.clips.find((c) => at > c.at + 0.1 && at < end(c) - 0.1);
  const nameOf = (c: VideoClip) => c.text ?? plain(v.assets.find((a) => a.id === c.asset)?.name ?? 'Clip');
  const split = (c: VideoClip) => change(`Split at ${tenths(at)}.`, { ...p, tracks: p.tracks.map((t) => ({ ...t, clips: t.clips.flatMap((x) => (x.id === c.id ? splitClip(x, at) : [x])) })) });
  const over = { ['--phv-low' as string]: `${low}px` };
  // Words end with the video. At its very end they start a little earlier, so there is time to read them.
  const wordsAt = v.long && v.long - at < 1 ? Math.max(0, v.long - 4) : at, wordsLong = v.long ? Math.max(0.5, Math.min(4, v.long - wordsAt)) : 4;
  const half = view / 2, lanes = p.tracks.filter((t) => t.clips.length > 0 || t.id === row?.id), steps = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600].find((s) => s * pps >= 64) ?? 900;

  const lift = (c: VideoClip, t: VideoTrack) => {
    let x0 = 0, x1 = 0, left = 0;
    const moment = () => { const b = box.current!; return (x1 - b.getBoundingClientRect().left + b.scrollLeft - half) / scale.current; };
    const inRow = t.id === row?.id, others = inOrder(t).filter((x) => x.id !== c.id);
    const mark = () => { if (inRow) { const n = placeAt(t, c.id, moment()); setGap(others[n]?.at ?? (others.length ? end(others[others.length - 1]) : 0)); } };
    // Near an edge, the row comes along.
    const along = () => { const b = box.current; if (!b) return window.clearInterval(carried.current); const r = b.getBoundingClientRect(), by = x1 > r.right - 56 ? 8 : x1 < r.left + 56 ? -8 : 0; if (by) { b.scrollLeft += by; mark(); } };
    return (e: React.PointerEvent<HTMLElement>) => {
      if (v.locked) return;
      v.pause(); x0 = x1 = e.clientX; left = box.current!.scrollLeft;
      carry(e, {
        hold: 380, onto: '.pe-lane', within: box.current, menu: { after: 700, open: () => setSheet({ k: 'clip', id: c.id }) },
        start: () => { carried.current = window.setInterval(along, 16); }, move: (_, x) => { x1 = x; mark(); },
        drop: (place) => {
          window.clearInterval(carried.current); carried.current = 0; setGap(null);
          if (!place) return;
          const q = now.current.project;
          if (inRow) { const next = reorder(q, c.id, placeAt(t, c.id, moment())); return next === q ? undefined : change('The clip is in its new place.', next); }
          const to = q.tracks.find((x) => x.id === place.dataset.track && x.kind === t.kind) ?? t, start = Math.max(0, Math.round((c.at + (x1 - x0 + box.current!.scrollLeft - left) / scale.current) * 10) / 10);
          change(`“${nameOf(c)}” starts at ${tenths(start)}.`, { ...q, tracks: q.tracks.map((x) => ({ ...x, clips: [...x.clips.filter((y) => y.id !== c.id), ...(x.id === to.id ? [{ ...c, at: start }] : [])] })) });
        },
      });
    };
  };
  // Why Split is off, said when it is tapped.
  const noSplit = () => {
    const near = row?.clips.find((c) => Math.abs(at - c.at) <= 0.11 || Math.abs(at - end(c)) <= 0.11);
    v.say(near ? `The line is at the ${Math.abs(at - near.at) <= 0.11 ? 'start' : 'end'} of “${nameOf(near)}”. Move the line into the clip to split it.` : 'There’s no clip at the line. Move a clip under the line to split it.');
  };
  const tools: [string, ReactNode, () => void, boolean?][] = [
    ['Add', TOOL.add, () => setSheet({ k: 'add' })], ['Split', TOOL.split, () => under && split(under), !under], ['Words', TOOL.words, () => setSheet({ k: 'words' })],
    ['Voice', TOOL.voice, v.voice], ['More', TOOL.more, () => setSheet({ k: 'more' })],
  ];
  const found = sheet && 'id' in sheet && sheet.k !== 'track' ? where(p, sheet.id) : undefined;
  return (
    <div className="pm pe phv">
      <PhoneMediaBar title={p.title} label={v.back} onBack={v.leave} end={<>
        <button type="button" className="pm-more" aria-label="Undo" disabled={!v.canUndo || v.locked} onClick={() => { v.undo(); v.say(''); }}>{TOOL.undo}</button>
        <button type="button" className="btn primary phv-finish" disabled={!v.long || v.locked} onClick={v.finish}>Finish</button></>} />
      {v.taken}
      <main className="pe-main">
        <div className="phv-screen" ref={screen}><canvas ref={v.canvas} role="img" aria-label="The video" style={{ aspectRatio: `${p.width}/${p.height}` }} onClick={() => { if (v.long && !v.locked) v.play(); }} />
          {!v.long && !v.busy && <button type="button" className="btn" onClick={() => setSheet({ k: 'add' })}>Add a video or a picture</button>}</div>
        <p className="pe-say" role="status">{v.take !== null ? 'The video plays without its sound while you talk.' : v.busy || v.message || v.saved || 'Tap a clip to change it. Hold a clip to carry it.'}</p>
        <div className="pe-play">
          <button type="button" aria-label="Show more of the video" disabled={pps <= NEAREST} onClick={() => closer(1 / 1.6)}>{glass('')}</button>
          <button type="button" aria-label="Back 5 seconds" disabled={v.locked} onClick={() => v.seek(head - 5)}><Jump by={-5} /></button>
          <button type="button" className="pe-go" aria-label={playing ? 'Pause' : 'Play'} disabled={!v.long || v.locked} onClick={v.play}><PlayMark on={playing} /></button>
          <button type="button" aria-label="Forward 5 seconds" disabled={v.locked} onClick={() => v.seek(head + 5)}><Jump by={5} /></button>
          <button type="button" aria-label="Show the video closer" disabled={pps >= FURTHEST} onClick={() => closer(1.6)}>{glass('M10.5 8v5')}</button>
        </div>
        <p className="phv-time"><strong>{tenths(at)}</strong> of {tenths(v.long)}</p>
        <div className="pe-desk">
          <div className="pe-scroll" ref={box} onPointerDown={() => { if (playing && !v.locked) v.pause(); }}
            onScroll={(e) => { if (playing || v.locked) return; const t = Math.max(0, Math.min(v.long, e.currentTarget.scrollLeft / pps)); if (Math.abs(t - now.current.head) * pps < 1) return; v.seek(t); mine.current = t; }}>
            <div className="pe-in" style={{ width: total * pps + view }}>
              <div className="pe-ruler" aria-hidden="true">{Array.from({ length: Math.floor(total / steps) + 1 }, (_, i) => <i key={i} style={{ left: half + i * steps * pps }}>{steps < 1 ? tenths(i * steps) : `${Math.floor((i * steps) / 60)}:${String((i * steps) % 60).padStart(2, '0')}`}</i>)}</div>
              {lanes.map((t) => (
                <section key={t.id} className={'pe-track is-' + t.kind + (t.hidden || (t.mute && t.kind === 'audio') ? ' is-off' : '')} aria-label={t.name}>
                  <button type="button" className="pe-name" onClick={() => { v.pause(); setSheet({ k: 'track', id: t.id }); }} aria-label={`Settings for ${t.name}`}>{t.name}{(t.hidden || (t.mute && t.kind === 'audio')) && <i>Off</i>}<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg></button>
                  <div className="pe-lane" data-track={t.id}>
                    {inOrder(t).map((c) => { const w = Math.max(12, length(c) * pps); return (
                      <button key={c.id} type="button" className="pe-clip" ref={mayCarry} style={{ left: half + c.at * pps, width: w - 2 }} onPointerDown={lift(c, t)} disabled={v.locked} onClick={() => { v.pause(); if (head < c.at || head > end(c)) v.seek(c.at + 0.01); setSheet({ k: 'clip', id: c.id }); }} aria-haspopup="dialog"
                        aria-label={`${nameOf(c) || 'Words'}, ${tenths(c.at)} to ${tenths(end(c))}`}>
                        {t.kind === 'caption' ? <span>{c.text}</span> : <ClipFilm asset={v.assets.find((a) => a.id === c.asset)} from={c.in} speed={c.speed || 1} pps={pps} width={w} />}
                      </button>); })}
                    {gap !== null && t.id === row?.id && <i className="phv-gap" style={{ left: half + gap * pps }} />}
                  </div>
                </section>
              ))}
            </div>
          </div>
          <i className="pe-line" tabIndex={0} role="slider" aria-label="Place in the video" aria-valuemin={0} aria-valuemax={Math.round(total)} aria-valuenow={Math.round(at)} aria-valuetext={tenths(at)}
            onKeyDown={(e) => { const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (by) { e.preventDefault(); v.seek(head + by); } }} />
        </div>
      </main>
      {v.take !== null ? <div className="phv-take"><span role="timer">Recording your voice <b>{tenths(v.take)}</b></span><button type="button" className="btn" onClick={v.voice}><i aria-hidden="true" />Stop</button></div> : (
        <nav className="pe-tools" aria-label="Change the video">{tools.map(([label, icon, act, off]) => <button key={label} type="button" disabled={v.locked} aria-disabled={off || undefined} onClick={() => { v.pause(); if (off) noSplit(); else act(); }}>{icon}<span>{label}</span></button>)}</nav>
      )}
      {children}

      {sheet?.k === 'add' && <PhoneSheet title="Add to the video" onClose={close}>
        <SheetRow icon="video" label="Videos and pictures" hint="From this phone, after the last clip" onClick={() => { close(); pick(MEDIA); }} />
        <SheetRow icon="camera" label="Take a photo" hint="After the last clip" onClick={() => { close(); snap(); }} />
        <SheetRow icon="music" label="Music or another sound" hint={`From this phone, at ${tenths(at)}`} onClick={() => { close(); pick('audio/*'); }} />
        <SheetRow icon="folder" label="From My Files" onClick={() => { close(); v.add('files'); }} />
        {v.others && <SheetRow icon="duplicate" label="From your other videos" onClick={() => { close(); v.add('videos'); }} />}
        {stock && <SheetRow icon="search" label="Stock videos and pictures" onClick={() => { close(); v.add('stock'); }} />}
        <SheetRow icon="pause" label="Pause for a question" hint="The picture stops for 3 seconds, with your question on it" disabled={!v.long || p.tracks.length > 28} onClick={() => { close(); void v.question().then((id) => { if (id) setSheet({ k: 'clip', id }); }); }} />
      </PhoneSheet>}
      {sheet?.k === 'words' && <NewWords at={wordsAt} long={wordsLong} onClose={close} onAdd={(text, y) => { close(); const c = { ...clipFor({ id: '', duration: wordsLong } as VideoAsset, wordsAt), text, y }; change('The words are on the video.', putAt(p, 'caption', c)); show(wordsAt + 0.01); }} />}
      {sheet?.k === 'more' && <Whole v={v} change={change} onClose={close} open={(k) => setSheet({ k })} asNew={() => { close(); v.asNew(); }} />}
      {sheet?.k === 'part' && <Part v={v} at={at} total={v.long} onClose={close} back={() => setSheet({ k: 'more' })} onKeep={(a, b) => { close(); change(`Only ${tenths(a)} to ${tenths(b)} is kept.`, keepStretch(p, a, b)); show(0); }} onCut={(a, b) => { close(); change(`${tenths(a)} to ${tenths(b)} is cut out.`, cutStretch(p, a, b)); show(a); }} />}
      {sheet?.k === 'tracks' && <PhoneSheet title="Tracks" sub="Words and pictures on a higher track are in front." onClose={close} back={() => setSheet({ k: 'more' })}>{lanes.map((t) => <SheetRow key={t.id} label={t.name} hint={t.hidden || t.mute ? 'Off' : undefined} onClick={() => setSheet({ k: 'track', id: t.id })} />)}</PhoneSheet>}
      {sheet && 'id' in sheet && sheet.k === 'track' && p.tracks.some((t) => t.id === sheet.id) && <TrackSheet p={p} t={p.tracks.find((t) => t.id === sheet.id)!} change={change} onClose={close} />}
      {found && sheet?.k === 'clip' && <ClipSheet key={found.clip.id} v={v} row={row} t={found.track} c={found.clip} name={nameOf(found.clip)} at={at} style={over} change={change} show={show}
        onPlace={() => setSheet({ k: 'place', id: found.clip.id })} onSplit={() => { close(); split(found.clip); }} onOpen={(id) => setSheet({ k: 'clip', id })} onClose={() => { v.pause(); close(); if (found.clip.text !== undefined && !found.clip.text.trim()) change('', { ...p, tracks: p.tracks.map((t) => ({ ...t, clips: t.clips.filter((x) => x.id !== found.clip.id) })) }); }} />}
      {found && sheet?.k === 'place' && <PlaceSheet p={p} c={found.clip} style={over} change={change} onClose={close} back={() => setSheet({ k: 'clip', id: found.clip.id })} />}
    </div>
  );
}

type Change = (words: string, next: VideoProject, together?: string) => void;
const PLACES = [{ k: 0.15, label: 'Top' }, { k: 0.5, label: 'Middle' }, { k: 0.85, label: 'Bottom' }];
function NewWords({ at, long, onAdd, onClose }: { at: number; long: number; onAdd: (text: string, y: number) => void; onClose: () => void }) {
  const [text, setText] = useState(''), [y, setY] = useState(0.85);
  return (
    <PhoneSheet title="Words on the video" sub={`From ${tenths(at)}, for ${seconds(long)}. You can change the time after.`} onClose={onClose} className="pe-sheet">
      <label className="pe-field"><span>Words</span><textarea rows={3} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} /></label>
      <Few label="Place" value={y} list={PLACES} onSet={setY} />
      <Acts><button type="button" className="btn primary" disabled={!text.trim()} onClick={() => onAdd(text.trim(), y)}>Add the words</button></Acts>
    </PhoneSheet>
  );
}

function ClipSheet({ v, row, t, c, name, at, style, change, show, onPlace, onSplit, onOpen, onClose }: { v: VideoDesk; row?: VideoTrack; t: VideoTrack; c: VideoClip; name: string; at: number; style: React.CSSProperties; change: Change; show: (t: number) => void; onPlace: () => void; onSplit: () => void; onOpen: (id: string) => void; onClose: () => void }) {
  const p = v.project, asset = v.assets.find((a) => a.id === c.asset), words = c.text !== undefined, still = asset?.kind === 'image', inRow = t.id === row?.id, moves = !words && !still, speed = c.speed || 1;
  const set = (say: string, x: Partial<VideoClip>, k: string) => change(say, inRow ? reshape(p, c.id, x) : patch(p, c.id, x), k + c.id), fade = Math.floor(Math.min(5, length(c) / 2) * 10) / 10;
  const n = inRow ? inOrder(t).findIndex((x) => x.id === c.id) : 0, source = Math.max(asset?.duration || c.out, c.out), same = p.tracks.filter((x) => x.kind === t.kind);
  const from = (a: number) => { const v = Math.max(0, Math.min(c.out - 0.3, Math.round(a * 10) / 10)); if (v === c.in) return; set('The start is changed.', inRow ? { in: v } : { in: v, at: Math.max(0, c.at + (v - c.in) / speed) }, 'in'); show(inRow ? c.at + 0.01 : Math.max(0, c.at + (v - c.in) / speed) + 0.01); };
  const until = (b: number) => { const v = Math.max(c.in + 0.3, Math.min(moves ? source : 3600, Math.round(b * 10) / 10)); if (v === c.out) return; set('The end is changed.', { out: v }, 'out'); show(c.at + (v - c.in) / speed - 0.05); };
  const strip = useRef<HTMLDivElement>(null), [wide, setWide] = useState(0);
  useLayoutEffect(() => setWide(strip.current?.clientWidth ?? 0), []);
  return (
    <PhoneSheet title={words ? 'Words' : name} sub={`${tenths(c.at)} to ${tenths(end(c))}`} onClose={onClose} className="pe-sheet phv-sheet" overClass="phv-over" style={style} clear>
      {words && <label className="pe-field"><span className="sr-only">Words</span><textarea aria-label="Words" rows={2} maxLength={2000} value={c.text} onChange={(e) => change('The words are changed.', patch(p, c.id, { text: e.target.value }), 'text' + c.id)} /></label>}
      {moves && <>
        <div className={'pe-trim phv-trim is-' + t.kind} ref={strip}>{wide > 0 && <ClipFilm asset={asset} from={0} speed={1} pps={wide / source} width={wide} />}
          <i style={{ width: `${(c.in / source) * 100}%` }} /><i style={{ left: `${(c.out / source) * 100}%`, right: 0 }} />
          <Handle side="a" t={c.in} long={source} from={0} onMove={from} /><Handle side="b" t={c.out} long={source} from={0} onMove={until} /></div>
        <Step label="Start" value={c.in} words={tenths} by={0.1} max={c.out - 0.3} onSet={from} />
        <Step label="End" value={c.out} words={tenths} by={0.1} min={c.in + 0.3} max={source} onSet={until} />
      </>}
      {!inRow && <Step label="Starts at" value={c.at} words={tenths} by={0.1} onSet={(x) => { set(`“${name}” starts at ${tenths(x)}.`, { at: x }, 'at'); show(x + 0.01); }} />}
      {!moves && <Step label="Lasts" value={Math.round(length(c) * 10) / 10} words={seconds} by={0.5} min={0.5} max={600} onSet={(x) => { set('The time is changed.', { out: c.in + x * speed }, 'out'); }} />}
      {moves && <Slide label="Volume" value={c.gain} min={0} max={2} step={0.05} words={percent} onSet={(gain) => set('The volume is changed.', { gain }, 'gain')} />}
      {moves && <Few label="Speed" value={speed} list={SPEEDS.map((k) => ({ k, label: k === 1 ? 'Normal' : `${k}×` }))} onSet={(x) => { set('The speed is changed.', { speed: x }, 'speed'); show(c.at + 0.01); }} />}
      <Step label="Fade in" value={c.fadeIn} words={(x) => (x ? seconds(x) : 'None')} by={0.1} max={fade} onSet={(fadeIn) => set('The start fades in.', { fadeIn }, 'fi')} />
      <Step label="Fade out" value={c.fadeOut} words={(x) => (x ? seconds(x) : 'None')} by={0.1} max={fade} onSet={(fadeOut) => set('The end fades out.', { fadeOut }, 'fo')} />
      {t.kind !== 'audio' && <SheetRow icon="landscape" label="Size and place" end={<UiIcon name="next" size={16} />} onClick={onPlace} />}
      {same.length > 1 && !inRow && <Few label="Track" value={t.id} list={same.map((x) => ({ k: x.id, label: x.name }))} onSet={(id) => change('The clip is on another track.', { ...p, tracks: p.tracks.map((x) => ({ ...x, clips: x.id === id ? [...x.clips, c] : x.clips.filter((y) => y.id !== c.id) })) })} />}
      <SheetRow icon={v.playing ? 'pause' : 'play'} label={v.playing ? 'Stop' : 'Play this part'} onClick={() => (v.playing ? v.pause() : v.playPart(c.at, end(c)))} />
      {at > c.at + 0.1 && at < end(c) - 0.1 && <SheetRow icon={TOOL.split} label={`Split at ${tenths(at)}`} onClick={onSplit} />}
      {inRow && t.clips.length > 1 && <><SheetRow icon="prev" label="Move earlier" disabled={n === 0} onClick={() => change('The clip is in its new place.', reorder(p, c.id, n - 1))} /><SheetRow icon="next" label="Move later" disabled={n === t.clips.length - 1} onClick={() => change('The clip is in its new place.', reorder(p, c.id, n + 1))} /></>}
      <SheetRow icon="duplicate" label="Duplicate" onClick={() => { const x = { ...c, id: crypto.randomUUID(), at: end(c) }; change('There are two of the clip now.', inRow ? { ...p, tracks: p.tracks.map((y) => (y.id === t.id ? { ...y, clips: y.clips.flatMap((z) => (z.id === c.id ? [z, x] : [z.at >= end(c) - 0.01 ? { ...z, at: z.at + length(c) } : z])) } : y)) } : putAt(p, words ? 'caption' : 'audio', x)); onOpen(x.id); }} />
      {t.kind === 'video' && asset?.kind === 'video' && <SheetRow icon="videoDetach" label="Detach the sound" hint="The sound gets a track of its own" onClick={() => { onClose(); change('The sound has a track of its own.', detachAudio(p, c.id)); }} />}
      {asset?.credit && <p className="pe-none">{asset.credit}</p>}
      <SheetRow icon="trash" danger label="Delete" onClick={() => { onClose(); change(words ? 'The words are out.' : `“${name}” is out of the video.`, inRow ? takeOut(p, c.id) : { ...p, tracks: p.tracks.map((x) => ({ ...x, clips: x.clips.filter((y) => y.id !== c.id) })) }); }} />
    </PhoneSheet>
  );
}

function PlaceSheet({ p, c, style, change, onClose, back }: { p: VideoProject; c: VideoClip; style: React.CSSProperties; change: Change; onClose: () => void; back: () => void }) {
  const set = (x: Partial<VideoClip>, k: string) => change('The picture is changed.', patch(p, c.id, x), k + c.id), words = c.text !== undefined;
  return (
    <PhoneSheet title="Size and place" onClose={onClose} back={back} className="pe-sheet phv-sheet" overClass="phv-over" style={style} clear>
      {!words && <Few label="In the frame" value={c.fit} list={[{ k: 'contain', label: 'Show the whole picture' }, { k: 'cover', label: 'Fill' }]} onSet={(fit) => set({ fit }, 'fit')} />}
      <Slide live label="Size" value={c.scale} min={0.1} max={3} step={0.05} words={percent} onSet={(scale) => set({ scale }, 'scale')} />
      <Slide live label="Across" value={c.x} min={0} max={1} step={0.01} words={percent} onSet={(x) => set({ x }, 'x')} />
      <Slide live label="Down" value={c.y} min={0} max={1} step={0.01} words={percent} onSet={(y) => set({ y }, 'y')} />
      <Slide live label="Opacity" value={c.opacity} min={0} max={1} step={0.05} words={percent} onSet={(opacity) => set({ opacity }, 'opacity')} />
      <SheetRow icon="undo" label="Put the size and place back" onClick={() => set({ scale: 1, x: 0.5, y: words ? 0.85 : 0.5, opacity: 1 }, '')} />
    </PhoneSheet>
  );
}

function TrackSheet({ p, t, change, onClose }: { p: VideoProject; t: VideoTrack; change: Change; onClose: () => void }) {
  const [text, setText] = useState(t.name), n = p.tracks.findIndex((x) => x.id === t.id);
  const set = (words: string, x: Partial<VideoTrack>, k = '') => change(words, { ...p, tracks: p.tracks.map((y) => (y.id === t.id ? { ...y, ...x } : y)) }, k && k + t.id);
  const named = () => { const name = text.trim().slice(0, 80); if (!name) setText(t.name); else if (name !== t.name) set(`The track is called ${name}.`, { name }); };
  const move = (by: number) => { const tracks = [...p.tracks]; [tracks[n], tracks[n + by]] = [tracks[n + by], tracks[n]]; change('The track is in its new place.', { ...p, tracks }); };
  return (
    <PhoneSheet title={t.name} onClose={() => { named(); onClose(); }} className="pe-sheet">
      <label className="pe-field"><span>Name</span><input value={text} maxLength={80} enterKeyHint="done" onChange={(e) => setText(e.target.value)} onBlur={named} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} /></label>
      {t.kind !== 'caption' && <Slide label="Volume" value={t.gain ?? 1} min={0} max={2} step={0.05} words={percent} onSet={(gain) => set('The volume is changed.', { gain }, 'gain')} />}
      {t.kind !== 'audio' && <SheetRow label={t.kind === 'caption' ? 'Show the words' : 'Show the pictures'} checked={!t.hidden} onClick={() => set(t.hidden ? `${t.name} is on.` : `${t.name} is off.`, { hidden: !t.hidden })} />}
      {t.kind !== 'caption' && <><SheetRow label="Play the sound" checked={!t.mute} onClick={() => set(t.mute ? 'The sound is on.' : 'The sound is off.', { mute: !t.mute })} />
        <SheetRow label="Only this track’s sound" checked={!!t.solo} onClick={() => set(t.solo ? 'Every track has its sound.' : `Only ${t.name} has its sound.`, { solo: !t.solo })} /></>}
      {p.tracks.length > 1 && <><SheetRow icon="moveUp" label="Move up" hint={t.kind === 'audio' ? undefined : 'In front of the track above'} disabled={n === 0} onClick={() => move(-1)} /><SheetRow icon="moveDown" label="Move down" disabled={n === p.tracks.length - 1} onClick={() => move(1)} /></>}
    </PhoneSheet>
  );
}

function Whole({ v, change, open, asNew, onClose }: { v: VideoDesk; change: Change; open: (k: 'part' | 'tracks') => void; asNew: () => void; onClose: () => void }) {
  const p = v.project, [text, setText] = useState(p.title), named = () => { const title = text.trim().slice(0, 160); if (!title) setText(p.title); else if (title !== p.title) change(`The video is called “${title}”.`, { ...p, title }); };
  return (
    <PhoneSheet title="The whole video" onClose={() => { named(); onClose(); }} className="pe-sheet">
      <label className="pe-field"><span>Name</span><input value={text} maxLength={160} enterKeyHint="done" onChange={(e) => setText(e.target.value)} onBlur={named} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} /></label>
      <Few label="Shape" value={`${p.width}x${p.height}`} list={VIDEO_SIZES.map(([w, h, label]) => ({ k: `${w}x${h}`, label }))} onSet={(k) => { const [width, height] = k.split('x').map(Number); change('The shape is changed.', { ...p, width, height }); }} />
      <label className="phv-colour"><b>Background</b><input type="color" value={p.background} onChange={(e) => change('The background is changed.', { ...p, background: e.target.value }, 'background')} /></label>
      <SheetRow icon={TOOL.trim} label="Keep or cut out a part" hint="From every track, with no gap left" disabled={!v.long} onClick={() => open('part')} />
      <SheetRow icon={TOOL.tracks} label="Tracks" onClick={() => open('tracks')} />
      <SheetRow icon="duplicate" label="Save as a new video" hint="This one stays as it is" onClick={asNew} />
    </PhoneSheet>
  );
}

function Part({ v, at, total, onKeep, onCut, onClose, back }: { v: VideoDesk; at: number; total: number; onKeep: (a: number, b: number) => void; onCut: (a: number, b: number) => void; onClose: () => void; back: () => void }) {
  const [a, setA] = useState(0), [b, setB] = useState(total), whole = a < 0.02 && b > total - 0.02;
  const from = (x: number) => { v.pause(); setA(Math.max(0, Math.min(b - 0.5, x))); }, until = (x: number) => { v.pause(); setB(Math.min(total, Math.max(a + 0.5, x))); };
  return (
    <PhoneSheet title="Keep or cut out a part" sub="Choose a part. Then keep only that part, or cut that part out." onClose={() => { v.pause(); onClose(); }} back={back} className="pe-sheet">
      <div className="pe-trim phv-trim is-whole"><i style={{ width: `${(a / total) * 100}%` }} /><i style={{ left: `${(b / total) * 100}%`, right: 0 }} /><Handle side="a" t={a} long={total} from={0} onMove={from} /><Handle side="b" t={b} long={total} from={0} onMove={until} /></div>
      <Step label="Start" value={a} words={tenths} by={0.1} max={b - 0.5} onSet={from} /><Step label="End" value={b} words={tenths} by={0.1} min={a + 0.5} max={total} onSet={until} />
      <div className="pe-pair"><button type="button" className="btn" disabled={at > b - 0.5} onClick={() => from(at)}>Start at {tenths(at)}</button><button type="button" className="btn" disabled={at < a + 0.5} onClick={() => until(at)}>End at {tenths(at)}</button></div>
      <Acts><button type="button" className="btn pe-hear" aria-label={v.playing ? 'Stop' : 'Play the part'} onClick={() => (v.playing ? v.pause() : v.playPart(a, b))}><PlayMark on={v.playing} size={22} /></button>
        <button type="button" className="btn" disabled={whole} onClick={() => onCut(a, b)}>Cut out</button><button type="button" className="btn primary" disabled={whole} onClick={() => onKeep(a, b)}>Keep this part</button></Acts>
    </PhoneSheet>
  );
}
