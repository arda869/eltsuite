// Short and long forms in a gap: “They’ve” is as right as “They have”. What they can mean is decided from the words of the
// sentence round the gap, so ’s is “is” or “has” only where it can be: “she’s been” is never “she is been”, and “Yes, I’m.”
// is never “Yes, I am.” A teacher who tests exactly this turns it off for the task (`exact` on its gaps).

/** The words of the sentence before and after a gap. HOLE: something else than words is there, another gap perhaps. */
export type Around = { b: string; a: string };
export const HOLE = '\ufffc';

const set = (s: string) => new Set(s.split(' '));
// Never a name or a thing, whose ’s may be its owner’s (“Tom’s book”).
const PRONOUN = set('i you he she it we they that there here this who what where when why how everyone everybody someone somebody anyone anybody no-one nobody everything something anything nothing one');
const SMALL = set('not just already never ever always also still only really now recently finally probably so very too often usually');
const PERFECT = set('just already never ever always recently finally');
const VERY = set('so very too'); // what follows is what somebody is, not what they have done
const PARTICIPLE = set('been got had gone done seen made taken given known said told thought bought brought caught taught found lost left kept felt met paid sent spent built heard held read written spoken broken chosen driven eaten fallen forgotten flown frozen grown hidden ridden risen shown stolen swum sung sunk drunk begun rung run come become won worn torn born drawn thrown blown put cut set hit let hurt shut cost quit spread slept swept wept dreamt learnt burnt spelt spilt understood stood sat sold shaken woken beaten bitten led fed fought forgiven laid lain lent lit proven shot stuck struck sworn swung bent bet bound dealt dug hung');
const EITHER = set('put cut set hit let hurt shut cost quit spread read come become run bet'); // the same as the verb itself
const NOT_ED = set('need feed speed succeed proceed exceed bleed breed seed weed red bed');
const MAIN = set('a an the to no some any my your his her its our their this that these those');
const participle = (w: string) => PARTICIPLE.has(w) || (/..ed$/.test(w) && !NOT_ED.has(w));

const SUFFIX = /^(.*[^'])?'(m|re|ve|ll|d|s)$/i, LONE = /^('(m|re|ve|ll|d|s)|n't)$/i;
const NOT: Record<string, string> = { ca: 'can', wo: 'will', sha: 'shall', ai: '' };
/** Whether an answer could be written the other way at all. */
export const hasForms = (answers: string[]) => answers.some((a) => /[’'‘`]|\b(am|is|are|have|has|had|will|shall|would|not|cannot|us)\b/i.test(a));

/** Every way to write these words that means the same. `typed`: what the learner wrote, whose ’s may be anything it can be;
 *  a key's is opened only where it can be one thing. */
function ways(text: string, typed: boolean): Set<string> {
  const tokens: string[] = [];
  for (const t of text.split(/\s+/).filter(Boolean)) if (LONE.test(t.replace(/[.,!?;:]+$/, '')) && tokens.length && tokens.at(-1) !== HOLE) tokens[tokens.length - 1] += t; else tokens.push(t);
  const each = tokens.map((token, i): string[] => {
    const [, word, stop] = /^(.*?)([.,!?;:]*)$/.exec(token)!, low = word.toLowerCase(), out = (list: string[]) => [token, ...list.map((x) => x + stop)];
    if (low === 'cannot') return out([word.slice(0, 3) + ' not']);
    const no = /^(.+)n't$/i.exec(word);
    if (no) {
      const was = no[1].toLowerCase(), to = NOT[was] ?? no[1];
      return to ? out([(no[1][0] === was[0] ? to : to[0].toUpperCase() + to.slice(1)) + ' not']) : [token];
    }
    const m = SUFFIX.exec(word);
    if (!m?.[1]) return [token];
    const stem = m[1], is = stem.toLowerCase(), kind = m[2].toLowerCase(), as = (...w: string[]) => out(w.map((x) => `${stem} ${x}`));
    if (kind === 's' && is === 'let') return out([`${stem} us`]);
    // What follows: '' at the end of the sentence or its part, null where that isn't known.
    if (stop || i === tokens.length - 1) return [token];
    let next: string | null = '', perfect = false, very = false;
    for (let j = i + 1; j < tokens.length; j++) {
      const w = tokens[j].toLowerCase(), bare = w.replace(/[.,!?;:]+$/, '');
      if (w === HOLE) { next = null; break; }
      if (!SMALL.has(bare)) { next = bare; break; }
      perfect ||= PERFECT.has(bare); very ||= VERY.has(bare);
      if (bare !== w) break;
    }
    const sure = next !== null && next !== '';
    if (kind === 'm') return is === 'i' ? as('am') : [token];
    if (kind === 're') return as('are');
    if (kind === 'll') return typed && (is === 'i' || is === 'we') ? as('will', 'shall') : as('will');
    if (kind === 've') return !sure || participle(next!) ? as('have') : [token];
    if (kind === 's') {
      if (!typed && !PRONOUN.has(is)) return [token];
      if (!sure) return typed ? as('is', 'has') : [token];
      if (next === 'been' || next === 'got' || next === 'had') return as('has');
      if (!very && participle(next!)) return perfect ? as('has') : typed ? as('is', 'has') : [token];
      return as('is');
    }
    if (!sure) return typed ? as('had', 'would') : [token];
    if (next === 'better') return as('had');
    if (EITHER.has(next!)) return typed ? as('had', 'would') : [token];
    return participle(next!) ? as('had') : MAIN.has(next!) ? [token] : as('would');
  });
  let all = [''];
  for (const list of each) { all = all.flatMap((a) => list.map((w) => (a ? `${a} ${w}` : w))); if (all.length > 400) return new Set(); }
  return new Set(all);
}

/** Whether what was typed is the answer, one of them in its short form and the other in its long one. Both as the marking
 *  reads them (`normalise`), with the same words round them. */
export function sameForms(answer: string, typed: string, { b, a }: Around): boolean {
  if (!answer || !typed) return false;
  const whole = (x: string) => `${b} ${x} ${a}`.trim(), mine = ways(whole(typed), true);
  return [...ways(whole(answer), false)].some((x) => mine.has(x));
}
