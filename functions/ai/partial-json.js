// Reads JSON that is still being written. `value` holds everything that has arrived so far; `open` is the
// path to the piece being written now (null once the whole text has arrived). A name without its value and
// a number or word that could still change are left out until they are complete.
const ESCAPES = { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' };
class Pause extends Error {}

export function partialJson(text, { maxDepth = 60 } = {}) {
  let at = 0, open = null;
  const stop = path => { open ??= [...path]; throw new Pause(); };
  const space = () => { while (at < text.length && ' \t\n\r'.includes(text[at])) at++; };
  // A string: what is written so far, and whether it was closed. Half an escape is left for the next time.
  const string = () => {
    let out = '', from = ++at;
    while (at < text.length) {
      const c = text[at];
      if (c === '"') { out += text.slice(from, at++); return { out, closed: true }; }
      if (c === '\\') {
        out += text.slice(from, at);
        const next = text[at + 1];
        if (next === undefined) return { out, closed: false };
        if (next === 'u') {
          const code = text.slice(at + 2, at + 6);
          if (code.length < 4) return { out, closed: false };
          if (!/^[0-9a-f]{4}$/i.test(code)) throw new SyntaxError('Invalid escape.');
          const unit = parseInt(code, 16);
          // The first half of a pair waits for its second half.
          if (unit >= 0xd800 && unit < 0xdc00 && text.length < at + 12) return { out, closed: false };
          out += String.fromCharCode(unit); at += 6;
        } else {
          if (!Object.hasOwn(ESCAPES, next)) throw new SyntaxError('Invalid escape.');
          out += ESCAPES[next]; at += 2;
        }
        from = at;
      } else at++;
    }
    out += text.slice(from, at);
    // Nor is half a character shown.
    return { out: /[\ud800-\udbff]$/.test(out) ? out.slice(0, -1) : out, closed: false };
  };
  const value = (path, put) => {
    if (path.length > maxDepth) throw new SyntaxError('Too deep.');
    space();
    if (at >= text.length) stop(path);
    const c = text[at];
    if (c === '"') { const s = string(); put(s.out); if (!s.closed) stop(path); return; }
    if (c === '{') {
      const object = {}; put(object); at++;
      for (let first = true; ; first = false) {
        space();
        if (at >= text.length) stop(path);
        if (text[at] === '}') { at++; return; }
        if (!first) { if (text[at] !== ',') throw new SyntaxError('Expected a comma.'); at++; space(); if (at >= text.length) stop(path); if (text[at] === '}') { at++; return; } }
        if (text[at] !== '"') throw new SyntaxError('Expected a name.');
        const name = string();
        if (!name.closed) stop(path);
        space();
        if (at >= text.length) stop(path);
        if (text[at++] !== ':') throw new SyntaxError('Expected a colon.');
        value([...path, name.out], v => { if (name.out !== '__proto__') object[name.out] = v; });
      }
    }
    if (c === '[') {
      const list = []; put(list); at++;
      for (let first = true; ; first = false) {
        space();
        if (at >= text.length) stop(path);
        if (text[at] === ']') { at++; return; }
        if (!first) { if (text[at] !== ',') throw new SyntaxError('Expected a comma.'); at++; space(); if (at >= text.length) stop(path); if (text[at] === ']') { at++; return; } }
        const index = list.length;
        value([...path, index], v => { list[index] = v; });
      }
    }
    const word = /^[^\s,\]}]*/.exec(text.slice(at, at + 40))[0];
    if (at + word.length >= text.length) {
      // Complete words are safe to read; a number could still get longer.
      if (!['true', 'false', 'null'].includes(word)) stop(path);
    }
    let parsed;
    try { parsed = JSON.parse(word); } catch { throw new SyntaxError('Unexpected text.'); }
    put(parsed); at += word.length;
  };
  let result;
  try { value([], v => { result = v; }); } catch (error) {
    // Anything that isn’t JSON shows as far as it could be read, and never throws.
    if (!(error instanceof Pause)) open ??= [];
  }
  return { value: result, open };
}
