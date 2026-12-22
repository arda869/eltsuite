// From letters at exact spots to lines and paragraphs: a PDF only says where each letter goes, so
// this works out what belongs together, as a reader would. No PDF code here, only positions.

export type Letter = { i: number; uni: string; u: number; v: number; w: number; size: number; look: string; under?: boolean; bold?: boolean; silent?: boolean }; // silent: part of the letter beside it
export type Line = { letters: Letter[]; text: string; u0: number; u1: number; v: number; size: number; marker?: Letter[]; markerText?: string; look: string };
export type Align = 'left' | 'center' | 'right' | 'justify';
export type Para = { lines: Line[]; align: Align; lead: number; size: number; left: number; right: number; indent: number; width: number };

export const MARKER = /^(?:[•●○◦▪■□\u25b8►➢✓✔–—-]|\(?(?:\d{1,3}|[a-zA-Z]|[ivx]{1,4})[.)]|\d{1,3})$/;
const med = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };

// Lines: letters on one baseline, with no wide gap between them.
export function toLines(letters: Letter[]): Line[] {
  const list = letters.filter((l) => l.size > 0.5).sort((a, b) => b.v - a.v || a.u - b.u);
  const rows: { v: number; size: number; ls: Letter[] }[] = [];
  for (const l of list) {
    // A raised or lowered letter (a footnote number, H₂O) stays on the line it touches.
    const row = rows.slice(-6).find((r) => Math.abs(r.v - l.v) < 0.12 * Math.min(r.size, l.size) + 0.3) ?? rows.slice(-6).find((r) => l.size < r.size * 0.8 && r.v - l.v < r.size * 0.35 && l.v - r.v < r.size * 0.6 && r.ls.some((x) => Math.abs(x.u + x.w - l.u) < r.size * 0.3));
    if (row) { row.ls.push(l); if (l.size > row.size) { row.size = l.size; row.v = l.v; } } else rows.push({ v: l.v, size: l.size, ls: [l] });
  }
  const segs: Line[] = [];
  // A small raised letter read before its line joins it here.
  for (const r of rows) {
    const big = rows.find((o) => o !== r && r.ls.length < 4 && r.size < o.size * 0.8 && r.v - o.v > 0 && r.v - o.v < o.size * 0.6 && o.ls.some((x) => Math.abs(x.u + x.w - r.ls[0].u) < o.size * 0.3));
    if (big) { big.ls.push(...r.ls); r.ls = []; }
  }
  for (const r of rows) {
    if (!r.ls.length) continue;
    const ls = joinAccents(r.ls.sort((a, b) => a.u - b.u));
    const parts: Letter[][] = [[ls[0]]];
    for (let k = 1; k < ls.length; k++) {
      const p = parts[parts.length - 1], q = p[p.length - 1], l = ls[k];
      const gap = l.u - Math.max(...p.slice(-3).map((x) => x.u + x.w));
      if (gap > 0.9 * Math.max(l.size, q.size)) parts.push([l]); else p.push(l);
    }
    for (const p of parts) { const s = seg(p, r.v); if (s) segs.push(...splitMarker(s)); }
  }
  // “1.” or a bullet on its own, just left of a line: it belongs to that line.
  for (const m of [...segs]) {
    if (!MARKER.test(m.text.trim())) continue;
    const to = segs.filter((s) => s !== m && !s.marker && Math.abs(s.v - m.v) < 0.35 * s.size && s.u0 >= m.u1 - 0.5 && s.u0 - m.u1 < 4 * s.size).sort((a, b) => a.u0 - b.u0)[0];
    if (to && !MARKER.test(to.text.trim())) { to.marker = m.letters; to.markerText = m.text.trim(); segs.splice(segs.indexOf(m), 1); }
  }
  return segs;
}
// An accent drawn over its letter (“´” and “e”), as older typesetting programs do: read as one, “é”.
const OVER: Record<string, string> = { '´': '\u0301', '`': '\u0300', '¨': '\u0308', 'ˆ': '\u0302', '^': '\u0302', '˜': '\u0303', '~': '\u0303', '¸': '\u0327', 'ˇ': '\u030c', '˘': '\u0306', '˚': '\u030a', '¯': '\u0304', '˛': '\u0328', '˙': '\u0307', '˝': '\u030b' };
function joinAccents(ls: Letter[]): Letter[] {
  return ls.map((l, k) => {
    const near = (o: Letter | undefined): o is Letter => !!o && /^\p{L}$/u.test(o.uni) && Math.min(o.u + o.w, l.u + l.w) - Math.max(o.u, l.u) > 0.5 * Math.min(o.w, l.w);
    if (OVER[l.uni] && (near(ls[k + 1]) || near(ls[k - 1]))) return { ...l, uni: '', silent: true };
    const a = [ls[k - 1], ls[k + 1]].find((o) => o && OVER[o.uni] && /^\p{L}$/u.test(l.uni) && Math.min(o.u + o.w, l.u + l.w) - Math.max(o.u, l.u) > 0.5 * Math.min(o.w, l.w));
    return a ? { ...l, uni: ((l.uni === 'ı' ? 'i' : l.uni) + OVER[a.uni]).normalize('NFC') } : l;
  });
}
function seg(ls: Letter[], v: number): Line | null {
  // Bold faked by drawing a letter twice: one letter, both of its drawings.
  ls = ls.map((l) => (l.uni || l.silent ? l : { ...l, uni: '\ufffd' }));
  const kept: Letter[] = [];
  const twin = new Map<Letter, Letter[]>();
  for (const l of ls) {
    const t = kept.slice(-2).find((k) => k.uni === l.uni && l.uni.trim() && Math.abs(k.u - l.u) < 0.12 * l.size && Math.abs(k.v - l.v) < 0.12 * l.size);
    if (t) twin.set(t, [...(twin.get(t) ?? []), l]); else kept.push(l);
  }
  const words = kept.filter((l) => l.uni.trim());
  if (!words.length) return null;
  while (kept.length && !kept[0].uni.trim()) kept.shift();
  // Letters spaced out on purpose: a space is a gap clearly wider than the others.
  const gaps = kept.slice(1).map((l, k) => (l.u - kept[k].u - kept[k].w) / l.size);
  const usual = kept.length > 5 ? Math.max(0, Math.min(0.4, med(gaps))) : 0;
  const out: Letter[] = [];
  let text = '';
  kept.forEach((l, k) => {
    let j = k - 1;
    while (j >= 0 && kept[j].silent) j--;
    const p = kept[j], gap = p ? (l.u - p.u - p.w) / l.size : 0;
    if (p && p.uni.trim() && l.uni.trim() && gap > usual + 0.17) { out.push({ ...l, i: -1, uni: ' ', u: p.u + p.w, w: l.u - p.u - p.w, look: p.look, under: p.under && l.under }); text += ' '; }
    const uni = l.uni === '\u00a0' ? ' ' : l.uni || (l.silent ? '' : '\ufffd');
    out.push(uni === l.uni ? l : { ...l, uni });
    text += uni;
    for (const t of twin.get(l) ?? []) out.push({ ...t, uni: '' });
  });
  while (out.length && !out[out.length - 1].uni.trim() && out[out.length - 1].i < 0) out.pop();
  const size = med(words.map((w) => w.size)) || words[0].size;
  const looks = new Map<string, number>();
  words.forEach((w) => looks.set(w.look, (looks.get(w.look) ?? 0) + 1));
  return { letters: out, text, u0: words[0].u, u1: Math.max(...words.map((w) => w.u + w.w)), v, size, look: [...looks].sort((a, b) => b[1] - a[1])[0][0] };
}
function splitMarker(s: Line): Line[] {
  const m = /^\s*(\S{1,5})(\s+)(?=\S)/.exec(s.text);
  if (!m || !MARKER.test(m[1])) return [s];
  let k = 0, seen = '';
  while (k < s.letters.length && seen.length < m[0].length) seen += s.letters[k++].uni;
  const rest = s.letters.slice(k), head = s.letters.slice(0, k).filter((l) => l.uni.trim());
  if (!rest.length || !head.length) return [s];
  const gap = rest[0].u - Math.max(...head.map((l) => l.u + l.w));
  // A number in a sentence (“3 cats”) has an ordinary space after it; a list number has more, or a dot.
  if (gap < (/^\d+$/.test(m[1]) || /^[-–—]$/.test(m[1]) ? 0.6 : 0.2) * s.size) return [s];
  const r = seg(rest, s.v);
  return r ? [{ ...r, marker: s.letters.slice(0, k), markerText: m[1] }] : [s];
}

