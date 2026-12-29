// A list of names pasted into one box. One name on each line is taken as it is. Names in one line (commas,
// semicolons, the columns of a spreadsheet) or with numbers before them are only a guess: the teacher is asked
// first, because “Smith, Anna” is one person. Used by the Learners page.

export type NameList = {
  /** Each line as one name, as it has always been read. */
  lines: string[];
  /** One name for each learner, when the lines seem to hold more than that; otherwise nothing to ask. */
  split: string[] | null;
};

const NUMBER = /^\s*(?:\(?\d{1,3}[.)]\s*(?=\D)|[-–•*·]\s+)/;
const tidy = (s: string) => s.replace(/\s+/g, ' ').trim();

// Cuts at `mark` where it isn't inside brackets: “Mia (Year 3, B)” is one name.
function cut(line: string, mark: string) {
  const out = [''];
  let deep = 0;
  for (const ch of line) {
    if (ch === '(') deep++;
    if (ch === ')') deep = Math.max(0, deep - 1);
    if (ch === mark && !deep) out.push(''); else out[out.length - 1] += ch;
  }
  return out;
}

function namesIn(line: string): string[] {
  // “1. Mia 2. Leo 3. Ana”, all in one line.
  const numbered = line.trim().split(/(?:^|\s)\(?\d{1,3}[.)]\s*(?=\D)/);
  // The strongest mark cuts the line and the others stay: “Smith, Anna; Jones, Bob” is two people.
  const mark = ['\t', ';', '，', '、', ','].find((m) => cut(line, m).length > 1);
  const parts = numbered.length > 2 ? numbered.map((x) => x.replace(/[,;]\s*$/, '')) : mark ? cut(line.replace(NUMBER, ''), mark) : [line.replace(NUMBER, '')];
  // A column of numbers beside the names is not a learner.
  return parts.map((x) => tidy(x.replace(NUMBER, ''))).filter((x) => x && !/^\d+$/.test(x));
}

export function readNames(text: string): NameList {
  // A comma or semicolon at the end of a line is never part of a name.
  const rows = text.split(/\r?\n/).map((l) => l.replace(/[\s,;]+$/, '')).filter((l) => l.trim());
  const lines = rows.map(tidy), split = rows.flatMap(namesIn);
  return { lines, split: split.length && split.join('\n') !== lines.join('\n') ? split : null };
}
