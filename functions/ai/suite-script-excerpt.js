// Fix with AI sends only the lines with problems, with a little context, never the whole script.
// Pure code: the server, the browser and the test stand-ins all use it.

export const EXCERPT_CONTEXT = 2;
export const EXCERPT_MAX_SEGMENTS = 12;
export const EXCERPT_MAX_LINES = 80;
const MAX_SEGMENT_CHARS = 8000;
const COMMAND_REACH = 6;

const references = text => [...text.matchAll(/ELTSUITE-\d{4}-\d{4}-\d{4}-\d{4}/g)].map(match => match[0]).sort();
const balance = line => {
  let depth = 0, quoted = false;
  for (let index = 0; index < line.length; index++) {
    const char = line[index];
    if (quoted) { if (char === '\\') index++; else if (char === '"') quoted = false; continue; }
    if (char === '"') quoted = true;
    else if (char === '(' || char === '[' || char === '{') depth++;
    else if (char === ')' || char === ']' || char === '}') depth--;
  }
  return depth;
};

/** Line numbers (1-based) named by “Line N: …” problems. Problems without a line are left out. */
export function problemLines(problems) {
  const lines = new Set();
  for (const problem of problems ?? []) {
    const match = typeof problem === 'string' && problem.match(/^Line (\d+):/);
    if (match) lines.add(Number(match[1]));
  }
  return [...lines].sort((a, b) => a - b);
}

/**
 * The parts of the script around each problem line: two lines either side, and the rest of a command
 * that runs on past its line. Line 1 (the SuiteScript v1 header) is never included.
 */
export function suiteScriptExcerpt(source, problems, { context = EXCERPT_CONTEXT } = {}) {
  const lines = String(source).split('\n');
  const last = lines.length;
  const ranges = [];
  for (const line of problemLines(problems)) {
    if (line < 1 || line > last) continue;
    let from = Math.max(2, line - context), to = Math.min(last, Math.max(line, 2) + context);
    let depth = 0;
    for (let at = Math.max(line, 2); at <= Math.min(last, line + COMMAND_REACH); at++) {
      if (at > line && (/^\s*@/.test(lines[at - 1]) || !lines[at - 1].trim())) break;
      depth += balance(lines[at - 1]);
      if (at > to) to = at;
      if (depth <= 0) break;
    }
    if (from > to) continue;
    const previous = ranges.at(-1);
    if (previous && from <= previous.to + 1) previous.to = Math.max(previous.to, to);
    else ranges.push({ from, to });
  }
  const segments = [];
  let total = 0;
  for (const range of ranges) {
    if (segments.length >= EXCERPT_MAX_SEGMENTS) break;
    const to = Math.min(range.to, range.from + (EXCERPT_MAX_LINES - total) - 1);
    if (to < range.from) break;
    const text = lines.slice(range.from - 1, to).join('\n');
    if (text.length > MAX_SEGMENT_CHARS) continue;
    segments.push({ id: `s${segments.length + 1}`, from: range.from, to, text });
    total += to - range.from + 1;
  }
  return segments;
}

/** Checks the model's answer: the same parts, in order, with every file reference kept. */
export function validateExcerptResult(value, segments) {
  if (!value || !Array.isArray(value.segments) || typeof value.summary !== 'string' || !value.summary.trim() || value.summary.length > 1200) throw Error('The fix did not come back complete.');
  if (value.segments.length !== segments.length) throw Error('The fix did not come back complete.');
  return value.segments.map((reply, index) => {
    const original = segments[index];
    if (!reply || reply.id !== original.id || typeof reply.text !== 'string' || reply.text.length > MAX_SEGMENT_CHARS) throw Error('The fix did not come back complete.');
    const text = reply.text.replace(/\r\n?/g, '\n').replace(/\n+$/, '');
    if (/^\s*SuiteScript v1\b/m.test(text)) throw Error('The fix added a second SuiteScript v1 header.');
    const before = original.text.split('\n').length, after = text.split('\n').length;
    if (after > before + 6 || after < Math.max(1, before - 6)) throw Error('The fix changed more than the lines with problems.');
    if (JSON.stringify(references(text)) !== JSON.stringify(references(original.text))) throw Error('The fix changed a file reference. Keep your script and correct it by hand.');
    return { id: original.id, text };
  });
}

/** Puts the fixed parts back into the whole script. The rest stays exactly as it was. */
export function spliceExcerpt(source, segments, replacements) {
  const lines = String(source).split('\n');
  for (let index = segments.length - 1; index >= 0; index--) {
    const segment = segments[index];
    if (lines.slice(segment.from - 1, segment.to).join('\n') !== segment.text) throw Error('The script changed while the fix was being made.');
    lines.splice(segment.from - 1, segment.to - segment.from + 1, ...replacements[index].text.split('\n'));
  }
  return lines.join('\n');
}

/** Rows for the side-by-side view: each part as it is, and as the fix would leave it. */
export function excerptChanges(segments, replacements) {
  return segments.map((segment, index) => ({ id: segment.id, from: segment.from, before: segment.text.split('\n'), after: (replacements[index]?.text ?? segment.text).split('\n') }))
    .filter(change => change.before.join('\n') !== change.after.join('\n'));
}
