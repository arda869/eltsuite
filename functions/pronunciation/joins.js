// What happens where one word meets the next when people speak: sounds that go, change or run together. Careful speech and
// connected speech are both usual, so none of this is ever a mistake, and it is only ever described to teachers.
// Sounds are named as in rules.js. `next` and `before` are the sounds on the other side of the place where the words meet.
const VOWEL = new Set(['iy', 'ih', 'uh', 'uw', 'eh', 'ax', 'er', 'ao', 'ae', 'ah', 'aa', 'ey', 'ay', 'oy', 'ow', 'aw']);
export const isVowel = s => VOWEL.has(s);
const STOPS = new Set(['p', 'b', 't', 'd', 'k', 'g']), LIPS = ['p', 'b', 'm'], BACK = ['k', 'g'];

/** Whether the last sound of a word often isn't there: “first ticket”, “big glass”, “that book”. */
export function mayGo(sound, before, next) {
  if (!next) return false;
  if (sound === next) return true;
  if (isVowel(next)) return false;
  return STOPS.has(sound) || ((sound === 't' || sound === 'd') && !!before && !isVowel(before));
}
/** What the last sound of a word can turn into before the next one: “ten people” with m, “did you” with j as in June. */
export function mayBecome(sound, next) {
  const lips = LIPS.includes(next), back = BACK.includes(next);
  if (sound === 'n') return lips ? ['m'] : back ? ['ng'] : [];
  if (sound === 't') return lips ? ['p'] : back ? ['k'] : next === 'y' ? ['ch'] : [];
  if (sound === 'd') return lips ? ['b', 'p'] : back ? ['g', 'k'] : next === 'y' ? ['jh'] : [];
  if (sound === 's') return ['sh', 'ch', 'y'].includes(next) ? ['sh'] : [];
  if (sound === 'z') return ['sh', 'ch', 'jh', 'y'].includes(next) ? ['zh', 'sh'] : [];
  return [];
}
/** What the first sound of a word can turn into after the last sound of the one before: “in the”, “did you”. '' is no sound. */
export function mayStart(sound, before) {
  if (!before) return [];
  const out = sound === before ? [''] : [];
  if (sound === 'dh' && ['n', 'l', 's', 'z', 't', 'd'].includes(before)) out.push(before);
  if (sound === 'y' && ['t', 'ch'].includes(before)) out.push('ch', '');
  if (sound === 'y' && ['d', 'jh'].includes(before)) out.push('jh', '');
  return out;
}
