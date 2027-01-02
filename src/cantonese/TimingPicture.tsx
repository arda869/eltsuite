import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { lessMotion } from '../lib/motion';
import { UiIcon } from '../components/UiIcon';
import { coloursOf, fadeOut, inside, line, open, ribbon, stave, wave, xOf, yOf, SIDE, type Column } from './draw';
import { verdictOf, type Said } from './say';
import type { Player, Sound } from './sound';
import { Arrow, cellsOf, Jyut, spoken } from './SoundPicture';
import { inPart, type Part } from './piece';
import { isShort, ToneMark } from './ToneMark';
import { usePieces, type OnPart } from './usePieces';
import { whichOne } from './words';

// The voice and the recording in real time, one under the other: where one was slower, stopped, or ran syllables together.
// Each syllable is joined to the same one below. All of it fits the width, so the two can be seen at once: where the
// syllables are narrow, their names take turns on two lines.

const TOP = 8, HIGH = 92, WAVE = 30, NAME = 20, PAD = 4;
export function TimingPicture({ text, jyutping, voice, said, player, part, onPart }: { text: string; jyutping: string; voice: Sound; said: Said; player: Player; part: Part | null; onPart: OnPart }) {
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), head = useRef<HTMLElement>(null), [room, setRoom] = useState(0), cells = useMemo(() => cellsOf(text, jyutping).cells, [text, jyutping]), names = cells.map((c) => c.syllable), pieces = usePieces(box, cells.length, part, onPart), chosen = pieces.shown;
  useLayoutEffect(() => { const el = box.current!, see = () => { const c = getComputedStyle(el); setRoom(el.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight)); }; see(); const eye = new ResizeObserver(see); eye.observe(el); return () => eye.disconnect(); }, []);
  const place = useMemo(() => {
    const vs = voice.spans, ms = said.melody.mine.spans, v0 = vs[0].start, m0 = ms[0].start, long = Math.max(vs.at(-1)!.end - v0, ms.at(-1)!.end - m0), scale = Math.min(420, room / (long + 0.02));
    const put = (spans: typeof vs, zero: number): Column[] => spans.map((s) => ({ left: (s.start - zero) * scale, width: (s.end - s.start) * scale, from: s.start, to: s.end }));
    const v = put(vs, v0), m = put(ms, m0), middle = (q: Column) => q.left + q.width / 2, two = [v, m].some((all) => all.some((q, i) => i > 0 && middle(q) - middle(all[i - 1]) < 46));
    return { v, m, two };
  }, [voice, said, room]);
  // The voice's words have a tone mark over them, the owner's have what came through under them.
  const words = NAME * (place.two ? 2 : 1), lane = TOP + HIGH + WAVE + 22 + words, link = 32, below = lane + link, all = below + TOP + HIGH + WAVE + 8 + words + 20;
  useEffect(() => {
    const el = box.current!, k = canvas.current;
    if (!k || !room) return;
    const still = lessMotion(el);
    let colours = coloursOf(el), frame = 0;
    const paint = () => {
      const now = player.now(), c = open(k, room, all), v = place.v, m = place.m, vx = now?.who === 'voice' ? xOf(v, now.t) : Infinity, mx = now?.who === 'me' ? xOf(m, now.t) : Infinity, mine = { top: below + TOP, height: HIGH };
      stave(c, colours, room, TOP, HIGH); stave(c, colours, room, mine.top, HIGH);
      ribbon(c, colours, voice, v, { top: TOP, height: HIGH, wide: room > 620 ? 12 : 9, pad: PAD, pale: 0.25, full: now?.who === 'me' ? 0.25 : 1, upTo: vx });
      wave(c, colours.low, voice.loud, v, { middle: TOP + HIGH + WAVE / 2 + 2, height: WAVE, upTo: vx });
      // Where the recording stops and the voice runs on.
      for (const i of said.melody.stops) { const a = m[i].left + m[i].width, b = m[i + 1].left, x = Math.max(a - 4, Math.min(b, (a + b) / 2)); c.save(); c.strokeStyle = colours.ink; c.lineWidth = 2; c.lineCap = 'round'; for (const d of [-3, 3]) { const y = yOf(0, mine.top, HIGH); c.beginPath(); c.moveTo(x + d, y - 10); c.lineTo(x + d, y + 10); c.stroke(); } c.restore(); }
      line(c, colours, said.melody.mine, m, { ...mine, pad: PAD, lit: now?.who === 'voice' ? 0.4 : 1 });
      wave(c, colours.ink, said.sound.loud, m, { middle: mine.top + HIGH + WAVE / 2 + 2, height: WAVE, upTo: mx });
      c.strokeStyle = colours.wave; c.lineWidth = 1.5; c.lineCap = 'round';
      v.forEach((q, i) => { const x = q.left + q.width / 2, y = m[i].left + m[i].width / 2; c.beginPath(); c.moveTo(x, lane + 2); c.bezierCurveTo(x, lane + link / 2, y, lane + link / 2, y, below - 2); c.stroke(); });
      if (chosen) for (const [cols, y, h] of [[v, 0, lane - NAME], [m, below, all - below]] as const) { const a = cols[chosen[0]].left, b = cols[chosen[1]].left + cols[chosen[1]].width; c.save(); c.translate(0, y); fadeOut(c, -SIDE, a, h); fadeOut(c, b, room + SIDE, h); c.restore(); }
      const x = now && !still ? inside(now.who === 'voice' ? v : m, now.t, PAD) : null;
      if (head.current) { head.current.hidden = x === null; if (x !== null) head.current.style.transform = `translate(${x}px, ${now!.who === 'me' ? below : 0}px)`; }
    };
    const loop = () => { paint(); frame = requestAnimationFrame(loop); };
    if (player.playing) loop(); else paint();
    const look = new MutationObserver(() => { colours = coloursOf(el); paint(); });
    look.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class', 'style'] });
    return () => { cancelAnimationFrame(frame); look.disconnect(); };
  }, [place, voice, said, player, player.playing, room, all, below, lane, chosen?.[0], chosen?.[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const row = (who: 'voice' | 'me', cols: Column[]) => cols.map((q, i) => {
    const c = cells[i], v = who === 'me' && !said.checking ? verdictOf(said, i) : null, down = place.two && i % 2 ? NAME : 0;
    if (!c) return null;
    return (
      <button key={who + i} type="button" {...pieces.cell(i, who)} className={'cy-tcell' + (inPart(chosen, i) ? ' is-chosen' : '')} style={{ left: q.left, width: q.width, top: who === 'voice' ? 0 : below, height: who === 'voice' ? lane : all - below }} aria-label={`${who === 'voice' ? 'The voice' : 'You'}: ${c.syllable}${v ? `. ${spoken(c.syllable, v)}` : ''}`}>
        <span className="cy-tname" style={{ top: TOP + HIGH + WAVE + (who === 'voice' ? 22 : 6) + down }}><Jyut syllable={c.syllable} v={v} /></span>
        {who === 'voice' ? <span className="cy-tsign" style={{ top: TOP + HIGH + WAVE + 6 }}><ToneMark tone={c.tone} size={20} short={isShort(c.syllable)} /></span>
          : v && <span className="cy-tsign" style={{ top: TOP + HIGH + WAVE + 8 + words }}>{v.missing || v.sound.kind === 'off' ? <b className="is-off">!</b> : v.tone.kind === 'off' ? <Arrow syllable={c.syllable} tone={v.tone} /> : v.tone.kind === 'clear' && v.sound.kind === 'clear' ? <span className="is-clear"><UiIcon name="check" size={16} /></span> : <b>?</b>}</span>}
      </button>
    );
  });
  const stops = said.checking ? [] : said.melody.stops;
  return (
    <div className="cy-timing">
      <div ref={box} className="cy-time" role="group" aria-label="The voice and your recording in real time, one under the other" {...pieces.hold}>
        <div style={{ height: all }}>
          <canvas ref={canvas} style={{ width: room + SIDE * 2, height: all }} aria-hidden="true" />
          {row('voice', place.v)}{row('me', place.m)}
          <i ref={head} className="cy-thead" style={{ height: TOP + HIGH + WAVE }} hidden />
          {[0, below].map((y) => <span key={y} className="cy-levels" aria-hidden="true" style={{ top: y }}>{([['High', 4.7], ['Middle', 0.7], ['Low', -5]] as const).map(([w, v]) => <i key={w} style={{ top: yOf(v, TOP, HIGH) }}>{w}</i>)}<b style={{ top: TOP + HIGH + WAVE / 2 - 6 }}>{y ? 'You' : 'Voice'}</b></span>)}
        </div>
      </div>
      <p className="cy-note">{stops.length ? stops.map((i) => `You paused before ${whichOne(names, i + 1)}.`).join(' ') + ' Try it in one go.' : 'Each syllable is as wide as it was long.'}</p>
    </div>
  );
}
