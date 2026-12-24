// A gap with one line for each letter: “_” for each hidden letter, with the spaces and signs of the answer as they are.
export function makePattern(answer: string, firstLetter: boolean) {
  let start = true;
  return Array.from(answer.trim())
    .map((ch) => {
      const letter = /[\p{L}\p{N}]/u.test(ch);
      const out = letter ? (firstLetter && start ? ch : '_') : ch;
      start = !letter && !/['’-]/.test(ch) ? true : letter ? false : start;
      return out;
    })
    .join('');
}
