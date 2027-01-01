import './voice.css';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { UiIcon } from '../../components/UiIcon';
import { Wave } from '../../media/Player';
import type { Msg } from '../../lib/chat';
import { fmtTime } from '../../lib/sound';
import { lessMotion } from '../../lib/motion';
import { begunAt, betweenWords, eachWord, wordAt } from '../../../functions/messaging/voice-words.js';
import { isOn, listen, nextRate, pause, play, seek, timeOf, usePlaying, useRate } from './player';
import { askAgain, heardIt, putBack, TRIES, useSaid, type Said } from './voice';

// A voice note in its bubble: play, the line of the sound, its speed, and the words. As it plays, the words fill in like the
// line above them: what has been said is dark, what is still to come is softer, and the word being said has a light tint.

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
          <span className="vn-foot"><span className="vn-time">{p.on || p.time ? `${fmtTime(p.time)} / ${long}` : long}</span>{said?.lang && <span className="vn-time">{languageName(said.lang)}</span>}{fresh && <i className="vn-new" data-tip="Not played yet" />}</span>
        </span>
        <button type="button" className="vn-rate" onClick={nextRate} aria-label={`Speed: ${rate}. Change it`} data-tip="Speed">{rate}×</button>
      </div>
      {p.error && <span className="vn-off" role="alert">We couldn’t play this voice note. Check your connection and try again.</span>}
      <Words said={said} chatId={chatId} m={m} mine={m.by === me} />
    </div>
  );
}

const languageName = (code: string) => { try { return new Intl.DisplayNames(['en-GB'], { type: 'language' }).of(code) ?? ''; } catch { return ''; } };
const today = (at?: number) => !!at && new Date(at).toDateString() === new Date().toDateString();
function Words({ said, chatId, m, mine }: { said: Said | null; chatId: string; m: Msg; mine: boolean }) {
  const [asking, setAsking] = useState(false), [err, setErr] = useState(false);
  if (said?.state === 'ready' && said.w?.length && said.t?.length === said.w.length * 2) return <Lit w={said.w} t={said.t} u={said.u} first={said.first} maybe={said.maybe} lang={said.lang} chatId={chatId} m={m} mine={mine} />;
  if (said?.state === 'writing' && said.w?.length && said.t?.length === said.w.length * 2) return <><Lit w={said.w} t={said.t} chatId={chatId} m={m} /><span className="vn-off vn-writing" role="status">Writing the words again…</span></>;
  if (asking || said?.state === 'writing') return <span className="vn-off vn-writing" role="status">Writing the words…</span>;
  if (said?.state === 'none') return <span className="vn-off">We couldn’t hear any words in this voice note.</span>;
  if (said?.state !== 'failed' && said?.state !== 'limit') return null;
  const again = async () => { setErr(false); setAsking(true); try { await askAgain(chatId, m.id); } catch (e) { console.error(e); setErr(true); } finally { setAsking(false); } };
  // Tomorrow there is room again; a note that failed too often is left as it is.
  const can = said.state === 'failed' ? (said.tries ?? 0) < TRIES : !today(said.at);
  return (
    <span className="vn-off">
      {err ? 'We couldn’t write the words down. You can still listen.' : said.state === 'limit' ? 'We can’t write down any more voice notes today. You can still listen.' : 'We couldn’t write the words down. You can still listen.'}
      {can && <button type="button" className="vn-link" onClick={() => void again()}>Try again</button>}
    </span>
  );
}

/** A word without the marks around it. */
const bare = (x: string) => x.replace(/^[\p{P}\p{S}]+|[\p{P}\p{S}]+$/gu, '');
/** One quiet line under the words about the word pressed. The word plays as well. */
function About({ now, first, maybe, back }: { now: string; first?: string; maybe?: string; back?: () => Promise<unknown> }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState(false), was = bare(first ?? '');
  if (first === undefined) return <span className="vn-off" role="status"><span>Perhaps: <b className="vn-b">{bare(maybe ?? '')}</b></span></span>;
  const put = async () => { setErr(false); setBusy(true); try { await back!(); } catch (e) { console.error(e); setErr(true); setBusy(false); } };
  return (
    <span className="vn-off" role="status">
      {err ? `We couldn’t put “${was}” back. Check your connection and try again.` : <span>First heard: <b className="vn-b">{was}</b></span>}
      {back && <button type="button" className="vn-link" disabled={busy} onClick={() => void put()} aria-label={`Put “${was}” back in place of “${bare(now)}”`}>{busy ? `Putting “${was}” back…` : `Put “${was}” back`}</button>}
    </span>
  );
}

/** The word nearest to a point: the one under it, or the closest on that line. */
function nearest(box: HTMLElement, x: number, y: number) {
  let best = -1, near = Infinity;
  [...box.children].forEach((el, i) => {
    for (const r of el.getClientRects()) {
      const far = Math.max(r.left - x, 0, x - r.right) + 20 * Math.max(r.top - y, 0, y - r.bottom);
      if (far < near) { near = far; best = i; }
    }
  });
  return best;
}

