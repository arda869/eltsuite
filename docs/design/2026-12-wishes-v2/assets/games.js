// Board game proposals: regular, circular, snakes and ladders. Everything is measured in mm so
// the same geometry serves the A4 page and (zoomed) the online board. Text is always upright.
const MM = v => `${(+v).toFixed(2)}mm`;
const ICON = {
  start: 'M6 4.5v15l12-7.5z',
  finish: 'M5 21V4M5 4h11l-2 4 2 4H5',
  back: 'M10 6 4 12l6 6M4 12h16',
  miss: 'M8 5h3v14H8zM13 5h3v14h-3z',
  again: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7',
};
const ic = (k, s = 4.2) => `<svg viewBox="0 0 24 24" style="width:${s}mm;height:${s}mm" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="${ICON[k]}"/></svg>`;

// Waves: the class cover preset from src/components/Covers.tsx.
function cover(acc) {
  const AL = `color-mix(in srgb, ${acc} 45%, white)`;
  return `<svg viewBox="0 0 600 200" preserveAspectRatio="xMidYMid slice"><rect width="600" height="200" fill="#ecebe7"/><path d="M0 120 C100 90 200 150 300 120 S500 90 600 120 V200 H0z" fill="#dedbd5"/><path d="M0 150 C120 125 220 175 330 148 S520 125 600 150 V200 H0z" style="fill:${AL}"/><path d="M0 175 C110 160 240 195 360 172 S530 160 600 178 V200 H0z" style="fill:${acc}"/><circle cx="500" cy="55" r="24" style="fill:${acc}" opacity=".85"/></svg>`;
}
const MARK = c => `<svg viewBox="0 0 48 48"><rect width="48" height="48" rx="12" fill="${c}"/><rect x="14" y="12" width="5.5" height="24" rx="2.75" fill="#fff"/><rect x="14" y="12" width="21" height="5.5" rx="2.75" fill="#fff"/><rect x="14" y="21.25" width="15" height="5.5" rx="2.75" fill="#fff"/><rect x="14" y="30.5" width="21" height="5.5" rx="2.75" fill="#fff"/></svg>`;
function band(title, kicker, acc, mono) {
  const a = mono ? '#5a5650' : acc;
  return `<header class="band"><div class="bl"><div class="nb">Name</div><div class="tt">${title}</div></div><div class="br"><div class="cov">${cover(a)}</div><div class="chip"><span class="logo">${MARK(mono ? '#3b3833' : acc)}ELT Suite</span><span class="kicker">${kicker}</span></div></div></header>`;
}
function page(inner, { title = 'Weekend talk', kicker = 'B1 Evening · B1', acc, mono, instr }) {
  return `<div class="a4 ${mono ? 'mono' : ''}" style="${mono ? '' : '--acc:' + acc}">${band(title, kicker, acc, mono)}
  <div class="ex"><span class="n">1</span><span class="h">${instr}</span></div>
  <div style="padding:4mm var(--side) 0 calc(var(--side) + 0mm)">${inner}</div>
  <div class="foot"><span>B1 Evening · ${title}</span><span class="pg">1</span></div></div>`;
}

const SQ = ['Start', 'a film you watched', 'something you cooked', 'a place you visited', 'a person you met', 'back:2', 'something you bought', 'a time you were late', 'a game you played', 'the best meal you ate', 'again', 'a song you heard', 'a message you sent', 'something new you tried', 'miss', 'something you read', 'a problem you solved', 'a phone call you made', 'back:3', 'a walk you took', 'a photo you took', 'someone you helped', 'a surprise you had', 'again', 'something you forgot', 'a plan that changed', 'miss', 'the best moment', 'something you learned', 'Finish'];
const PROMPTS_SRC = () => SQ.filter(t => !special(t));
let PROMPTS = null;
function special(t) {
  if (t === 'Start') return ['start', 'Start'];
  if (t === 'Finish') return ['finish', 'Finish'];
  if (t.startsWith('back:')) return ['back', `Go back ${t.slice(5)}`];
  if (t === 'again') return ['again', 'Roll again'];
  if (t === 'miss') return ['miss', 'Miss a turn'];
  return null;
}

