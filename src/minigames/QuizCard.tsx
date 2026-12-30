import { useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { askedOf } from './dress';
import type { Ctx } from './kinds';
import { mateOf } from './classicRules';
import { noteOf } from './prizeKinds';
import { breathOf, choicesNow, climbOf, FIRST, full, handsOf, helpsFor, helpUsed, linesOf, mayKeep, pileOf, prizesFor, quizNow, safeFor, stepOf, teacherClimb, teacherPile, teachersOwn, type Help } from './prizeRules';
import type { PrizeShape } from './prizePlan';
import { CLIMB } from './prizeScene';
import type { Sound } from './sound';
import { Dressed, MiniCloset, Worn } from './Worn';
import './quiz-card.css';

// Top prize and Double or nothing: the question goes first, then its answers, then the scene along the floor. Where each part stands
// comes from prizePlan.ts; the words are as large as their place holds, and the same with the drawn scene and without it. Everything here
// is a real button with a name of its own (data-point), so a key, a screen reader and somebody else’s pointer all find the same thing.

const LETTERS = 'ABCD';
type Props = {
  ctx: Ctx; shape: PrizeShape; running: boolean; /** Nothing is drawn: the prizes stand here in words. */ plain: boolean; /** There are people to ask. */ aloud: boolean;
  reply: (v: string) => void; sound: (n: Sound) => void; /** The note of a step they have climbed to. */ note: (step: number) => void; say: (words: string) => void; onLook: (url: string, alt: string) => void;
};
/** The marks the words of a question make: a line for what is left out. */
const gaps = (t: string) => t.split(/_{2,}|…(?=$|[\s.,?!;:’”)])|\.{3,}/).flatMap((x, i) => (i ? [<span key={i} className="mini-gap"><b className="mini-said">gap</b></span>, x] : [x]));

