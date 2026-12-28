// Is this really a picture? Reads a JPEG file from its first mark to its last, without drawing it, and gives back a
// clean copy: what a camera adds beside the picture (the place, the time, the phone) and anything after its end are
// left out. Anything else gives null. Plain bytes in and out, so it runs anywhere.
const LONGEST = 1536; // the longest side an import takes (functions/ai/material-contract.js)

export function cleanJpeg(input) {
  const b = input instanceof Uint8Array ? input : null;
  if (!b || b.length < 100 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  const parts = [[0, 2]];
  let at = 2, size = null, tables = false, drawn = false;
  while (at < b.length) {
    if (b[at] !== 0xff) return null;
    while (b[at] === 0xff) at++;
    const mark = b[at++], from = at - 2;
    if (mark === 0xd9) {
      if (!drawn) return null;
      parts.push([from, at]);
      const out = new Uint8Array(parts.reduce((n, [s, e]) => n + e - s, 0));
      let to = 0;
      for (const [s, e] of parts) { out.set(b.subarray(s, e), to); to += e - s; }
      return { bytes: out, ...size };
    }
    // A mark that stands alone has no place between the parts of a file.
    if (mark === undefined || mark < 0xc0 || mark >= 0xd0 && mark <= 0xd8) return null;
    const length = b[at] * 256 + b[at + 1], end = at + length;
    if (!(length >= 2) || end > b.length) return null;
    if (mark === 0xc0 || mark === 0xc1 || mark === 0xc2) {
      const height = b[at + 3] * 256 + b[at + 4], width = b[at + 5] * 256 + b[at + 6], colours = b[at + 7];
      if (size || b[at + 2] !== 8 || !width || !height || Math.max(width, height) > LONGEST || ![1, 3].includes(colours) || length !== 8 + colours * 3) return null;
      size = { width, height };
    } else if (mark > 0xc2 && mark < 0xd0 && mark !== 0xc4) return null; // kinds of JPEG a browser doesn't draw
    if (mark === 0xdb) tables = true;
    // Notes beside the picture (E1 to EF, and comments) aren't kept, except EE, which can say how its colours are written.
    if (!(mark >= 0xe1 && mark <= 0xef && mark !== 0xee || mark === 0xfe)) parts.push([from, end]);
    at = end;
    if (mark !== 0xda) continue;
    if (!size || !tables) return null;
    // The picture itself, up to the next mark.
    const start = at;
    while (at < b.length && !(b[at] === 0xff && b[at + 1] !== 0 && !(b[at + 1] >= 0xd0 && b[at + 1] <= 0xd7) && b[at + 1] !== 0xff)) at++;
    if (at === start || at >= b.length) return null;
    parts.push([start, at]);
    drawn = true;
  }
  return null;
}
