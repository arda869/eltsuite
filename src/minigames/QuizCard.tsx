import { useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { askedOf } from './dress';
import type { Ctx } from './kinds';
import { noteOf } from './prizeKinds';
import { breathOf, choicesNow, climbOf, FIRST, full, handsOf, helpsFor, helpUsed, mayKeep, pileOf, prizesFor, quizNow, safeFor, stepOf, type Help } from './prizeRules';
import { CLIMB } from './prizeScene';
import type { Shape } from './shape';
import type { Sound } from './sound';
import { Dressed, MiniCloset, Worn } from './Worn';
import './quiz-card.css';

// Top prize and Double or nothing: the question and its answers, on one card that is read first, whatever is drawn round it. It is
// the same card with the drawn scene, without it (PlainGame), and in every size. The helps, the hands of a class and “Keep the
// money” are smaller, and stand beside the scene or under the answers. Everything here is a real button with a name of its own
// (data-point), so a key, a screen reader and somebody else's pointer all find the same thing.

const LETTERS = 'ABCD';
type Props = {
  ctx: Ctx; shape: Shape; running: boolean; /** Nothing is drawn: the prizes stand here in words. */ plain: boolean; /** There are people to ask. */ aloud: boolean;
  reply: (v: string) => void; sound: (n: Sound) => void; /** The note of a step they have climbed to. */ note: (step: number) => void; say: (words: string) => void; onLook: (url: string, alt: string) => void;
};
/** The marks the words of a question make: a line for what is left out. */
const gaps = (t: string) => t.split(/_{2,}|…(?=$|[\s.,?!;:’”)])|\.{3,}/).flatMap((x, i) => (i ? [<span key={i} className="mini-gap"><b className="mini-said">gap</b></span>, x] : [x]));