export function QuizCard({ ctx: c, shape, running, plain, aloud, reply, sound, note: ring, say, onLook }: Props) {
  const q = quizNow(c), closet = useContext(MiniCloset), p = shape, sp = p.spots, note = noteOf(c), bits = q.k.s ?? 0, wide = p.how === 'wide', votes = choicesNow(c), hands = handsOf(q.k, q.options.length), counted = hands.some(Boolean);
  const [counting, setCounting] = useState(false), root = useRef<HTMLDivElement>(null), panel = useRef<HTMLDivElement>(null);
  const held = c.held, own = teachersOwn(c), out = own && c.game.game === 'ladder' && teacherClimb(c.game, c.play).out, on = running && !c.ended && held === undefined && !out;
  const first = () => root.current?.querySelector<HTMLElement>('.mini-quiz-answers button')?.focus({ preventScroll: true });

  // Its sounds, and what is read out once: what a help says. The question and what came of an answer are read out by the player.
  const was = useRef({ i: c.i, from: c.from, ended: c.ended, bits, money: 0 });
  useEffect(() => {
    const b = was.current, next = { i: c.i, from: c.from, ended: c.ended, bits, money: 0 }; was.current = next;
    if (b.i !== c.i || b.from !== c.from) {
      setCounting(false);
      // Whoever answers with the keyboard is on the first answer again.
      if (root.current?.querySelector('.mini-quiz-answers')?.contains(document.activeElement)) first();
      return;
    }
    if (c.ended && !b.ended) { setCounting(false); if (!q.got) sound('lost'); else if (c.game.game === 'double') { sound('coin'); sound('word'); } else sound(safeFor(climbOf(c.game, c.play).steps).includes(stepOf(c)) || climbOf(c.game, c.play).top ? 'word' : 'place'); }
    else if (bits !== b.bits) { sound(c.game.game === 'double' ? 'coin' : 'pop'); if (!(bits & 2) || b.bits & 2) say(note); }
  });

  // A held breath: the light goes down, the heart beats, and then what came of it.
  useEffect(() => {
    if (held === undefined) return; setCounting(false); sound('breath'); const long = breathOf(c.game, c.play, c.i) > 1.2;
    const t = [280, ...(long ? [820] : [])].map((ms) => window.setTimeout(() => sound('heart'), ms)); return () => t.forEach((x) => window.clearTimeout(x));
  }, [held !== undefined]); // eslint-disable-line react-hooks/exhaustive-deps
  const won = c.game.game === 'ladder' && c.ended && q.got, step = c.game.game === 'ladder' ? stepOf(c) : 0;
  useEffect(() => { if (!won) return; const t = window.setTimeout(() => { sound('land'); ring(step); }, CLIMB * 1000); return () => window.clearTimeout(t); }, [won]); // eslint-disable-line react-hooks/exhaustive-deps

  // The question and the answers are each as large as their place holds.
  const look = [q.i, c.from, q.ask, q.options.map((o) => o.w).join('|'), JSON.stringify([sp.ask, sp.answers, sp.note]), counting, note, counted, votes.length].join();
  useLayoutEffect(() => {
    const e = root.current; if (!e) return; let off = false;
    const size = () => {
      if (off) return; const ask = e.querySelector<HTMLElement>('.mini-quiz-ask')!, all = [...e.querySelectorAll<HTMLElement>('.mini-quiz-word')];
      const fit = (name: string, most: number, least: number, boxes: HTMLElement[]) => {
        let a = least, b = Math.max(least, Math.floor(most)); const ok = (n: number) => { e.style.setProperty(name, n + 'px'); return boxes.every((x) => x.scrollHeight <= x.clientHeight + 1 && x.scrollWidth <= x.clientWidth + 1); };
        if (name === '--ask') e.classList.remove('is-tight'); while (a < b) { const m = Math.ceil((a + b) / 2); if (ok(m)) a = m; else b = m - 1; } if (!ok(a) && name === '--ask') e.classList.add('is-tight');
        return a;
      };
      const most = q.options.length ? fit('--ask', q.ask.length > 70 && wide ? Math.min(sp.ask1, sp.u * 6.2) : sp.ask1, 15, [ask]) : sp.ask1; fit('--ans', Math.min(sp.ans1, most * 1.02), 14, all);
      const told = e.querySelector<HTMLElement>('.mini-quiz-note'); if (told) fit('--note', Math.max(16, sp.u * (wide ? 3.7 : 2.1)), 14, [told]);
    };
    size(); void document.fonts?.ready.then(size); const t = window.setTimeout(size, 400); return () => { off = true; window.clearTimeout(t); };
  }, [look]); // eslint-disable-line react-hooks/exhaustive-deps

  const helps = own ? [] : helpsFor(c, aloud && !mateOf(c.people, c.me)), pile = own ? teacherPile(c.play) : pileOf(c.play), asked = askedOf(c.game.game, q.it, q.ask, closet?.look ?? null);
  const use = (h: Help) => { if (!on || helpUsed(c.play, h)) return; reply('help:' + h); if (h === 'ask') { setCounting(true); say('Ask the class. Count the hands for each answer.'); window.setTimeout(() => panel.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true })); } };
  const done = () => { setCounting(false); if (counted) say('Hands: ' + q.options.map((_, i) => `${LETTERS[i]}, ${hands[i]}`).join('. ') + '.'); first(); };
  const place = (r: { x: number; y: number; w: number; h: number }): CSSProperties => ({ left: r.x, top: r.y, width: r.w, height: r.h });
  // A message while they still choose stands at the foot of the question on a phone, so the helps stay where they are.
  const hint = !p.coins && !c.ended && !counting && !!note && !wide, foot = 38, askAt = hint ? { ...sp.ask, h: sp.ask.h - foot } : sp.ask, noteAt = hint ? { ...sp.ask, y: sp.ask.y + sp.ask.h - foot + 4, h: foot - 4 } : sp.note;
  const got = own ? c.play.tv?.at(-1) === '2' : q.got, plays = p.coins && got && c.ended && !p.rise && !plain ? pile.pile / 2 : pile.pile;
  return (
    <div ref={root} data-icons={sp.icons || undefined} className={'mini-quiz tp' + (p.rise ? ' is-risen' : '') + (p.open ? ' is-open' : '') + (counting ? ' is-counting' : '') + (c.ended ? (q.got ? ' is-got' : ' is-missed') : held !== undefined ? ' is-held' : '')} style={{ '--row': Math.round((sp.answers.h - 10) / (sp.cols === 1 ? Math.max(3, q.options.length) : sp.cols === 4 ? 1 : 2)) + 'px', '--pic': (!wide ? Math.round(askAt.h * 0.56) : askAt.h - 6) + 'px' } as CSSProperties}>
      {sp.ground.map((b, i) => <span key={i} className="tp-ground" style={place(b)} aria-hidden="true" />)}
      <section className="tp-words" aria-label="Question and answers">
        <div className={'mini-quiz-ask' + (asked?.pic ? ' has-pic' : '')} style={place(askAt)}><div>{asked ? <Dressed text={q.ask} d={asked} plain={<span>{gaps(q.ask)}</span>} pale={closet?.pale} onLook={onLook} /> : gaps(q.ask)}</div></div>
        <div className="mini-quiz-answers" role="group" aria-label="Answers" data-cols={sp.cols} style={place(sp.answers)}>
          {q.options.map((o, i) => {
            const gone = q.gone.includes(o.w), right = c.ended && o.w === q.right, bad = c.ended && o.w === q.wrong, off = !on || gone || counting, by = votes.filter((v) => v.c === 'a:' + o.w);
            return (
              <button key={i} type="button" data-point={'a' + i} data-key={counting ? undefined : `${i + 1} ${LETTERS[i].toLowerCase()}`} aria-disabled={off || undefined} className={(held !== undefined ? (o.w === held ? 'is-chosen' : gone ? 'is-gone' : 'is-waiting') : right ? 'is-right' : bad ? 'is-wrong' : c.ended ? 'is-rest' : gone ? 'is-gone' : '') + (by.length ? ' has-votes' : '') + (o.p ? ' has-pic' : '')}
                aria-label={`${LETTERS[i]}. ${o.w}${right ? '. This is the right answer' : bad ? '. Not right' : gone ? '. Taken away' : counted ? `. Hands: ${hands[i]}` : ''}`} onClick={() => { if (!off) reply('a:' + o.w); }}>
                <i className="mini-quiz-chip" aria-hidden="true">{right ? <Mark ok /> : bad ? <Mark /> : LETTERS[i].toLowerCase()}</i>
                <span className="mini-quiz-word"><span><Worn text={o.w} side="w" given={{ pic: o.p }} /></span></span>
                {counted && !counting && <span className="mini-quiz-hands" aria-hidden="true"><Hand />{hands[i]}</span>}
                {by.length > 0 && <span className="mini-votes">{by.map((v) => <i key={v.id}>{v.name}</i>)}</span>}
              </button>
            );
          })}
        </div>
        {counting && <div ref={panel} className="tp-count" role="group" aria-label="Hands for each answer" data-cols={sp.cols} style={place(sp.answers)} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); done(); } }}>
          {q.options.map((o, i) => <span key={i}>{!q.gone.includes(o.w) && <>
            <button type="button" data-point={'less' + i} aria-label={`One hand fewer for ${LETTERS[i]}`} aria-disabled={!hands[i] || undefined} onClick={() => { if (hands[i]) reply(`hands:${i}:${hands[i] - 1}`); }}>−</button><b>{hands[i]}</b>
            <button type="button" data-point={'more' + i} data-key={`${i + 1} ${LETTERS[i].toLowerCase()}`} aria-label={`One more hand for ${LETTERS[i]}. Now ${hands[i]}`} onClick={() => reply(`hands:${i}:${hands[i] + 1}`)}>+</button></>}</span>)}
        </div>}
      </section>
      {!p.open && <p className="mini-quiz-note" data-hint={hint || undefined} style={place(noteAt)} data-how={c.ended ? (got ? 'got' : 'missed') : undefined}><span>{c.ended && <Mark ok={got} />}{counting ? 'Count the hands for each answer.' : note}</span></p>}
      {sp.keep && !p.open && <KeepCoins c={c} style={place(sp.keep)} on={on && !(own && votes.length > 0)} keep={() => { reply('keep'); first(); }} pile={plays} />}
      {!c.ended && !p.coins && <div className="mini-quiz-helps" role="group" aria-label="Helps" style={place(sp.helps)}>
        {counting ? <button type="button" className="tp-done" data-point="counted" onClick={done}>Done</button> : helps.map((h) => <button key={h.k} type="button" data-point={'help-' + h.k} data-help={h.k} aria-disabled={h.used || !on || undefined} className={h.used ? 'is-used' : ''} aria-label={h.name + (h.used ? ', used' : '')} onClick={() => use(h.k)}>{h.k === 'ask' ? <Hand /> : h.k === 'clue' ? <Bulb /> : null}{h.name}</button>)}
      </div>}
      {sp.pips && !(note && !wide) && <Pips c={c} style={place(sp.pips)} />}
      {p.open && <p className="tp-told" style={place(sp.told)}><span>{note}</span></p>}
      {plain && !p.open && <PrizeLine c={c} style={place(sp.stand ?? sp.climb)} />}
    </div>
  );
}
/** The one decision of Double or nothing. With only the first coins there is nothing to keep, so they are named there. */
function KeepCoins({ c, style, on, keep, pile }: { c: Ctx; style: CSSProperties; on: boolean; keep: () => void; pile: number }) {
  if (!mayKeep(c.game) || pile <= FIRST) return <p className="tp-first" style={style}><span>Your pile: {full(pile)}</span></p>;
  return <button type="button" className="tp-keep" style={style} data-point="keep" data-key="k" aria-keyshortcuts="K" aria-disabled={!on || undefined} onClick={() => { if (on) keep(); }}>Keep {full(pile)} coins</button>;
}
/** How many questions are left in Double or nothing. */
function Pips({ c, style }: { c: Ctx; style: CSSProperties }) {
  const all = linesOf(c.game, c.play).length, done = Object.values(c.play.a).filter((m) => m.r).length;
  return <div className="tp-pips" style={style}><span>{all - done} to go</span><i aria-hidden="true">{Array.from({ length: all }, (_, i) => <b key={i} className={i < done ? 'is-done' : i === done && !c.ended ? 'is-now' : ''} />)}</i></div>;
}
/** How far they are, in words, where nothing is drawn. */
function PrizeLine({ c, style }: { c: Ctx; style: CSSProperties }) {
  if (c.game.game === 'double') { const p = pileOf(c.play); return <div className="mini-quiz-line" style={style}><p><Coin />{full(p.pile)}</p><p className="is-next">Next: {full(p.pile * 2)}</p></div>; }
  const n = climbOf(c.game, c.play), at = stepOf(c), safe = safeFor(n.steps);
  return <div className="mini-quiz-line" style={style}><ol aria-label="Prizes">{prizesFor(n.steps).map((p, i) => <li key={p} className={i < n.done ? 'is-done' : i === at ? 'is-now' : ''} aria-current={i === at ? 'step' : undefined}>{full(p)}{safe.includes(i) && <><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l3 6.5 7 .9-5.1 4.9 1.3 7L12 17.9l-6.2 3.4 1.3-7L2 9.4l7-.9z" /></svg><b className="mini-said">, safe</b></>}</li>)}</ol></div>;
}
const Mark = ({ ok }: { ok?: boolean }) => <svg className="mini-quiz-mark" viewBox="0 0 24 24" aria-hidden="true"><path d={ok ? 'M4.5 12.5l5 5L19.500 7' : 'M6 6l12 12M18 6L6 18'} /></svg>;
const Bulb = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.500 18h5M10.500 21h3M8.500 14.500a6 6 0 1 1 7 0c-.6.5-1 1.200-1 2h-5c0-.8-.4-1.500-1-2z" /></svg>;
const Hand = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 12V5.5a1.5 1.5 0 0 1 3 0V11V3.5a1.5 1.5 0 0 1 3 0V11V5a1.5 1.5 0 0 1 3 0v8.5c0 4.5-2.5 7.5-6 7.5-3 0-4.5-1.5-6-4.5L3.5 13a1.6 1.6 0 0 1 2.7-1.5z" /></svg>;
export const Coin = () => <svg className="mini-coin" width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="8" fill="#f2b632" /><circle cx="9" cy="9" r="5.2" fill="none" stroke="#9c6209" strokeWidth="1.6" /></svg>;