// Learner counters: a profile picture, or a drawn face with initials when there is none.
const PEOPLE = [
  { n: 'Mia', bg: '#7a9e86', skin: '#f1c9a5', hair: '#3b2a20', h: 0 },
  { n: 'Leo', bg: '#8d7ab0', skin: '#c68f63', hair: '#1f1a17', h: 1 },
  { n: 'Aiko', bg: '#c48b6a', skin: '#f3d2b5', hair: '#20180f', h: 2 },
  { n: 'Sam', bg: '#6a8fb5', skin: '#8a5a3c', hair: '#151110', h: 1 },
];
function face(p, d = 7) {
  const hair = [
    `<path d="M7 15c0-6 3-9 9-9s9 3 9 9c-2-3-5-4-9-4s-7 1-9 4z" fill="${p.hair}"/>`,
    `<path d="M8 13c1-5 4-7 8-7s7 2 8 7c-3-2-5-2.5-8-2.5S11 11 8 13z" fill="${p.hair}"/>`,
    `<path d="M6.5 20c-1-9 3-14 9.5-14s10.5 5 9.5 14c-1-5-2-7-3-8-2 1-4 1.5-6.5 1.5S11 13 9.5 12c-1 1-2 3-3 8z" fill="${p.hair}"/>`][p.h];
  return `<svg viewBox="0 0 32 32" style="width:${MM(d)};height:${MM(d)};display:block;border-radius:50%;box-shadow:0 0 0 .5mm #fff,0 .6mm 1.2mm rgba(0,0,0,.35)"><circle cx="16" cy="16" r="16" fill="${p.bg}"/><circle cx="16" cy="15" r="7" fill="${p.skin}"/><path d="M5 32c1-7 5.5-10 11-10s10 3 11 10z" fill="${p.skin}"/>${hair}<path d="M5 32c1-6 4-8 7-9l4 3 4-3c3 1 6 3 7 9z" fill="#fff" opacity=".85"/></svg>`;
}
const slot = (people, d = 5.6) => `<div class="slot">${people.map(p => face(p, d)).join('')}</div>`;

