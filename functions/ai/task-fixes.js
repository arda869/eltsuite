// Small corrections in a task, each on its own, so a teacher can keep some and leave others. Plain code shared by the
// server job (task-help.js) and the page that shows them (src/ai/inPlace). Nothing here needs Node.

/** The task with these corrections in it. One whose words aren't there any more is passed over. */
export function applyFixes(task, fixes) {
  const next = structuredClone({ title: task.title, instructions: task.instructions, content: task.content });
  for (const fix of fixes) {
    const steps = fix.path.split('/');
    let at = next;
    for (const step of steps.slice(0, -1)) { if (!at || typeof at !== 'object' || !Object.hasOwn(at, step)) { at = null; break; } at = at[step]; }
    const words = at?.[steps.at(-1)], from = typeof words === 'string' ? placeOf(words, fix.find) : -1;
    if (from >= 0) at[steps.at(-1)] = words.slice(0, from) + fix.put + words.slice(from + fix.find.length);
  }
  return next;
}
const letter = c => !!c && /[\p{L}\p{N}]/u.test(c);
/** Where the words stand as words of their own, not as part of a longer one. */
export function placeOf(words, find) {
  for (let from = words.indexOf(find); from >= 0; from = words.indexOf(find, from + 1))
    if (!(letter(find[0]) && letter(words[from - 1])) && !(letter(find.at(-1)) && letter(words[from + find.length]))) return from;
  return -1;
}
