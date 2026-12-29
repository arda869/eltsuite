import { tapWords } from '../lib/tapWords';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { UiIcon } from '../components/UiIcon';
import { plainOf, type Card, type FlashConfig } from '../lib/flash';
import { CueLine, MarksOf, Words } from './CardText';
import type { Strength } from './CardList';
import { Full } from './Full';
import { playUrl, usePrepare } from '../lib/aiVoice';
import { sayOrTell } from '../lib/useSay';
import { Speaker, type Opts } from './Modes';
import { placeOf } from './places';
import { revealed, saidOn, saysOn, shuffle, sidesOf, targetFirst, type Sides } from './study';

// Show in class: the set as a wall of pictures and words for the classroom screen. A click turns a
// card over. The words or the pictures can be hidden, for “what was this?”. A wall holds what fits
// the window, so nothing scrolls; the arrows go to the next one.

const GAP_PX = 20;
export function fitWall(w: number, h: number, n: number): { cols: number; rows: number } {
  const phone = w < 640;
  const minW = phone ? 150 : 240, maxCols = phone ? 2 : 6;
  const cols = Math.max(1, Math.min(maxCols, Math.floor((w + GAP_PX) / (minW + GAP_PX))));
  // As few columns as show every card, so the cards are as big as they can be.
  for (let c = phone ? Math.min(2, cols) : Math.min(2, cols); c <= cols; c++) {
    const cw = (w - GAP_PX * (c - 1)) / c, ch = cw * 0.78;
    const r = Math.max(1, Math.floor((h + GAP_PX) / (ch * 0.86 + GAP_PX)));
    if (c * r >= n) return { cols: c, rows: Math.max(1, Math.ceil(n / c)) };
  }
  const c4 = phone ? cols : Math.min(4, cols), w4 = (w - GAP_PX * (c4 - 1)) / c4;
  return { cols: c4, rows: Math.max(1, Math.floor((h + GAP_PX) / (w4 * 0.7 + GAP_PX))) };
}