const LINE = 24, LINES = 4; // px a line, and lines when folded (voice.css)
function Lit({ w, t: kept, u, first, maybe, lang, chatId, m, mine }: { w: string[]; t: number[]; u?: number[]; first?: Said['first']; maybe?: Said['maybe']; lang?: string; chatId: string; m: Msg; mine?: boolean }) {
  const t = useMemo(() => eachWord(w, kept), [w, kept]);
  const box = useRef<HTMLParagraphElement>(null), key = chatId + '/' + m.id, [all, setAll] = useState(false), [long, setLong] = useState(false), folded = long && !all;
  // Folding to save one line isn’t worth a press.
  useLayoutEffect(() => { const b = box.current!; const look = () => setLong(b.scrollHeight > LINE * (LINES + 1) + 4); look(); const ro = new ResizeObserver(look); ro.observe(b); return () => ro.disconnect(); }, [w]);
  // Many unsure words: one line says so, and the text isn’t full of marks.
  const unsure = u?.length ?? 0, many = unsure > 2 && unsure * 3 > w.length, marked = useMemo(() => new Set((many ? [] : u ?? []).filter((i) => first?.[i] === undefined)), [u, many, first]);
  // The word pressed, when there is something to say about it: what was first heard, or what it may have been.
  const [about, setAbout] = useState(-1), fixed = Object.keys(first ?? {}).map(Number), tells = (i: number) => first?.[i] !== undefined || (marked.has(i) && maybe?.[i] !== undefined);
  useLayoutEffect(() => { if (about >= 0) box.current?.closest('.vn')?.dispatchEvent(new Event('load')); }, [about]);
  // Shown straight on the page: the words are not drawn again sixty times a second.
  useEffect(() => {
    const b = box.current!, els = b.children;
    let said = -1, lit = -1, row = -1;
    const show = () => {
      const time = timeOf(key), going = isOn(key) || time > 0, upTo = going ? begunAt(t, time) : -1, now = going ? wordAt(t, time) : -1;
      b.classList.toggle('vn-going', going);
      for (let i = said + 1; i <= upTo; i++) els[i].classList.add('vn-said');
      for (let i = upTo + 1; i <= said; i++) els[i].classList.remove('vn-said');
      if (now !== lit) { els[lit]?.classList.remove('on'); if (now >= 0) els[now].classList.add('on'); lit = now; }
      if (upTo === said && row >= 0) return;
      said = upTo;
      // Folded, the lines move up one at a time, ahead of the voice, so the word being said stays on the second line.
      const el = els[Math.max(0, upTo)] as HTMLElement, next = Math.round(el.offsetTop / LINE);
      if (next === row) return;
      const far = Math.abs(next - row) > 2; row = next;
      const top = folded ? Math.min((next - 1) * LINE, b.scrollHeight - b.clientHeight) : 0;
      if (Math.abs(b.scrollTop - Math.max(0, top)) > 1) b.scrollTo({ top: Math.max(0, top), behavior: far || lessMotion(b) ? 'auto' : 'smooth' });
    };
    show();
    const stop = listen(show), edges = () => { b.classList.toggle('vn-up', b.scrollTop > 2); b.classList.toggle('vn-down', b.scrollTop < b.scrollHeight - b.clientHeight - 2); };
    edges(); b.addEventListener('scroll', edges, { passive: true });
    return () => { stop(); b.removeEventListener('scroll', edges); for (const el of els) el.classList.remove('vn-said', 'on'); };
  }, [key, t, folded]); // eslint-disable-line react-hooks/exhaustive-deps
  const gap = betweenWords(lang);
  const from = (i: number) => { setAbout(tells(i) ? i : -1); void play({ chatId, m }, t[i * 2] / 100); };
  const look = (i: number) => (first?.[i] !== undefined ? { className: 'vn-fixed', 'data-tip': `First heard: ${bare(first[i])}` } : marked.has(i) ? { className: 'vn-unsure', 'data-tip': 'We’re not sure we heard this word right' } : {});
  return (
    <>
      <p ref={box} className={'vn-words' + (folded ? ' folded' : '')} lang={lang ?? 'en'} dir="auto" onClick={(e) => {
        // Between two words, or just above a line, is the word nearest the finger. It is never the message's own tap (its menu).
        e.stopPropagation();
        const i = nearest(box.current!, e.clientX, e.clientY);
        if (i < 0 || window.getSelection()?.toString()) return;
        from(i);
      }} onKeyDown={(e) => {
        const i = [...box.current!.children].indexOf(e.target as Element);
        if (i < 0 || (e.key !== 'Enter' && e.key !== ' ')) return;
        e.preventDefault(); e.stopPropagation(); from(i);
      }}>{w.map((x, i) => [<span key={i} {...look(i)} {...(tells(i) ? { role: 'button', tabIndex: 0 } : {})}>{x}</span>, gap])}</p>
      {about >= 0 && tells(about) && <About key={about} now={w[about]} first={first?.[about]} maybe={maybe?.[about]} back={mine ? () => putBack(chatId, m.id, about) : undefined} />}
      {fixed.length > 0 && <span className="vn-sr">We put these words right: {fixed.map((i) => `${bare(w[i])}, first heard as ${bare(first![i])}`).join('; ')}</span>}
      {many ? <span className="vn-off">Some of these words may be wrong.</span> : marked.size > 0 && <span className="vn-sr">We’re not sure we heard these words right: {[...marked].slice(0, 12).map((i) => w[i]).join(', ')}</span>}
      {long && <button type="button" className="vn-link vn-all" onClick={() => setAll(!all)} aria-expanded={all}>{all ? 'Show less' : 'Show all'}</button>}
    </>
  );
}
