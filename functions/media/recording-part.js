// A task may use only a part of a recording ({ a, b } in seconds, `part` on its media). The server gives out the
// script of that part, and no more. The page works out the rest (src/lib/recordingPart.ts).

export function partOf(attrs) {
  const p = attrs?.part;
  return p && typeof p.a === 'number' && typeof p.b === 'number' && p.a >= 0 && p.b < Infinity && p.b - p.a >= 0.49 && attrs.kind !== 'video' ? { a: p.a, b: p.b } : null;
}
export const samePart = (x, y) => (x && y ? Math.abs(x.a - y.a) < 0.02 && Math.abs(x.b - y.b) < 0.02 : !x && !y);

/** Where a recording is in a task: each part used, null for all of it. */
export function partsIn(content, mediaId) {
  const out = [];
  const visit = node => {
    if (['media', 'inlineMedia'].includes(node?.type) && node.attrs?.media === mediaId) out.push(partOf(node.attrs));
    if (Array.isArray(node?.content)) node.content.forEach(visit);
  };
  visit(content);
  return out;
}

/** The lines said in these parts. Each says when it ends, as the line after it may not be here. A script without times
 *  can't be cut. */
export function linesIn(script, parts) {
  if (!parts.length || parts.some(p => !p) || !script.some(l => typeof l?.t === 'number')) return script;
  const starts = script.map(l => l?.t).filter(t => typeof t === 'number').sort((x, y) => x - y);
  return script.flatMap(l => {
    if (typeof l?.t !== 'number') return [];
    const next = starts.find(t => t > l.t), e = l.e ?? next;
    return parts.some(p => l.t < p.b - 0.05 && (e === undefined || e > p.a + 0.05)) ? [e === undefined ? l : { ...l, e }] : [];
  });
}
