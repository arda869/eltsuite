import { playShort } from '../lib/oneSound';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { UiIcon } from '../components/UiIcon';
import { learnerMayPlay } from '../lib/liveAudio';
import { audioUrl } from '../lib/media';
import { bars } from '../../functions/pronunciation/measure.js';
import { plainWord, wordsOf } from '../../functions/pronunciation/areas.js';
import { fileUrl, type SentFile } from '../lib/uploads';
import { samplesOf } from './record';
import type { SayTime } from './model';

// One sound at a time: a play button, and a sentence as a picture of its sound. Each word is as wide as it was long and as
// tall as it was strong. Without the times of the words, the picture is the sound alone.

/** Where a sound is: made just now, sent by a learner, or kept with the class. */
export type From = { url: string } | { classId: string; file: SentFile } | { space: string; media: string };
const keyOf = (f: From) => ('url' in f ? f.url : 'file' in f ? f.classId + f.file.id : f.space + '/' + f.media);
export const urlOf = async (f: From): Promise<string> => { const u = 'url' in f ? f.url : 'file' in f ? await fileUrl(f.classId, f.file) : await audioUrl(f.space, f.media); if (!u) throw new Error('We couldn’t find this sound. It may have been deleted.'); return u; };

let playing: HTMLAudioElement | null = null;
export function usePlay(from: From, /** An example, which waits while the teacher plays the sounds for the class. */ example = false) {
  const [state, setState] = useState<'' | 'loading' | 'on' | 'wait' | 'failed'>(''), mine = useRef<HTMLAudioElement | null>(null), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; mine.current?.pause(); }; }, []);
  const set = (s: typeof state) => { if (alive.current) setState(s); };
  const toggle = async (range?: { s: number; e: number }) => {
    if (state === 'on') { mine.current?.pause(); return set(''); }
    if (example && !learnerMayPlay()) return set('wait');
    set('loading');
    try {
      playing?.pause();
      const a = new Audio(await urlOf(from));
      if (!alive.current) return;
      mine.current = playing = a;
      a.onended = a.onpause = () => { if (mine.current === a) set(''); };
      if (range) { a.currentTime = Math.max(0, range.s - 0.08); a.ontimeupdate = () => { if (a.currentTime >= range.e + 0.12) a.pause(); }; }
      await playShort(a);
      set('on');
    } catch (e) { if ((e as Error).name !== 'AbortError') set('failed'); }
  };
  return { state, toggle };
}
const SAID = { wait: 'Your teacher is playing the sounds now.', failed: 'We couldn’t play the sound. Check your connection and try again.' };
export function PlayButton({ from, name, example, onPlayed }: { from: From; name: string; example?: boolean; onPlayed?: () => void }) {
  const { state, toggle } = usePlay(from, example);
  return <><button type="button" className="sy-play" aria-label={state === 'on' ? `Stop: ${name}` : `Play: ${name}`} aria-busy={state === 'loading'} onClick={() => { void toggle(); onPlayed?.(); }}><UiIcon name={state === 'on' ? 'videoStop' : 'videoPlay'} size={18} /></button>
    {(state === 'wait' || state === 'failed') && <span className="sy-said" role="status">{SAID[state]}</span>}</>;
}

const BARS = 64;
export function useBars(from: From | null, samples?: Float32Array, count = BARS) {
  const [got, setGot] = useState<{ key: string; samples: Float32Array } | null>(null), key = from ? keyOf(from) : '';
  useEffect(() => {
    if (!from || samples) return;
    let on = true;
    urlOf(from).then(samplesOf).then((s) => { if (on) setGot({ key, samples: s }); }, () => {});
    return () => { on = false; };
  }, [key, !!samples]); // eslint-disable-line react-hooks/exhaustive-deps
  const all = samples ?? (got?.key === key ? got.samples : null);
  return { samples: all, bars: all ? bars(all, count) : null };
}

/** `chosen`: the words they practise, in the app's colour. `mark`: the words to work on. */
export function Sound({ from, samples, who, when, times, chosen = [], mark = [], example, children }: { from: From; samples?: Float32Array; who: string; when?: string; times?: SayTime[]; chosen?: string[]; mark?: string[]; example?: boolean; children?: ReactNode }) {
  const { samples: all } = useBars(from, samples), secs = all ? all.length / 16000 : 0;
  const inside = times?.filter((t) => t.e > t.s && t.e <= secs + 0.5) ?? [];
  // One picture for the whole sentence, cut at the words, so a strong word stands above the others.
  const fine = all && inside.length ? bars(all, Math.max(1, Math.ceil(secs * 22))) : [];
  const parts = inside.length && fine.length ? inside.map((t) => { const from = Math.floor(t.s * 22); return { ...t, bars: fine.slice(from, Math.max(from + 2, Math.ceil(t.e * 22))) }; }) : null;
  const plain = all && !parts ? bars(all, BARS) : null;
  const draw = (list: number[]) => list.map((h, i) => <s key={i} style={{ height: `${Math.max(8, Math.round(h * 100))}%` }} />);
  return <div className="sy-sound"><PlayButton from={from} name={who} example={example} /><div><header><b>{who}</b>{when && <small>{when}</small>}</header>
    <div className={'sy-wave' + (parts ? '' : ' is-plain')}>{parts ? parts.map((p, i) => { const w = plainWord(p.w); return <span key={i} style={{ flexGrow: p.bars.length }} className={chosen.includes(w) || mark.includes(w) ? 'on' : ''}><i aria-hidden="true">{draw(p.bars)}</i><em className={mark.includes(w) ? 'try' : ''}>{p.w}</em></span>; }) : <span><i aria-hidden="true">{draw(plain ?? Array(BARS).fill(0.06))}</i></span>}</div>
    {children}</div></div>;
}
/** The sentence, with the words they practise underlined. */
export const Say = ({ text, chosen }: { text: string; chosen: string[] }) => <p className="sy-say">{wordsOf(text).length ? text.split(/(\s+)/).map((x, i) => (chosen.includes(plainWord(x)) ? <u key={i}>{x}</u> : x)) : text}</p>;