function tile(t, i, x, y, w, h, o) {
  const s = special(t), num = i + 1;
  const ppl = (o.counters || {})[num] || [];
  const cls = s ? (s[0] === 'start' || s[0] === 'finish' ? 'sq sq-end' : 'sq sq-sp') : 'sq';
  const body = s ? `<span class="sq-ic">${ic(s[0], o.round ? 3.6 : 4.2)}</span><span class="sq-sp-t">${s[1]}</span>` : `<span class="sq-t">${t}</span>`;
  return `<div class="${cls} ${o.round ? 'round' : ''} ${o.online ? 'on' : ''} ${o.cur === num ? 'cur' : ''}" style="left:${MM(x)};top:${MM(y)};width:${MM(w)};height:${MM(h)}">
    <span class="sq-n">${num}</span>${body}${o.online ? slot(ppl, o.round ? 4.6 : 5.6) : ''}</div>`;
}
function chevrons(pts, colour) {
  let s = '';
  for (let k = 0; k < pts.length - 1; k++) {
    const [a, b] = [pts[k], pts[k + 1]];
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, ang = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
    s += `<path d="M-1.3 -1.8 L1 0 L-1.3 1.8" transform="translate(${mx} ${my}) rotate(${ang})" fill="none" stroke="${colour}" stroke-width=".75" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  return s;
}

function regular(o = {}) {
  const cols = 5, rows = 6, w = 31.6, h = 28.5, gx = 6.5, gy = 8.2, W = cols * w + (cols - 1) * gx, H = rows * h + (rows - 1) * gy;
  const pos = SQ.map((_, i) => { const r = Math.floor(i / cols), c = r % 2 ? cols - 1 - (i % cols) : i % cols; return [c * (w + gx), (rows - 1 - r) * (h + gy)]; });
  const ctr = pos.map(([x, y]) => [x + w / 2, y + h / 2]);
  const d = 'M' + ctr.map(p => p.join(' ')).join(' L');
  return `<div class="gboard" style="width:${MM(W)};height:${MM(H)}">
    <svg class="track" viewBox="0 0 ${W} ${H}" style="width:${MM(W)};height:${MM(H)}"><path d="${d}" fill="none" stroke="var(--tint2)" stroke-width="13" stroke-linejoin="round" stroke-linecap="round"/>${chevrons(ctr, 'var(--acc-ink)')}</svg>
    ${SQ.map((t, i) => tile(t, i, pos[i][0], pos[i][1], w, h, o)).join('')}</div>`;
}

function circular(o = {}) {
  const list = ['Start', 'a film you watched', 'something you cooked', 'a place you visited', 'a person you met', 'back:2', 'something you bought', 'a game you played', 'again', 'a song you heard', 'a message you sent', 'miss', 'something you read', 'someone you helped', 'a surprise you had', 'back:3', 'the best moment', 'Finish'];
  const W = 184, H = 186, cx = W / 2, cy = H / 2, R = 76, D = 26;
  const pos = list.map((_, i) => { const a = -Math.PI / 2 + (i + .5) * 2 * Math.PI / list.length; return [cx + R * Math.cos(a), cy + R * Math.sin(a)]; });
  const die = `<svg viewBox="0 0 40 40" style="width:13mm;height:13mm"><rect x="3" y="3" width="34" height="34" rx="8" fill="#fff" stroke="var(--acc-ink)" stroke-width="1.6"/>${[[12, 12], [28, 12], [20, 20], [12, 28], [28, 28]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" fill="var(--acc)"/>`).join('')}</svg>`;
  return `<div class="gboard" style="width:${MM(W)};height:${MM(H)}">
    <svg class="track" viewBox="0 0 ${W} ${H}" style="width:${MM(W)};height:${MM(H)}"><circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="var(--tint2)" stroke-width="17"/><circle cx="${cx}" cy="${cy}" r="${R - 22}" fill="var(--tint)"/>${chevrons(pos, 'var(--acc-ink)')}
    </svg>
    ${list.map((t, i) => tile(t, i, pos[i][0] - D / 2, pos[i][1] - D / 2, D, D, { ...o, round: true })).join('')}
    <div class="hub" style="left:${MM(cx - 48)};top:${MM(cy - 48)};width:96mm;height:96mm">
      <div class="hub-k">Weekend talk</div><div class="hub-t">Tell us about…</div>${die}
      <div class="hub-r">Roll and move. Talk for 30 seconds about the square. The others ask you one more question.</div></div></div>`;
}

function snakes(o = {}) {
  PROMPTS = PROMPTS || PROMPTS_SRC();
  const cols = 5, rows = 6, w = 36.8, h = 34, W = cols * w, H = rows * h;
  const pos = SQ.map((_, i) => { const r = Math.floor(i / cols), c = r % 2 ? cols - 1 - (i % cols) : i % cols; return [c * w, (rows - 1 - r) * h]; });
  const foot = n => [pos[n - 1][0] + w / 2, pos[n - 1][1] + h * .78];
  const ladders = [[2, 19], [13, 28], [6, 15]];
  const snakesL = [[24, 7], [20, 10], [29, 21]];
  let art = '';
  for (const [a, b] of ladders) {
    const [x1, y1] = foot(a), [x2, y2] = foot(b), L = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L, uy = (y2 - y1) / L, px = -uy * 2.6, py = ux * 2.6;
    art += `<g stroke="var(--acc-ink)" stroke-width="1.15" stroke-linecap="round"><line x1="${x1 + px}" y1="${y1 + py}" x2="${x2 + px}" y2="${y2 + py}"/><line x1="${x1 - px}" y1="${y1 - py}" x2="${x2 - px}" y2="${y2 - py}"/>`;
    for (let t = 4; t < L - 2; t += 5.2) art += `<line x1="${x1 + ux * t + px}" y1="${y1 + uy * t + py}" x2="${x1 + ux * t - px}" y2="${y1 + uy * t - py}" stroke-width=".8"/>`;
    art += '</g>';
  }
  // Snakes: a tapered body that winds from head to tail, a wide head with eyes and a forked tongue,
  // diamond markings down the back. Accent and accent ink only, so it prints in black and white too.
  snakesL.forEach(([a, b], k) => {
    const [x1, y1] = foot(a), [x2, y2] = foot(b), L = Math.hypot(x2 - x1, y2 - y1), dx = (x2 - x1) / L, dy = (y2 - y1) / L, nx = -dy, ny = dx;
    const amp = Math.min(7.5, L * .14) * (k % 2 ? -1 : 1), waves = L > 60 ? 2 : 1.5, N = 60;
    const P = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N, env = Math.sin(Math.PI * Math.min(1, t * 1.15)) ** .6, off = amp * env * Math.sin(2 * Math.PI * waves * t);
      const wd = t < .08 ? 2.8 + t * 10 : 4.4 * (1 - t) ** .7 + .3;   // neck, then a body that tapers to a fine tail
      P.push([x1 + dx * t * L + nx * off, y1 + dy * t * L + ny * off, wd]);
    }
    const side = sgn => P.map((q, i) => { const r = P[Math.min(N, i + 1)], l = P[Math.max(0, i - 1)], tx = r[0] - l[0], ty = r[1] - l[1], tl = Math.hypot(tx, ty) || 1; return [q[0] - ty / tl * q[2] / 2 * sgn, q[1] + tx / tl * q[2] / 2 * sgn]; });
    const A = side(1), B = side(-1).reverse();
    const body = 'M' + A.map(q => q[0].toFixed(2) + ' ' + q[1].toFixed(2)).join(' L') + ' L' + B.map(q => q[0].toFixed(2) + ' ' + q[1].toFixed(2)).join(' L') + 'Z';
    let marks = '';
    for (let i = 7; i < N - 8; i += 4) { const [cx, cy, wd] = P[i], r = P[i + 1], l = P[i - 1], ang = Math.atan2(r[1] - l[1], r[0] - l[0]) * 180 / Math.PI, m = wd * .28;
      marks += `<rect x="${(cx - m).toFixed(2)}" y="${(cy - m).toFixed(2)}" width="${(2 * m).toFixed(2)}" height="${(2 * m).toFixed(2)}" transform="rotate(${(ang + 45).toFixed(1)} ${cx.toFixed(2)} ${cy.toFixed(2)})" fill="var(--acc-ink)" opacity=".55"/>`; }
    const hx = x1 - dx * 1.6, hy = y1 - dy * 1.6, ha = Math.atan2(-dy, -dx) * 180 / Math.PI;   // head points away from the body
    const tip = [hx - dx * 5.4, hy - dy * 5.4];
    art += `<g class="snake"><path d="${body}" fill="var(--acc)" stroke="var(--acc-ink)" stroke-width=".35" stroke-linejoin="round"/>${marks}
      <path d="M${tip[0].toFixed(2)} ${tip[1].toFixed(2)} l${(-dx * 2.2).toFixed(2)} ${(-dy * 2.2).toFixed(2)} m0 0 l${(-dx * 1.1 + nx * .9).toFixed(2)} ${(-dy * 1.1 + ny * .9).toFixed(2)} m${(dx * 1.1 - nx * .9).toFixed(2)} ${(dy * 1.1 - ny * .9).toFixed(2)} l${(-dx * 1.1 - nx * .9).toFixed(2)} ${(-dy * 1.1 - ny * .9).toFixed(2)}" fill="none" stroke="var(--acc-ink)" stroke-width=".45" stroke-linecap="round"/>
      <g transform="translate(${hx.toFixed(2)} ${hy.toFixed(2)}) rotate(${ha.toFixed(1)}) scale(1.2)"><path d="M-2.2 -2.1 C1 -3.6 4.6 -2.4 4.8 0 C4.6 2.4 1 3.6 -2.2 2.1 C-1.4 1 -1.4 -1 -2.2 -2.1Z" fill="var(--acc)" stroke="var(--acc-ink)" stroke-width=".35"/>
      <circle cx="1.9" cy="-1.35" r=".85" fill="#fff"/><circle cx="1.9" cy="1.35" r=".85" fill="#fff"/><circle cx="2.15" cy="-1.35" r=".42" fill="var(--acc-ink)"/><circle cx="2.15" cy="1.35" r=".42" fill="var(--acc-ink)"/></g></g>`;
  });
  return `<div class="gboard sl" style="width:${MM(W)};height:${MM(H)}">
    ${SQ.map((t, i) => { const [x, y] = pos[i], r = Math.floor(i / cols), c = Math.round(x / w); return `<div class="cell ${(r + c) % 2 ? 'alt' : ''}" style="left:${MM(x)};top:${MM(y)};width:${MM(w)};height:${MM(h)}"></div>`; }).join('')}
    <svg class="track" viewBox="0 0 ${W} ${H}" style="width:${MM(W)};height:${MM(H)};z-index:2">${art}</svg>
    ${SQ.map((t, i) => { const s = special(t) && (t === 'Start' || t === 'Finish') ? special(t) : null; const txt = s ? t : PROMPTS[(i - 1) % PROMPTS.length]; const [x, y] = pos[i], ppl = (o.counters || {})[i + 1] || [];
      return `<div class="slc ${s ? 'end' : ''} ${o.cur === i + 1 ? 'cur' : ''}" style="left:${MM(x)};top:${MM(y)};width:${MM(w)};height:${MM(h)}"><span class="sq-n">${i + 1}</span><span class="plate">${s ? ic(s[0], 3.6) + ' ' + s[1] : txt}</span>${o.online ? slot(ppl, 5.4) : ''}</div>`; }).join('')}
    </div>`;
}
