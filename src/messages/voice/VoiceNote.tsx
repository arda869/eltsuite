import './voice.css';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { UiIcon } from '../../components/UiIcon';
import { Wave } from '../../media/Player';
import type { Msg } from '../../lib/chat';
import { fmtTime } from '../../lib/sound';
import { wordAt } from '../../../functions/messaging/voice-words.js';
import { isOn, listen, nextRate, pause, play, seek, timeOf, usePlaying, useRate } from './player';
import { askAgain, heardIt, useSaid, type Said } from './voice';

// A voice note in its bubble: play, the line of the sound, its speed, and the words, lit one by one as they are said.

export function VoiceNote({ m, chatId, me }: { m: Msg; chatId: string; me: string }) {
  const v = m.voice!, key = chatId + '/' + m.id, note = { chatId, m }, long = fmtTime(Math.max(1, Math.round(v.secs))), p = usePlaying(key), rate = useRate(), said = useSaid(chatId, m);
  const wave = useMemo(() => Float32Array.from(v.levels, (x) => x / 100), [m.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const root = useRef<HTMLDivElement>(null), state = said?.state;
  // The words make it taller, like a picture that has loaded: a chat that is at its end stays there.
  useLayoutEffect(() => { root.current?.dispatchEvent(new Event('load')); }, [state]);
  const fresh = !heardIt(m, me);
  return (
    <div ref={root} className="vn" role="group" aria-label={`Voice note, ${Math.round(v.secs)} seconds${fresh ? ', not played yet' : ''}`}>
      <div className="vn-row">
        <button type="button" className={'vn-play' + (p.loading ? ' loading' : '')} onClick={() => (isOn(key) ? pause() : void play(note))} aria-label={p.on || p.loading ? 'Pause' : 'Play'}><UiIcon name={p.on || p.loading ? 'pause' : 'play'} size={18} /></button>
        <span className="vn-mid">
          {/* A finger along the line moves in the sound, not the message. */}
          <span className="vn-wave" data-own-touch onTouchStart={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}><Wave wave={wave} duration={v.secs} time={p.time} height={28} onSeek={(t) => seek(note, t)} /></span>
          <span className="vn-foot"><span className="vn-time">{p.on || p.time ? `${fmtTime(p.time)} / ${long}` : long}</span>{fresh && <i className="vn-new" data-tip="Not played yet" />}</span>
        </span>
        <button type="button" className="vn-rate" onClick={nextRate} aria-label={`Speed: ${rate}. Change it`} data-tip="Speed">{rate}×</button>
      </div>
      {p.error && <span className="vn-off" role="alert">We couldn’t play this voice note. Check your connection and try again.</span>}
      <Words said={said} chatId={chatId} m={m} />
    </div>
  );
}

const today = (at?: number) => !!at && new Date(at).toDateString() === new Date().toDateString();
function Words({ said, chatId, m }: { said: Said | null; chatId: string; m: Msg }) {
  const [asking, setAsking] = useState(false), [err, setErr] = useState(false);
  if (said?.state === 'ready' && said.w?.length && said.t?.length === said.w.length * 2) return <Lit w={said.w} t={said.t} chatId={chatId} m={m} />;
  if (asking || said?.state === 'writing') return <span className="vn-off vn-writing" role="status">Writing the words…</span>;
  if (said?.state === 'none') return <span className="vn-off">We couldn’t hear any words in this voice note.</span>;
  if (said?.state !== 'failed' && said?.state !== 'limit') return null;
  const again = async () => { setErr(false); setAsking(true); try { await askAgain(chatId, m.id); } catch (e) { console.error(e); setErr(true); } finally { setAsking(false); } };
  // Tomorrow there is room again; a note that failed too often is left as it is.
  const can = said.state === 'failed' ? (said.tries ?? 0) < 5 : !today(said.at);
  return (
    <span className="vn-off">
      {err ? 'We couldn’t write the words down. You can still listen.' : said.state === 'limit' ? 'We can’t write down any more voice notes today. You can still listen.' : 'We couldn’t write the words down. You can still listen.'}
      {can && <button type="button" className="btn link small" onClick={() => void again()}>Try again</button>}
    </span>
  );
}

function Lit({ w, t, chatId, m }: { w: string[]; t: number[]; chatId: string; m: Msg }) {
  const box = useRef<HTMLParagraphElement>(null), key = chatId + '/' + m.id, [all, setAll] = useState(false), [long, setLong] = useState(false);
  useLayoutEffect(() => { const b = box.current!; const look = () => setLong(b.scrollHeight > 140); look(); const ro = new ResizeObserver(look); ro.observe(b); return () => ro.disconnect(); }, [w]);
  // Lit straight on the page: the words are not drawn again sixty times a second.
  useEffect(() => {
    const b = box.current!;
    let was = -1;
    const show = () => {
      const time = timeOf(key), i = isOn(key) || time ? wordAt(t, time) : -1;
      if (i === was) return;
      b.children[was]?.classList.remove('on');
      was = i;
      const el = b.children[i] as HTMLElement | undefined;
      if (!el) return;
      el.classList.add('on');
      // Folded, the lines follow the voice.
      if (b.scrollHeight > b.clientHeight + 2) { const top = el.offsetTop; if (top < b.scrollTop || top + el.offsetHeight > b.scrollTop + b.clientHeight) b.scrollTop = Math.max(0, top - el.offsetHeight - 2); }
    };
    show();
    const stop = listen(show);
    return () => { stop(); b.children[was]?.classList.remove('on'); };
  }, [key, t]);
  return (
    <>
      <p ref={box} className={'vn-words' + (long && !all ? ' folded' : '')} onClick={(e) => {
        const i = [...box.current!.children].indexOf(e.target as Element);
        if (i < 0 || window.getSelection()?.toString()) return;
        e.stopPropagation(); // not the message's own tap
        void play({ chatId, m }, t[i * 2] / 100);
      }}>{w.map((x, i) => [<span key={i}>{x}</span>, ' '])}</p>
      {long && <button type="button" className="btn link small vn-all" onClick={() => setAll(!all)} aria-expanded={all}>{all ? 'Show less' : 'Show all'}</button>}
    </>
  );
}