// Paragraphs: lines under each other that read on.
export type Around = { left: number; right: number; walls?: { x0: number; y0: number; x1: number; y1: number }[] };
export function toParas(lines: Line[], page: Around): Para[] {
  const list = [...lines].sort((a, b) => b.v - a.v || a.u0 - b.u0);
  const open: Line[][] = [];
  const first = (l: Line) => { const m = /^\S+/.exec(l.text.trim())?.[0].length ?? 0; return (l.u1 - l.u0) * Math.min(1, m / Math.max(1, l.text.length)); };
  for (const l of list) {
    let best: Line[] | null = null, near = Infinity;
    if (!l.marker) for (const p of open) {
      const q = p[p.length - 1], d = q.v - l.v;
      if (d <= 0.3 * l.size || d > 1.95 * Math.max(l.size, q.size) || d > near) continue;
      const over = Math.min(q.u1, l.u1) - Math.max(q.u0, l.u0);
      if (over < 0.3 * Math.min(q.u1 - q.u0, l.u1 - l.u0) && Math.abs(q.u0 - l.u0) > 3 * l.size) continue;
      if (Math.abs(l.size - q.size) > 0.12 * q.size || l.look !== q.look) continue;
      if (p.length > 1 && Math.abs(d - (p[0].v - q.v) / (p.length - 1)) > 0.16 * d) continue;
      const left = Math.min(...p.slice(p.length > 1 ? 1 : 0).map((x) => x.u0)), e = 0.25 * l.size;
      const mid = (x: Line) => (x.u0 + x.u1) / 2;
      const same = Math.abs(l.u0 - left) < e, centred = p.every((x) => Math.abs(mid(x) - mid(l)) < e * 1.6) && !same, ranged = p.every((x) => Math.abs(x.u1 - l.u1) < e) && !same;
      const outdent = p.length === 1 && !q.marker && q.u0 > l.u0 && q.u0 - l.u0 < 4 * l.size && !centred;
      if (!same && !centred && !ranged && !outdent) continue;
      // The line before ended early although this line's first word would have fitted: a new paragraph.
      if (same || outdent) {
        const right = Math.max(l.u1, ...p.map((x) => x.u1));
        if (right - q.u1 > first(l) + 0.55 * l.size) continue;
        // or it starts further in
        if (p.length > 1 && l.u0 - left > 0.5 * l.size) continue;
      }
      best = p; near = d;
    }
    if (best) best.push(l); else open.push([l]);
  }
  // Short lines that each say something whole (a dialogue, a word list) are lines of their own.
  const whole = (p: Line[]) => p.length > 1 && (p.every((l, k) => /[.?!…][”’"')]*\s*$/.test(l.text) && (!k || /^[\s“‘"'(]*[\p{Lu}\d]/u.test(l.text))) || (p.length > 2 && p.every((l) => l.text.trim().split(/\s+/).length < 4)));
  const blocks = open.flatMap((p) => (whole(p) ? p.map((l) => [l]) : [p])).map((p) => finish(p, page));
  // How wide each could be: to the edge its column shares, when nothing stands in the way.
  for (const b of blocks) {
    const seen = Math.max(...b.lines.map((l) => l.u1)) - b.left;
    if (b.align !== 'left') { b.width = seen; continue; }
    const mates = blocks.filter((o) => o !== b && Math.abs(o.left - b.left) < 1.5 * b.size && o.right > b.right);
    // One line says nothing about its column: it may run to a margin like the one on its left.
    const top = b.lines[0].v + 0.7 * b.size, foot = b.lines[b.lines.length - 1].v;
    let right = Math.max(b.right, ...mates.map((o) => o.right), b.lines.length === 1 ? page.right - Math.max(0, Math.min(b.left - page.left, 0.15 * (page.right - page.left))) : 0);
    for (const w of page.walls ?? []) {
      if (w.y1 < foot || w.y0 > top) continue;
      const inside = w.x0 <= b.left && w.x1 >= b.right && w.y0 <= foot && w.y1 >= top;
      if (inside) right = Math.min(right, Math.max(b.right, w.x1 - Math.min(b.left - w.x0, 2 * b.size)));
      else if (w.x0 >= b.right - 1) right = Math.min(right, Math.max(b.right, w.x0 - 0.5 * b.size));
    }
    for (const o of blocks) if (o !== b && o.left > b.right && o.left < right + b.size && o.lines.some((x) => x.v < b.lines[0].v + b.size && x.v > b.lines[b.lines.length - 1].v - b.size)) right = Math.min(right, o.left - 0.8 * b.size);
    b.width = Math.max(seen, right - b.left);
    // A line break is a clue: the next line's first word didn't fit.
    for (let k = 1; k < b.lines.length; k++) b.width = Math.max(seen, Math.min(b.width, b.lines[k - 1].u1 - b.left + 0.25 * b.size + first(b.lines[k])));
  }
  return blocks;
}
function finish(lines: Line[], page: Around): Para {
  const n = lines.length, e = 0.3 * lines[0].size, size = med(lines.map((l) => l.size));
  const spread = (a: number[]) => Math.max(...a) - Math.min(...a);
  const body = n > 1 ? lines.slice(1) : lines;
  const left = Math.min(...body.map((l) => l.u0)), right = Math.max(...lines.map((l) => l.u1));
  let align: Align = 'left';
  if (n > 1) {
    const lefts = spread(body.map((l) => l.u0)) < e && (n > 2 || Math.abs(lines[0].u0 - lines[1].u0) < 4 * size);
    const mids = spread(lines.map((l) => (l.u0 + l.u1) / 2)) < e, rights = spread(lines.map((l) => l.u1)) < e;
    if (n > 2 && spread(lines.slice(0, -1).map((l) => l.u1)) < 0.12 * size && lefts) align = 'justify';
    else if (mids && spread(lines.map((l) => l.u0)) >= e) align = 'center';
    else if (rights && spread(lines.map((l) => l.u0)) >= e) align = 'right';
  } else if (!lines[0].marker) {
    const mid = (page.left + page.right) / 2, m = (left + right) / 2;
    if (Math.abs(m - mid) < 0.25 * size && left - page.left > 6 * size) align = 'center';
  }
  return { lines, align, size, left: Math.min(left, align === 'left' || align === 'justify' ? left : lines[0].u0), right, lead: n > 1 ? (lines[0].v - lines[n - 1].v) / (n - 1) : 1.25 * size, indent: n > 1 && (align === 'left' || align === 'justify') ? lines[0].u0 - left : 0, width: right - left };
}

// The paragraph as one text to type in, and which letter each part looks like.
export type Run = { t: string; s: number; u?: boolean };
// `known` holds the page's words: “infor-” and “mation” are one word when “information” is among them.
export function toRuns(p: Para, known?: Set<string>): Run[] {
  const out: Run[] = [];
  const add = (t: string, l: Letter) => {
    const last = out[out.length - 1];
    if (last && LOOK.get(last) === l.look && !!last.u === !!l.under) last.t += t;
    else { const r: Run = { t, s: l.i, ...(l.under ? { u: true } : {}) }; LOOK.set(r, l.look); out.push(r); }
  };
  p.lines.forEach((line, k) => {
    for (const l of line.letters) { if (l.uni) { if (l.i < 0 && !out.length) continue; if (l.i >= 0 || out.length) add(l.uni, l.i >= 0 ? l : { ...l, i: out[out.length - 1].s }); } }
    if (k < p.lines.length - 1) {
      const end = line.text.trimEnd(), last = out[out.length - 1];
      last.t = last.t.trimEnd();
      if (!/[\p{L}][-\u2010\u00ad]$/u.test(end)) last.t += ' ';
      else if (/[-\u2010]$/.test(last.t)) {
        const a = /\p{L}+(?=.$)/u.exec(end)?.[0] ?? '', b = /^\p{Ll}+/u.exec(p.lines[k + 1].text.trimStart())?.[0];
        if (b && known?.has((a + b).toLowerCase())) last.t = last.t.slice(0, -1) + '\u00ad'; // a hyphen that shows only at the end of a line
      }
    }
  });
  const last = out[out.length - 1];
  if (last) last.t = last.t.trimEnd();
  return out.filter((r) => r.t);
}
const LOOK = new WeakMap<Run, string>();
