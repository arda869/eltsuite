// How a learner's name is matched, for signing in (join.js) and for a name already in the class (LearnersTab).
const normalName = value => String(value ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en');
/** A name as people and phones write it: any apostrophe or dash, capitals (also I, İ and ı) and spaces. */
export const looseName = value => normalName(String(value ?? '').replace(/\u00b4/g, "'")).replace(/i\u0307|\u0131/g, 'i').replace(/\s*[\u0027\u0060\u02b9\u02bb\u02bc\u2018\u2019\u201b\u2032\uff07]\s*/g, "'").replace(/\s*[-\u2010-\u2015\u2212]\s*/g, '-');
/** The same without accents, for a keyboard that hasn't got them. */
export const plainName = value => looseName(value).normalize('NFD').replace(/\p{M}+/gu, '').replace(/[øłđßæœ]/g, letter => ({ ø: 'o', ł: 'l', đ: 'd', ß: 'ss', æ: 'ae', œ: 'oe' })[letter]);
// A nickname in brackets, as teachers write one: “Elif Yıldız (Elfy)”. The name without it works, and so does the nickname, alone or with the rest.
const BRACKETS = /[([\uff08]([^()[\]\uff08\uff09]*)[)\]\uff09]/g;
function otherNames(name) {
  const inside = [...String(name ?? '').matchAll(BRACKETS)].map(m => m[1]).filter(x => x.trim());
  if (!inside.length) return [];
  const full = String(name).replace(BRACKETS, ' ').trim(), family = full.split(/\s+/).slice(1).join(' ');
  return [full, ...inside, ...(family ? inside.map(x => `${x} ${family}`) : [])].map(plainName).filter(Boolean);
}
/** The one learner with this name: written the same, else the only one it could be, else the only one with this name or nickname beside
 *  the other. Never a guess between two. */
export function learnerNamed(roster, name) {
  for (const as of [normalName, looseName, plainName]) {
    const found = roster.filter(entry => as(entry.name) === as(name));
    if (found.length) return found.length === 1 ? found[0] : null;
  }
  const typed = plainName(name), also = typed ? roster.filter(entry => otherNames(entry.name).includes(typed)) : [];
  return also.length === 1 ? also[0] : null;
}