export function ClassWall({ cfg, cards, title, strength, opts, onClose }: { cfg: FlashConfig; cards: Card[]; title: string; strength: Map<string, Strength>; opts: Opts; onClose: () => void }) {
  const [order, setOrder] = useState(() => cards.map((c) => c.id));
  const [turned, setTurned] = useState<Set<string>>(new Set());
  const [hide, setHide] = useState<'' | 'words' | 'pictures'>('');
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [page, setPage] = useState(0);
  const wall = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = wall.current;
    if (!el) return;
    const read = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const list = useMemo(() => order.map((id) => cards.find((c) => c.id === id)).filter(Boolean) as Card[], [order, cards]);
  const { cols, rows } = size.w ? fitWall(size.w, size.h, list.length) : { cols: 4, rows: 2 };
  const per = cols * rows, pages = Math.max(1, Math.ceil(list.length / per)), at = Math.min(page, pages - 1);
  const shown = list.slice(at * per, at * per + per);
  const hasPics = cards.some((c) => { const s = sidesOf(cfg, c); return s.frontPic || s.backPic; });
  const classId = placeOf(cfg, 'class');
  const flip = (id: string) => setTurned((t) => { const n = new Set(t); if (!n.delete(id)) n.add(id); return n; });
  const allTurned = shown.length > 0 && shown.every((c) => turned.has(c.id));
  const turnAll = () => setTurned((t) => { const n = new Set(t); for (const c of shown) if (allTurned) n.delete(c.id); else n.add(c.id); return n; });
  const goTo = (p: number, focus?: number) => { setPage(p); if (focus !== undefined) window.setTimeout(() => cardsIn()[Math.min(focus, cardsIn().length - 1)]?.focus(), 0); };
  const cardsIn = () => [...(wall.current?.querySelectorAll<HTMLElement>('.fl-wc') ?? [])];
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key];
      if (e.key === 'PageDown' && at < pages - 1) return goTo(at + 1, 0);
      if (e.key === 'PageUp' && at > 0) return goTo(at - 1, 0);
      if (!step) return;
      e.preventDefault();
      const all = cardsIn(), i = all.indexOf(document.activeElement as HTMLElement);
      const to = i < 0 ? 0 : i + step;
      if (to >= all.length && step > 0) { if (at < pages - 1) goTo(at + 1, step === 1 ? 0 : i % cols); }
      else if (to < 0) { if (at > 0) goTo(at - 1, 99); }
      else all[to]?.focus();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  const known = cards.filter((c) => strength.get(c.id)?.kind === 'known').length, some = cards.filter((c) => strength.get(c.id)?.kind === 'learning').length;
  const full = () => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())?.catch(() => {});
  useEffect(() => () => { if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}); }, []);
  const toggle = (k: 'words' | 'pictures', label: string) => <button type="button" className={'btn' + (hide === k ? ' on' : '')} aria-pressed={hide === k} onClick={() => { setHide(hide === k ? '' : k); setTurned(new Set()); }}>{label}</button>;
  usePrepare(saidOn(cfg, shown, opts.accent));
  const hear = async (s: Sides) => { if (!s.frontAudio || (await playUrl(s.frontAudio)) === 'failed') await sayOrTell(saysOn(s, 'front', opts.accent)); };
  return (
    <Full label={`${title}, shown in class`} onClose={onClose} className="fl-wall-full" bar={
      <>
        <h2 className="fl-wall-t">{title}</h2>
        {known + some > 0 && <span className="fl-wall-s" role="img" aria-label={`${known} known, ${some} being learnt, ${cards.length - known - some} not started`}><i className="k" style={{ flex: known }} /><i className="l" style={{ flex: some }} /><i style={{ flex: cards.length - known - some }} /></span>}
        <span className="fl-wall-a">
          {hasPics && toggle('words', 'Hide words')}
          {hasPics && toggle('pictures', 'Hide pictures')}
          <button type="button" className="btn" onClick={turnAll}>{allTurned ? 'Turn back' : 'Turn all'}</button>
          <button type="button" className="btn wide-only" onClick={() => { setOrder(shuffle(order)); setTurned(new Set()); setPage(0); }}>Shuffle</button>
          <button type="button" className="fl-ic wide-only" aria-label="Full screen" data-tip="Full screen" onClick={full}><UiIcon name="fullscreen" size={18} /></button>
        </span>
      </>
    }>
      <MarksOf cfg={cfg} cards={cards}>
      <div className="fl-wall" ref={wall}>
        <div className="fl-wall-g" key={at} style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }}>
          {shown.map((c, i) => {
            const s = targetFirst(cfg, sidesOf(cfg, c)), pic = s.frontPic ?? s.backPic, on = turned.has(c.id), kind = classId ? plainOf(c.f[classId] ?? null) : '';
            const cue = revealed(s.backCue) ?? revealed(s.frontCue), st = strength.get(c.id);
            const covered = (hide === 'words' && !!pic) || (hide === 'pictures' && !!pic && !s.front);
            const say = () => hear(s);
            return (
              <div key={c.id} className="fl-wcell">
              <div className={'fl-wc' + (on ? ' on' : '') + (pic && hide !== 'pictures' ? ' has-pic' : '') + (covered ? ' covered' : '')} role="button" tabIndex={0} style={{ ['--i' as string]: i }}
                aria-label={on ? `${s.front}: ${s.back}. Turn it back` : covered ? `Card ${at * per + i + 1}, word hidden. Turn it over` : `${s.front || 'Picture card'}. Turn it over`} onClick={() => flip(c.id)}
                onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); flip(c.id); } }}>
                <span className="fl-wc-in">
                  <span className="fl-wf front">
                    {pic && hide !== 'pictures' && <span className="fl-wp"><img src={pic} alt="" draggable={false} /></span>}
                    <span className="fl-ww">{covered ? <span className="fl-cover" /> : <><b><Words t={s.front || (pic ? '' : 'Picture card')} doc={s.frontDoc} /></b>{s.frontIpa && <span className="fl-ipa" lang="en-fonipa">/{s.frontIpa}/</span>}</>}</span>
                    {st && <i className={'fl-wl is-' + st.kind} />}
                  </span>
                  <span className="fl-wf back">
                    {hide === 'words' && s.front && <b className="fl-wb-w"><Words t={s.front} doc={s.frontDoc} /></b>}
                    {kind && <span className="fl-kind">{kind}</span>}
                    <span className="fl-wm"><Words t={s.back} doc={s.backDoc} /></span>
                    {cue && <span className="fl-we"><CueLine cue={cue} /></span>}
                    {st && <i className={'fl-wl is-' + st.kind} />}
                  </span>
                </span>
              </div>
              {s.front && !covered && <button type="button" className="fl-wsay" aria-label={`Listen to ${s.front}`} onClick={(e) => { e.stopPropagation(); say(); }}><Speaker size={20} /></button>}
              </div>
            );
          })}
        </div>
      </div>
      <footer className="fl-wall-f">
        <span>{tapWords('Click a card to turn it over.')}</span>
        {pages > 1 && <span className="fl-wall-p"><button type="button" className="fl-ic" aria-label="Cards before" disabled={at === 0} onClick={() => goTo(at - 1)}><UiIcon name="prev" size={18} /></button><b>{at + 1} of {pages}</b><button type="button" className="fl-ic" aria-label="More cards" disabled={at === pages - 1} onClick={() => goTo(at + 1)}><UiIcon name="next" size={18} /></button></span>}
      </footer>
      </MarksOf>
    </Full>
  );
}
