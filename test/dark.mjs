// Dark mode checks: light patches, unreadable text and hover states that stay light.
export const scan = (p, where) => p.evaluate((where) => {
  const rgba = c => { const m = c.match(/[\d.]+/g); if (!m) return null; let [r, g, b, a = 1] = m.map(Number); if (c.startsWith('color(')) { r *= 255; g *= 255; b *= 255; } return { r, g, b, a }; };
  const L = ({ r, g, b }) => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
  const bgOf = el => { for (let e = el; e && e.nodeType === 1; e = e.parentElement) { const c = rgba(getComputedStyle(e).backgroundColor); if (c && c.a > .6) return c; if (getComputedStyle(e).backgroundImage !== 'none') return null; } return { r: 27, g: 26, b: 24, a: 1 }; };
  const name = el => { let s = el.tagName.toLowerCase(); if (el.id) s += '#' + el.id; const c = [...el.classList].slice(0, 3).join('.'); if (c) s += '.' + c; return s; };
  const path = el => { const a = []; for (let e = el; e && e !== document.body && a.length < 4; e = e.parentElement) a.unshift(name(e)); return a.join(' > '); };
  const skip = '.pg-sheet, .ProseMirror, .doc-page, .worksheet, .ws-page, img, svg, canvas, video, iframe, .hl-sw, .tc-sw, .sw-custom, .swatch, [style*="background"], .d-canvas, .dz-stage, .pdf-page, .fc-card-face, .cover, .class-cover, [data-light-ok], input[type=color], .theme-choice, .avatar';
  const out = [];
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect();
    if (r.width < 8 || r.height < 8 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || +cs.opacity < .2) continue;
    if (el.closest(skip)) continue;
    const bg = rgba(cs.backgroundColor);
    if (bg && bg.a > .6 && L(bg) > .45 && r.width * r.height > 300) { out.push({ where, kind: 'light bg', el: path(el), bg: cs.backgroundColor, text: (el.innerText || '').slice(0, 40) }); continue; }
    const own = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
    if (own) {
      const fg = rgba(cs.color), b = bgOf(el);
      if (fg && b && fg.a > .3) { const a = L(fg), c = L(b); const ratio = (Math.max(a, c) + .05) / (Math.min(a, c) + .05); if (ratio < 3) out.push({ where, kind: 'low contrast ' + ratio.toFixed(1), el: path(el), fg: cs.color, bg: `rgb(${b.r},${b.g},${b.b})`, text: el.textContent.trim().slice(0, 40) }); }
    }
  }
  // Keep one per selector.
  const seen = new Set(); return out.filter(o => { const k = o.kind.split(' ')[0] + o.el; if (seen.has(k)) return false; seen.add(k); return true; });
}, where);

const hoverCheck = (p, where) => p.evaluate((where) => {
  let el = document.querySelector(':hover:not(:has(:hover))');
  // A drawn line in a small picture of a page has no words of its own: what counts is what it lies in.
  while (el?.tagName === 'I' && !el.textContent.trim()) el = el.parentElement;
  if (!el) return null;
  const rgba = c => { const m = c.match(/[\d.]+/g); if (!m) return null; let [r, g, b, a = 1] = m.map(Number); if (c.startsWith('color(')) { r *= 255; g *= 255; b *= 255; } return { r, g, b, a }; };
  const L = ({ r, g, b }) => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
  let bg; for (let e = el; e; e = e.parentElement) { const c = rgba(getComputedStyle(e).backgroundColor); if (c && c.a > .6) { bg = c; break; } }
  if (!bg) return null; const fg = rgba(getComputedStyle(el).color); const ratio = fg ? (Math.max(L(fg), L(bg)) + .05) / (Math.min(L(fg), L(bg)) + .05) : 9;
  const neutral = Math.max(bg.r, bg.g, bg.b) - Math.min(bg.r, bg.g, bg.b) < 30;
  if ((L(bg) > .45 && neutral) || ratio < 3) return { where, kind: 'hover ' + ratio.toFixed(1), el: el.className?.toString?.().slice(0, 60) + ' ' + el.tagName, bg: getComputedStyle(el).backgroundColor, text: (el.textContent || '').trim().slice(0, 30) };
  return null;
}, where);
export async function sweep(p, where, sel, max = 25) {
  const out = []; const items = p.locator(sel);
  const n = Math.min(await items.count(), max);
  for (let i = 0; i < n; i++) { const it = items.nth(i); if (!await it.isVisible().catch(() => false)) continue; await it.hover({ timeout: 800 }).catch(() => {}); await p.waitForTimeout(60); const r = await hoverCheck(p, where); if (r) out.push(r); }
  return out;
}