export function QuizCard({ ctx: c, shape, running, plain, aloud, reply, sound, note: ring, say, onLook }: Props) {
  const q = quizNow(c), closet = useContext(MiniCloset), card = shape.card!, note = noteOf(c), bits = q.k.s ?? 0, tall = shape.how === 'tall', tallness = card.h - (tall ? 60 : 0), votes = choicesNow(c), hands = handsOf(q.k, q.options.length), counted = hands.some(Boolean);
  const [counting, setCounting] = useState(false), root = useRef<HTMLDivElement>(null), panel = useRef<HTMLDivElement>(null);
  const held = c.held, on = running && !c.ended && held === undefined, rows = tall ? q.options.length : Math.ceil(q.options.length / 2), high = Math.floor(Math.max(44, Math.min(tall ? 76 : 116, (tallness * (tall ? 0.52 : 0.46)) / Math.max(rows, 2))));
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
  const look = [q.i, c.from, q.ask, q.options.map((o) => o.w).join('|'), card.w, card.h, high, note ? 1 : 0, counted, votes.length].join();
  useLayoutEffect(() => {
    const e = root.current; if (!e) return; let off = false;
    const size = () => {
      if (off) return; const ask = e.querySelector<HTMLElement>('.mini-quiz-ask')!, all = [...e.querySelectorAll<HTMLElement>('.mini-quiz-word')];
      const fit = (name: string, most: number, least: number, boxes: HTMLElement[]) => {
        let a = least, b = Math.max(least, Math.floor(most)); const ok = (n: number) => { e.style.setProperty(name, n + 'px'); return boxes.every((x) => x.scrollHeight <= x.clientHeight + 1 && x.scrollWidth <= x.clientWidth + 1); };
        if (name === '--ask') e.classList.remove('is-tight'); while (a < b) { const m = Math.ceil((a + b) / 2); if (ok(m)) a = m; else b = m - 1; } if (!ok(a) && name === '--ask') e.classList.add('is-tight');
        return a;
      };
      const asked = fit('--ask', Math.min(tallness * (tall ? 0.085 : 0.15), card.w * (tall ? 0.095 : 0.075), 76), 15, [ask]);
      // An answer is never larger than its question.
      fit('--ans', Math.min(high * 0.46, asked, 52), 13, all);
    };
    size(); void document.fonts?.ready.then(size); const t = window.setTimeout(size, 400); return () => { off = true; window.clearTimeout(t); };
  }, [look]); // eslint-disable-line react-hooks/exhaustive-deps

  const helps = helpsFor(c, aloud), pile = pileOf(c.play), keeps = mayKeep(c.game) && pile.pile > FIRST, asked = askedOf(c.game.game, q.it, q.ask, closet?.look ?? null);
  const use = (h: Help) => { if (!on || helpUsed(c.play, h)) return; reply('help:' + h); if (h === 'ask') { setCounting(true); say('Ask the class. Count the hands for each answer.'); window.setTimeout(() => panel.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true })); } };
  const done = () => { setCounting(false); if (counted) say('Hands: ' + q.options.map((_, i) => `${LETTERS[i]}, ${hands[i]}`).join('. ') + '.'); first(); };
  const place = (r: { x: number; y: number; w: number; h: number }): CSSProperties => ({ left: r.x, top: r.y, width: r.w, height: r.h });
  return (
    <div ref={root} className={'mini-quiz' + (c.ended ? (q.got ? ' is-got' : ' is-missed') : held !== undefined ? ' is-held' : '')} style={{ '--row': high + 'px', '--pic': Math.round(Math.max(56, tallness * (tall ? 0.2 : 0.26))) + 'px' } as CSSProperties}>
      <section className="mini-quiz-card" style={place(card)} aria-label="Question and answers">
        <div className={'mini-quiz-ask' + (asked?.pic ? ' has-pic' : '')} data-long={q.ask.length > 70 || undefined}><div>{asked ? <Dressed text={q.ask} d={asked} plain={<span>{gaps(q.ask)}</span>} pale={closet?.pale} onLook={onLook} /> : gaps(q.ask)}</div></div>
        <p className="mini-quiz-note" data-how={c.ended ? (q.got ? 'got' : 'missed') : undefined}>{c.ended && <Mark ok={q.got} />}<span>{counting && shape.how === 'tall' ? 'Put your hands up. Count them for each answer.' : note}</span></p>
        <div className="mini-quiz-answers" role="group" aria-label="Answers" data-cols={tall ? 1 : 2}>
          {q.options.map((o, i) => {
            const gone = q.gone.includes(o.w), right = c.ended && o.w === q.right, bad = c.ended && o.w === q.wrong, off = !on || gone || counting, by = votes.filter((v) => v.c === 'a:' + o.w);
            return (
              <button key={i} type="button" data-point={'a' + i} data-key={counting ? undefined : `${i + 1} ${LETTERS[i].toLowerCase()}`} aria-disabled={off || undefined} className={(held !== undefined ? (o.w === held ? 'is-chosen' : gone ? 'is-gone' : 'is-waiting') : right ? 'is-right' : bad ? 'is-wrong' : c.ended ? 'is-rest' : gone ? 'is-gone' : '') + (by.length ? ' has-votes' : '')}
                aria-label={`${LETTERS[i]}. ${o.w}${right ? '. This is the right answer' : bad ? '. Not right' : gone ? '. Taken away' : counted ? `. Hands: ${hands[i]}` : ''}`} onClick={() => { if (!off) reply('a:' + o.w); }}>
                <i className="mini-quiz-chip" aria-hidden="true">{right ? <Mark ok /> : bad ? <Mark /> : LETTERS[i].toLowerCase()}</i>
                <span className="mini-quiz-word"><span><Worn text={o.w} side="w" given={{ pic: o.p }} /></span></span>
                {counted && !counting && <span className="mini-quiz-hands" aria-hidden="true"><Hand />{hands[i]}</span>}
                {by.length > 0 && <span className="mini-votes">{by.map((v) => <i key={v.id}>{v.name}</i>)}</span>}
              </button>
            );
          })}
        </div>
      </section>
      {shape.how === 'side' && <span className="mini-quiz-foot" style={place(shape.helps!)} aria-hidden="true" />}
      {(helps.length > 0 || keeps) && !counting && <div className="mini-quiz-helps" role="group" aria-label={helps.length ? 'Helps' : 'Your coins'} style={shape.helps && place(shape.helps)}>
        {helps.map((h) => <button key={h.k} type="button" data-point={'help-' + h.k} data-help={h.k} aria-disabled={h.used || !on || undefined} className={h.used ? 'is-used' : ''} aria-label={h.name + (h.used ? ', used' : '')} onClick={() => use(h.k)}>{h.name}</button>)}
        {keeps && <button type="button" data-point="keep" data-help="keep" aria-disabled={!on || undefined} aria-label={`Keep the money: ${full(pile.pile)} coins`} onClick={() => { if (on) { reply('keep'); first(); } }}><Coin />Keep the money</button>}
      </div>}
      {counting && <div ref={panel} className="mini-quiz-count" role="group" aria-label="Hands for each answer" style={place(shape.scene!)} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); done(); } }}>
        <p>Hands up for each answer</p>
        <ul>{q.options.map((o, i) => q.gone.includes(o.w) ? null : <li key={i}><b><i className="mini-quiz-chip" aria-hidden="true">{LETTERS[i].toLowerCase()}</i><span>{hands[i]}</span></b>
          <button type="button" data-point={'less' + i} aria-label={`One hand fewer for ${LETTERS[i]}`} aria-disabled={!hands[i] || undefined} onClick={() => { if (hands[i]) reply(`hands:${i}:${hands[i] - 1}`); }}>−</button>
          <button type="button" data-point={'more' + i} data-key={`${i + 1} ${LETTERS[i].toLowerCase()}`} aria-label={`One more hand for ${LETTERS[i]}. Now ${hands[i]}`} onClick={() => reply(`hands:${i}:${hands[i] + 1}`)}>+</button></li>)}</ul>
        <button type="button" className="mini-go" data-point="counted" onClick={done}>Done</button>
      </div>}
      {plain && !counting && <PrizeLine c={c} style={place(shape.scene!)} />}
    </div>
  );
}
/** How far they are, in words, where nothing is drawn. */
function PrizeLine({ c, style }: { c: Ctx; style: CSSProperties }) {
  if (c.game.game === 'double') { const p = pileOf(c.play); return <div className="mini-quiz-line" style={style}><p><Coin />{full(p.pile)}</p><p className="is-next">Next: {full(p.pile * 2)}</p></div>; }
  const n = climbOf(c.game, c.play), at = stepOf(c), safe = safeFor(n.steps);
  return <div className="mini-quiz-line" style={style}><ol aria-label="Prizes">{prizesFor(n.steps).map((p, i) => <li key={p} className={i < n.done ? 'is-done' : i === at ? 'is-now' : ''} aria-current={i === at ? 'step' : undefined}>{full(p)}{safe.includes(i) && <><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l3 6.5 7 .9-5.1 4.9 1.3 7L12 17.9l-6.2 3.4 1.3-7L2 9.4l7-.9z" /></svg><b className="mini-said">, safe</b></>}</li>)}</ol></div>;
}
const Mark = ({ ok }: { ok?: boolean }) => <svg className="mini-quiz-mark" viewBox="0 0 24 24" aria-hidden="true"><path d={ok ? 'M4.5 12.5l5 5L19.500 7' : 'M6 6l12 12M18 6L6 18'} /></svg>;
const Hand = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 12V5.5a1.5 1.5 0 0 1 3 0V11V3.5a1.5 1.5 0 0 1 3 0V11V5a1.5 1.5 0 0 1 3 0v8.5c0 4.5-2.5 7.5-6 7.5-3 0-4.5-1.5-6-4.5L3.5 13a1.6 1.6 0 0 1 2.7-1.5z" /></svg>;
export const Coin = () => <svg className="mini-coin" width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="8" fill="#f2b632" /><circle cx="9" cy="9" r="5.2" fill="none" stroke="#9c6209" strokeWidth="1.6" /></svg>;
