import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { lessMotion } from '../lib/motion';
import { coloursOf, line, open, ribbon, stave, wave, xOf, SIDE, type Column } from './draw';
import type { Said } from './say';
import type { Player, Sound } from './sound';
import { cellsOf } from './SoundPicture';
import { ToneMark } from './ToneMark';

// The voice and the recording in real time, one under the other: where one was slower, stopped, or ran syllables together.
// Each syllable is joined to the same one below. A long phrase is wider than the screen and moves along with the sound.

const HIGH = 92, WAVE = 30, WORDS = 46, LINK = 40, LANE = HIGH + WAVE + WORDS + 12, ALL = LANE * 2 + LINK;
export function TimingPicture({ text, jyutping, learn, voice, said, player, slow }: { text: string; jyutping: string; learn: boolean; voice: Sound; said: Said; player: Player; slow?: boolean }) {
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), head = useRef<HTMLElement>(null), [room, setRoom] = useState(0), cells = useMemo(() => cellsOf(text, jyutping).cells, [text, jyutping]);
  useLayoutEffect(() => { const el = box.current!, see = () => setRoom(el.clientWidth); see(); const eye = new ResizeObserver(see); eye.observe(el); return () => eye.disconnect(); }, []);
  const place = useMemo(() => {
    const vs = voice.spans, ms = said.melody.mine.spans, v0 = vs[0].start, m0 = ms[0].start, long = Math.max(vs.at(-1)!.end - v0, ms.at(-1)!.end - m0);
    const short = Math.min(...[...vs, ...ms].map((s) => s.end - s.start).sort((a, b) => a - b).slice(1)), scale = Math.min(420, Math.max(room / (long + 0.02), Math.min(300, 40 / Math.max(0.06, short))));
    const put = (spans: typeof vs, zero: number): Column[] => spans.map((s) => ({ left: (s.start - zero) * scale, width: (s.end - s.start) * scale, from: s.start, to: s.end }));
    return { v: put(vs, v0), m: put(ms, m0), width: Math.max(room, Math.ceil(long * scale) + 8) };
  }, [voice, said, room]);
  useEffect(() => {
    const el = box.current!, k = canvas.current;
    if (!k || !room) return;
    const still = lessMotion(el);
    let colours = coloursOf(el), frame = 0;
    const paint = () => {
      const now = player.now(), c = open(k, place.width, ALL), b = LANE + LINK, whole = (cols: Column[]) => cols.map((q, i) => ({ ...q, to: i < cols.length - 1 ? cols[i + 1].from : q.to, width: i < cols.length - 1 ? cols[i + 1].left - q.left : q.width }));
      const v = whole(place.v), m = whole(place.m), vx = now?.who === 'voice' ? xOf(v, now.t) : Infinity, mx = now?.who === 'me' ? xOf(m, now.t) : Infinity;
      stave(c, colours, place.width, 8, HIGH - 8); stave(c, colours, place.width, b + 8, HIGH - 8);
      ribbon(c, colours, voice, v, { top: 8, height: HIGH - 8, wide: 12, pale: 0.25, full: now?.who === 'me' ? 0.25 : 1, upTo: vx });
      wave(c, colours.low, voice.loud, v, { middle: HIGH + WAVE / 2 + 4, height: WAVE, upTo: vx });
      line(c, colours, said.melody.mine, m, { top: b + 8, height: HIGH - 8, lit: now?.who === 'voice' ? 0.4 : 1 });
      wave(c, colours.ink, said.sound.loud, m, { middle: b + HIGH + WAVE / 2 + 4, height: WAVE, upTo: mx });
      c.strokeStyle = colours.wave; c.lineWidth = 1.5; c.lineCap = 'round';
      place.v.forEach((q, i) => { const x = q.left + q.width / 2, y = place.m[i].left + place.m[i].width / 2; c.beginPath(); c.moveTo(x, LANE + 2); c.bezierCurveTo(x, LANE + LINK / 2, y, LANE + LINK / 2, y, LANE + LINK - 2); c.stroke(); });
      const x = now ? (now.who === 'voice' ? vx : mx) : null;
      if (head.current) { head.current.hidden = x === null; if (x !== null) head.current.style.transform = `translate(${x}px, ${now!.who === 'me' ? b : 0}px)`; }
      if (x !== null && !still && place.width > room) el.scrollLeft = Math.max(0, x - room / 2);
    };
    const loop = () => { paint(); frame = requestAnimationFrame(loop); };
    if (player.playing) loop(); else paint();
    const look = new MutationObserver(() => { colours = coloursOf(el); paint(); });
    look.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class', 'style'] });
    return () => { cancelAnimationFrame(frame); look.disconnect(); };
  }, [place, voice, said, player, player.playing, room]);
  // It opens where the two first go apart in time, and its edges fade where there is more.
  const edges = () => { const el = box.current; if (!el) return; el.toggleAttribute('data-before', el.scrollLeft > 4); el.toggleAttribute('data-after', el.scrollLeft < el.scrollWidth - el.clientWidth - 4); };
  const apart = useMemo(() => place.v.findIndex((q, i) => i > 0 && Math.abs(place.m[i].from - place.m[i - 1].from - (q.from - place.v[i - 1].from)) > 0.09), [place]);
  useLayoutEffect(() => { if (!room) return; if (apart > 0) box.current!.scrollLeft = Math.max(0, Math.min(place.v[apart].left, place.m[apart].left) - room * 0.45); edges(); }, [apart, place, room]);
  const lane = (who: 'voice' | 'me', cols: Column[], y: number) => cols.map((q, i) => (
    <button key={who + i} type="button" className="cy-tcell" style={{ left: q.left, width: q.width, top: y, height: LANE, paddingTop: HIGH + WAVE + 10 }} aria-label={`${who === 'voice' ? 'The voice' : 'You'}: ${cells[i]?.syllable ?? ''}`}
      onClick={() => player.play([{ who, sound: who === 'voice' ? voice : said.sound, from: q.from, to: q.to }], { slow })}>
      <ToneMark tone={cells[i]?.tone ?? 0} size={18} /><span lang={learn ? 'yue-Hant-HK' : undefined}>{learn && cells[i]?.char ? cells[i].char : cells[i]?.syllable}</span>
    </button>
  ));
  return (
    <div ref={box} className="cy-time" onScroll={edges} tabIndex={0} role="group" aria-label="The voice and your recording in real time, one under the other">
      <div style={{ width: place.width, height: ALL }}>
        <canvas ref={canvas} style={{ width: place.width + SIDE * 2, height: ALL }} aria-hidden="true" />
        {lane('voice', place.v, 0)}{lane('me', place.m, LANE + LINK)}
        <i ref={head} className="cy-thead" style={{ height: LANE - WORDS }} hidden />
        <b className="cy-lane" style={{ top: 0 }}>Voice</b><b className="cy-lane" style={{ top: LANE + LINK }}>You</b>
      </div>
    </div>
  );
}
