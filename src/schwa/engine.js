// Schwa, moving. One SVG, no library, loaded only when Schwa wakes: asleep in the bar it is a still picture
// (SchwaSpot.tsx). Every part (each point of the curl, each lid, the smile, the lean) is a number that follows its
// target softly and keeps its speed when the target changes. A state says where the parts go and when, so any state
// can follow any other without a jump. When it has arrived nothing runs.
//
//   const s = Schwa(parent, { x, y, size, state, less })   x, y: where it stands, in px inside parent
//   s.to('happy')      dormant say wake happy rest think found done point sleep
//   s.go(x, y, { size, then, how })   travels, then e.g. 'point'. how: 'hop' (default) or 'roll'
//   s.look(x, y)       its eyes follow a place on the page, whenever it is awake and waiting. s.look(): at the person
//   s.please()         a short, pleased look. False when it is busy with something else
//   s.pose()           how it stands now: another Schwa can go on from there ({ pose })
//   { asleep }         called when it has fallen asleep and nothing runs, in place of breathing
//   s.end()
const root = window;
const M = '#f28b5b', D = '#cb5f3b', LID = '#dd7446', INK = '#2f2a26';
const HIP = [[20, -27.4, 44], [49, -46, 47], [70, -79, 50], [78, -119, 51], [73, -159, 51]], W = [50, 49, 49, 50, 52];
// The curl from the hip up: x, y of its last five points. The drawings’ own numbers.
const CURL = {
  rest: [56, -193, 27, -216, -7, -223, -39, -211, -63, -186],
  wave: [62, -199, 41, -233, 9, -256, -30, -264, -68, -258],
  scratch: [56, -190, 30, -210, 0, -212, -20, -196, -28, -172],
  show: [58, -188, 32, -206, 2, -210, -30, -222, -62, -242],
  point: [58, -190, 30, -211, -6, -219, -46, -224, -90, -232],
  tap: [58, -188, 28, -207, -12, -213, -62, -214, -114, -214],
  cheer: [66, -199, 49, -235, 18, -259, -18, -262, -48, -240],
  // The wave of its tail: up and over, and out.
  beck: [62, -200, 46, -237, 22, -265, -9, -280, -43, -282],
  flick: [58, -192, 32, -214, -3, -226, -45, -220, -85, -197],
  flop: [52, -186, 20, -203, -18, -201, -54, -184, -84, -155],
};
const look = (curl, o) => ({ curl, lidL: 0, lidR: 0, arch: 0, lx: 0, ly: 0, grin: 1, wide: 1, talk: 0, rot: 0, lift: 0, sq: 1, er: 0, ...o });
const both = (lid) => ({ lidL: lid, lidR: lid });
const asleep = look('flop', { ...both(1), rot: -15, grin: 0.62 });
const happy = look('wave', { rot: -6 }), rest = look('rest', both(0.36));
// A state is a list of steps: [milliseconds, targets, speed]. The last step is where it stays.
const STATES = {
  dormant: [[0, asleep]],
  say: [[0, { ...asleep, ...both(0.12), ly: -1 }, 0.8]],
  wake: [[0, { lidL: 0.3 }], [110, { lidR: 0.3, lidL: 0.05, rot: -8 }], [165, { ...happy, rot: 2, sq: 1.035, curl: 'cheer' }, 1.35], [350, happy, 1.3]],
  happy: [[0, happy], [7000, rest, 0.5]],
  rest: [[0, rest]],
  think: [[0, look('scratch', { ...both(0.24), lx: -3, ly: -3, rot: 4, er: 1 })]],
  unsure: [[0, look('scratch', { ...both(0.24), lx: -3, ly: -3, rot: 4, er: 1 })]],
  found: [[0, { sq: 0.96, ...both(0.1) }], [110, look('show', { lx: -3, ly: -4, sq: 1.02 })], [330, look('show', { lx: -3, ly: -4 })]],
  done: [[0, { ...look('cheer', { ...both(1), arch: 1, talk: 1, rot: 3, sq: 0.93 }) }], [120, { lift: 26, rot: 7, sq: 1.04 }, 0.8], [330, { lift: 0, sq: 1 }, 0.9], [2300, happy, 0.6]],
  point: [[0, look('point', { rot: -9, lx: -4, ly: -2 })], [420, { curl: 'tap', rot: -13 }, 1.3], [590, { curl: 'point', rot: -9 }]],
  // The pointer comes to rest on it in the bar: one eye, both, up with its head, and a wave of its tail.
  greet: [[0, { lidL: 0.42, lx: 2 }, 0.8], [130, { lidL: 0.1, lidR: 0.5, rot: -11 }], [250, look('beck', { rot: 4, sq: 1.05 }), 1.5], [430, { curl: 'flick', rot: -5, sq: 1 }, 2.1], [610, { curl: 'beck', rot: 3 }, 2.1], [790, { curl: 'flick', rot: -5 }, 2.1], [970, { curl: 'beck', rot: 1 }, 1.8], [1160, look('rest', { ...both(0.12), rot: -4 }), 0.75]],
  yawn: [[0, look('cheer', { ...both(0.8), rot: 3, talk: 0.75, wide: 0.7, grin: 1.1, sq: 1.02 }), 0.8], [200, both(1)], [560, { talk: 0, wide: 1, grin: 0.62, sq: 1 }, 0.9], [620, asleep, 0.6]],
  peek: [[0, { ...asleep, lidR: 0.6, lidL: 0.14, grin: 0.8 }], [120, { lidR: 0.14 }]],
  nod: [[0, { ...both(0.5), arch: 0, talk: 0, wide: 1, lift: 0, sq: 1 }, 0.6], [220, asleep, 0.5]],
  sleep: [[0, look('cheer', { ...both(0.8), rot: 5, talk: 1, wide: 0.62, grin: 1.25, sq: 1.03 }), 0.7], [260, both(1)], [760, { talk: 0, wide: 1, grin: 0.62, sq: 1 }, 0.8], [840, asleep, 0.55]],
};
// It is waiting for the person in these, once it has said, shown or pointed (ms): then its eyes are free to follow.
const FREE = { happy: 500, rest: 0, wake: 700, greet: 330, peek: 200, found: 1300, unsure: 1500, point: 1500, done: 2300, say: 400 };
// How far the eyes go, and the head after them.
const EYES = [9, 6], HEAD = 3.5;
// How quickly each part follows, and how long after the body it starts.
const PACE = { rot: [15, 0], lift: [24, 0], sq: [24, 0], lidL: [44, 0], lidR: [44, 25], arch: [40, 0], lx: [24, 0], ly: [24, 0], grin: [18, 50], wide: [18, 50], talk: [26, 50], er: [9, 260], x: [48, 0], y: [48, 0], size: [13, 0], shade: [14, 0], tx: [26, 0], ty: [26, 0] };
for (let i = 0; i < 10; i++) PACE['c' + i] = [19 - (i >> 1) * 1.7, 20 + (i >> 1) * 16];
const PAPER = [[-112, -222, 20, '#f7bf3c'], [-90, -268, -25, '#4b9bd8'], [-132, -160, 60, '#3fae8f', 1], [118, -242, 30, '#3fae8f'], [134, -186, -20, '#f7bf3c', 1], [96, -284, 0, '#e0503f', 1]];
const n1 = (v) => Math.round(v * 100) / 100, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const soft = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

// The curl as an outline with the same number of points in every pose.
function ribbon(pts) {
  let s = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const b = pts[i], c = pts[i + 1], a = pts[i - 1] || b.map((v, k) => 2 * v - c[k]), d = pts[i + 2] || c.map((v, k) => 2 * v - b[k]);
    for (let j = 0; j < 8; j++) { const t = j / 8; s.push(b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t))); }
  }
  s.push(pts[pts.length - 1]);
  const at = [0]; for (let i = 1; i < s.length; i++) at.push(at[i - 1] + Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]));
  const N = 45; let o = [], j = 0;
  for (let i = 0; i <= N; i++) { const t = at[at.length - 1] * i / N; while (j < at.length - 2 && at[j + 1] < t) j++; const u = (t - at[j]) / (at[j + 1] - at[j] || 1); o.push(s[j].map((v, k) => mix(v, s[j + 1][k], u))); }
  for (let r = 0; r < 17; r++) { const c = o; o = c.map((p, i) => i && i < N ? p.map((v, k) => v / 2 + (c[i - 1][k] + c[i + 1][k]) / 4) : p); }
  let L = '', R = '';
  o.forEach((p, i) => {
    const a = o[Math.max(0, i - 1)], b = o[Math.min(N, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = (b[0] - a[0]) / l * p[2] / 2, y = (b[1] - a[1]) / l * p[2] / 2;
    L += (i ? 'L' : 'M') + n1(p[0] - y) + ' ' + n1(p[1] + x); R = 'L' + n1(p[0] + y) + ' ' + n1(p[1] - x) + R;
  });
  const w = (i) => n1(o[i][2] / 2);
  return L + `A${w(N)} ${w(N)} 0 0 0 ` + R.slice(1) + `A${w(0)} ${w(0)} 0 0 0 ` + L.slice(1, L.indexOf('L')) + 'Z';
}

let count = 0;
export function Schwa(parent, o = {}) {
  const id = 'sch' + ++count, big = () => v.size.x >= 90;
  const box = document.createElement('div');
  box.setAttribute('aria-hidden', 'true');
  box.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;pointer-events:none';
  const eyeOf = (s) => `<clipPath id="${id}${s}"><path data-p="clip${s}"/></clipPath><clipPath id="${id}l${s}"><ellipse data-p="ball${s}"/></clipPath><ellipse data-p="ink${s}" fill="${INK}" clip-path="url(#${id}${s})"/><circle data-p="glint${s}" fill="#fffdf9" clip-path="url(#${id}${s})"/><path data-p="lid${s}" fill="${LID}" clip-path="url(#${id}l${s})"/><path data-p="lash${s}" fill="none" stroke="${INK}" stroke-linecap="round"/>`;
  box.innerHTML = `<svg width="1" height="1" style="overflow:visible;display:block;transform-origin:0 0"><g data-p="all"><ellipse data-p="shade" fill="var(--gs,#e9e4dc)" ry="6.5" cy="1"/><g data-p="paper">${PAPER.map((p) => `<g>${p[4] ? `<circle r="7" fill="${p[3]}"/>` : `<path d="M-9 -6H9V6H-9z" fill="${p[3]}"/>`}</g>`).join('')}</g><g data-p="me"><mask id="${id}m" maskUnits="userSpaceOnUse" x="-260" y="-420" width="520" height="460"><path d="M-260-420h520v460h-520z" fill="#fff"/><path data-p="hole"/></mask><g mask="url(#${id}m)"><g id="${id}s" fill="${D}"><path d="M-88 -146H88L99 -128C100.5 -46 60 0 0 0C-57.4 0 -104 -52 -104 -124V-130Q-104 -146 -88 -146z"/><path data-p="curl"/></g><g fill="${M}" transform="translate(0 -8)"><path d="M-88 -146H88L99 -128C100.5 -46 60 0 0 0C-57.4 0 -104 -52 -104 -124V-130Q-104 -146 -88 -146z"/><path data-p="curl2"/></g></g><clipPath id="${id}t"><path data-p="open"/></clipPath><g data-p="talk" clip-path="url(#${id}t)"><path data-p="throat" fill="#742f30"/><path data-p="tongue" fill="#f08d8f"/></g><g data-p="cheeks" fill="${D}"><ellipse cx="-70" cy="-90" rx="9.5" ry="6.5"/><ellipse cx="66" cy="-90" rx="9.5" ry="6.5"/></g>${eyeOf('L')}${eyeOf('R')}</g><g font-family="Fraunces, Georgia, serif" font-weight="600" fill="var(--ink,${INK})"><text data-p="er" x="-150" y="-232" font-size="46" font-style="italic">er…</text><text data-p="z" font-size="40" text-anchor="middle">ə</text></g></g></svg>`;
  parent.appendChild(box);
  const P = {}; box.querySelectorAll('[data-p]').forEach((e) => { P[e.dataset.p] = e; });
  const set = (e, a) => { for (const k in a) { const s = a[k] + ''; if (e['_' + k] !== s) e.setAttribute(k, e['_' + k] = s); } };
  const svg = box.firstChild;

  // Each part: x where it is, v its speed, t where it is going, w how quickly.
  const v = {}, start = { ...STATES.dormant[0][1], x: o.x || 0, y: o.y || 0, size: o.size || 36, shade: o.shade === 0 ? 0 : 1, tx: 0, ty: 0 };
  const flat = (t) => { const r = { ...t }; if (r.curl) { CURL[r.curl].forEach((c, i) => { r['c' + i] = c; }); delete r.curl; } return r; };
  let steps = [], eye = null, free = false, now = o.manual ? 0 : performance.now(), last = now, state = 'dormant', since = now, trip = null, paper = -1, blink = 0, blinks = 0, raf = 0, timer = 0, breath = null, dead = false, sway = 0;
  const less = () => o.less !== undefined ? o.less : root.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const aim = (targets, pace = 1, at = now) => { const f = flat(targets); for (const k in f) steps.push([at + ((k === 'er' && !f[k] ? 0 : PACE[k][1])), k, f[k], (k === 'er' && !f[k] ? 30 : PACE[k][0]) * pace]); };
  const home = flat(start); // where the state itself has each part, before the eyes follow anything
  for (const k in flat(start)) v[k] = { x: flat(start)[k], v: 0, t: flat(start)[k], w: PACE[k][0] };

  // Between two moves nothing ran, so the time is asked for again.
  const wake = () => { if (!o.manual) now = Math.max(now, performance.now()); };
  function to(name) {
    if (dead || !STATES[name] || (name === state && !trip)) return api; // the same again is one “er…”, not two
    wake(); wakeUp(); state = name; since = now; blinks = 0; blink = now + 1500 + Math.random() * 1500; free = false;
    steps = steps.filter((s) => 'x y size shade'.includes(s[1]));
    // Less motion: its eyes are open, or shut, and nothing else has moved.
    if (less() && /peek|nod/.test(name)) { steps = []; STATES[name].forEach((s) => snap(s[1])); aimed(); draw(); if (name === 'nod' && o.asleep) o.asleep(); return api; }
    if (less()) return fade(() => { STATES[name].forEach((s) => { if (s[0] < 1500 || name === 'sleep') snap(s[1]); }); });
    STATES[name].forEach((s) => aim(s[1], s[2], now + s[0]));
    // A sleeper only opens its eyes to say something: nothing else moves.
    if (name === 'done') paper = now + 170;
    run(); return api;
  }
  const snap = (t) => { const f = flat(t); for (const k in f) { v[k].x = v[k].t = home[k] = f[k]; v[k].v = 0; } };
  function fade(change) {
    steps = []; trip = null; paper = -1;
    const a = box.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 90, fill: 'forwards' });
    a.onfinish = () => { if (dead) return; change(); aimed(); draw(); a.cancel(); box.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 130 }); };
    return api;
  }
  function go(x, y, q = {}) {
    if (dead) return api;
    wake(); wakeUp();
    const size = q.size || v.size.t, shade = q.shade === undefined ? 1 : q.shade;
    if (less()) { state = q.then || 'happy'; return fade(() => { snap({ x, y, size, shade }); STATES[state].forEach((s) => snap(s[1])); }); }
    const ax = v.x.x, ay = v.y.x, far = Math.hypot(x - ax, y - ay), t = 380 + 320 * Math.min(1, far / 620);
    const room = Math.max(6, box.getBoundingClientRect().top + (y - ay) / 2 - size * 1.05); // never above the top of the window
    const roll = q.how === 'roll', wide = Math.abs(x - ax) / (far || 1);
    steps = []; state = 'go'; since = now;
    aim(look(roll ? 'scratch' : y < ay ? 'wave' : 'rest', { ...both(roll ? 0.2 : 0), sq: 0.9 }), 1.5);
    aim({ sq: 1, shade }, 1, now + 100); aim({ size }, 1.2, now + (y > ay ? 90 + t * 0.4 : 120));
    trip = { ax, ay, x, y, at: now + 90, t, roll, turn: x < ax ? -1 : 1, bow: (1 - wide * wide) * Math.min(110, far * 0.18), hops: roll || wide < 0.8 ? 1 : clamp(Math.round(far * wide / (size * 4)), 1, 3), high: Math.min((size * 0.45 + far * 0.13) / (wide > 0.8 ? 1.6 : 1), 110, room), from: v.lift.x, then: q.then || 'happy', hop: 0 };
    run(); return api;
  }
  function gaze(px, py) {
    if (dead) return api;
    wake(); eye = px === undefined ? {} : { px, py };
    if (blinks > 3) { blinks = 0; blink ||= now + 1200; } // looked at again: it blinks again
    if (less()) { aimed(); draw(); } else { free = false; run(); }
    return api;
  }
  // Where the eyes go for the place they follow, and the head a very little after them.
  function aimed() {
    if (!eye) return;
    const quiet = less(); if (quiet && FREE[state] === undefined) return;
    let x = 0, y = 0, lean = 0;
    if (eye.px !== undefined) {
      const r = box.getBoundingClientRect(), dx = eye.px - r.left, dy = eye.py - r.top + v.size.x * 0.41, l = Math.hypot(dx, dy) || 1, k = Math.min(1, l / 70);
      x = dx / l * k * EYES[0]; y = dy / l * k * EYES[1]; lean = clamp(dx / 700, -1, 1) * HEAD;
    }
    v.lx.t = x; v.ly.t = y; v.lx.w = v.ly.w = 15;
    if (quiet) { v.lx.x = x; v.ly.x = y; return; }
    v.rot.t = home.rot + lean; if (now - since > 1500) v.rot.w = 7;
  }
  const waits = () => !trip && FREE[state] !== undefined && now - since >= FREE[state];
  function please() {
    wake();
    if (dead || less() || !waits() || v.lidL.t > 0.9) return false;
    Object.assign(v.lidL, { t: 1, w: 46 }); Object.assign(v.lidR, { t: 1, w: 46 }); Object.assign(v.arch, { t: 1, w: 70 }); v.grin.t = 1.18; v.sq.v += 0.9; v.lift.v += 150;
    for (const [k, w] of [['lidL', 30], ['lidR', 30], ['grin', 14]]) steps.push([now + 330, k, home[k], w]);
    steps.push([now + 470, 'arch', home.arch, 40]); blink = now + 2200; run(); return true;
  }

  function tick(t) {
    const dt = clamp((t - last) / 1000, 0, 0.034); now = last = t;
    steps = steps.filter((s) => { if (s[0] > now) return true; v[s[1]].t = home[s[1]] = s[2]; v[s[1]].w = s[3]; if (/^(lx|ly|rot)$/.test(s[1])) free = false; return false; });
    let lean = 0;
    if (trip) {
      const u = clamp((now - trip.at) / trip.t, 0, 1), e = mix(u, soft(u), 0.75), hu = e * trip.hops, h = Math.min(trip.hops - 1, Math.floor(hu)), part = hu - h;
      v.x.t = mix(trip.ax, trip.x, e) + trip.bow * Math.sin(Math.PI * e); v.y.t = mix(trip.ay, trip.y, e);
      v.lift.t = trip.high * 4 * part * (1 - part) * 262 / v.size.x + (h ? 0 : trip.from * (1 - part)); v.x.w = v.y.w = v.lift.w = 120;
      if (h > trip.hop) { trip.hop = h; v.sq.v -= 1.6; }
      if (trip.roll) { v.rot.t = trip.turn * 360 * e; v.rot.w = 40; }
      else { lean = clamp(v.x.v / v.size.x * 1.5, -15, 15); v.rot.t = lean; }
      v.lx.t = clamp(v.x.v / 60, -4, 4); v.ly.t = clamp(v.y.v / 60, -3, 4);
      if (u >= 1) {
        const then = trip.then; v.lift.w = 60; if (trip.roll) { v.rot.x -= trip.turn * 360; v.rot.t = 0; }
        trip = null; v.lift.t = 0; v.sq.v -= 2.4; const sq = v.sq; to(then); if (then !== 'sleep' && then !== 'dormant') steps = steps.filter((s) => s[1] !== 'sq' ); sq.t = 1;
      }
    }
    if (state === 'think') { const s = (now - since) / 1000; v.rot.t = 4 + 2.2 * Math.sin(s * 1.9); v.lx.t = -3 + 3 * soft(Math.sin(s * 0.8 - 1) * 2); v.rot.w = 6; }
    if (eye && !free && waits()) { free = true; aimed(); }
    // Blinks: at uneven times, for the first half a minute. Then it is still.
    if (blink && now > blink) {
      blink = 0;
      if (/happy|rest|think|unsure|found|point|wake|greet|peek/.test(state) && !trip) {
        const back = [home.lidL, home.lidR]; v.lidL.t = v.lidR.t = 1; v.lidL.w = v.lidR.w = 60;
        steps.push([now + 85, 'lidL', back[0], 34], [now + 85, 'lidR', back[1], 34]);
        if (++blinks < 6 || state === 'think') blink = now + (blinks % 3 === 2 ? 320 : 2400 + Math.random() * 3400);
      }
    }
    // The curl trails behind when it travels.
    const sz = v.size.x; v.tx.t = clamp(-v.x.v / sz * 2.2, -26, 26); v.ty.t = clamp(-(v.y.v - v.lift.v * sz / 262) / sz * 2.2, -30, 14);
    let moving = false;
    for (const k in v) {
      const c = v[k], d = c.x - c.t; if (!d && !c.v) continue;
      const b = c.v + c.w * d, e = Math.exp(-c.w * dt), unit = 'talk lidL lidR arch grin wide sq er shade'.includes(k) ? 0.002 : 0.03;
      c.x = c.t + (d + b * dt) * e; c.v = (c.v - c.w * b * dt) * e;
      if (Math.abs(c.x - c.t) < unit && Math.abs(c.v) < unit * 8) { c.x = c.t; c.v = 0; } else moving = true;
    }
    draw();
    return moving || trip || state === 'think' || paper > 0;
  }

  function drawEye(s, cx, lid, sm) {
    const side = s === 'L' ? 1 : -1, y = -107, rx = mix(12.5, 15, sm), ry = mix(17, 19, sm), arch = v.arch.x, lx = v.lx.x, ly = v.ly.x;
    const shut = soft((lid - 0.36) / 0.64), X = cx + lx * (1 - shut), Y = y + ly * (1 - shut);
    // The lid’s edge: a straight, slightly sloping line that curves as it closes, down for sleep and up for joy.
    const edge = mix(y - ry + 2 * ry * lid, mix(y + 1, y + 6, arch), shut), bend = mix(0, mix(11, -17, arch), shut), tilt = 4 * side * (1 - shut);
    const top = Y - ry, low = mix(Y + ry, y + mix(4, 0, arch), shut), r = Math.max(0.1, (low - top) / 2), mid = (low + top) / 2;
    const half = mix(rx + 6, 12, shut), slope = tilt * half / 30;
    const line = `M${n1(cx - half)} ${n1(edge + slope)}Q${n1(cx)} ${n1(edge + bend)} ${n1(cx + half)} ${n1(edge - slope)}`;
    const ball = { cx: n1(X), cy: n1(mid), rx: n1(rx), ry: n1(r) };
    set(P['ink' + s], { ...ball, opacity: n1(1 - soft((shut - 0.85) / 0.15)) }); set(P['ball' + s], ball);
    set(P['clip' + s], { d: lid < 0.005 ? 'M-99-200H99V0H-99z' : line + 'V0H' + n1(cx - half) + 'z' });
    set(P['lid' + s], { d: line + `V-200H${n1(cx - half)}z`, opacity: n1((1 - shut) * soft(lid / 0.06)) });
    // Open, the edge is only as wide as the eye there. Shut, it is the whole drawn line.
    const at = clamp((edge - mid) / r, -1, 1), chord = Math.max(0, rx * Math.sqrt(1 - at * at) - 1.2), reach = mix(chord, 12, soft(shut * 1.6)), off = (X - cx) * (1 - shut), sl = tilt * reach / 30;
    set(P['lash' + s], { d: `M${n1(cx + off - reach)} ${n1(edge + sl)}Q${n1(cx + off)} ${n1(edge + bend)} ${n1(cx + off + reach)} ${n1(edge - sl)}`, 'stroke-width': n1(mix(3.6, mix(5.5, 6, arch), shut) * soft(lid / 0.14)) });
    const under = lid > 0.02 ? edge + rx * 0.5 : -999;
    set(P['glint' + s], { cx: n1(X - rx * 0.3 + lx * 0.35), cy: n1(Math.max(mix(-999, under, soft(lid / 0.1)), Y - ry * 0.4) + ly * 0.3), r: n1(rx * 0.3), opacity: n1(1 - soft(shut * 2.4)) });
  }
  function draw() {
    const size = v.size.x, k = size / 262, sm = clamp((58 - size) / 20, 0, 1), rot = v.rot.x, lift = v.lift.x, going = trip ? 1 : 0;
    box.style.transform = `translate(${n1(v.x.x)}px,${n1(v.y.x)}px)`;
    set(P.all, { transform: `scale(${Math.round(k * 1e4) / 1e4})` });
    const tx = v.tx.x, ty = v.ty.x, pts = HIP.map((p) => p);
    for (let i = 0; i < 5; i++) { const f = (i + 1) * (i + 1) / 25; pts.push([v['c' + i * 2].x + tx * f, v['c' + (i * 2 + 1)].x + ty * f, W[i]]); }
    const d = ribbon(pts); set(P.curl, { d }); set(P.curl2, { d });
    // Leaning, it rolls on its round foot. Stretch follows the way it is going.
    const vx = v.x.v / size, vy = (v.y.v - v.lift.v * k) / size, speed = Math.hypot(vx, vy), st = 1 + Math.min(0.09, speed * 0.007) * (v.x.v || v.y.v ? 1 : 0), a = n1(Math.atan2(vy, vx) * 57.3), r = Math.abs(rot) > 30 ? 0 : 1, tip = clamp(rot, -20, 20) * r, sq = v.sq.x;
    const stretch = speed > 0.4 ? `translate(0 -84) rotate(${a}) scale(${Math.round(st * 1e3) / 1e3} ${Math.round(1e3 / st) / 1e3}) rotate(${-a}) translate(0 84)` : '';
    set(P.me, { transform: `translate(${n1(tip * 1.45)} ${n1(-lift + Math.abs(tip) * 0.12)}) ${stretch} scale(${Math.round(1e3 / sq) / 1e3} ${Math.round(sq * 1e3) / 1e3}) rotate(${n1(rot)} 0 -84)` });
    const up = clamp(lift / 260, 0, 1); set(P.shade, { cx: n1(tip * 1.4), rx: n1((74 - lift * 0.3 > 74 * 0.45 ? 74 - lift * 0.3 : 74 * 0.45) / Math.min(1, sq)), opacity: n1(v.shade.x * (1 - up * 0.6)) });
    // The smile is the hole of the letter.
    const g = v.grin.x, w = mix(44, 50, sm) * v.wide.x, gt = mix(-69, -73, sm), gd = mix(34, 40, sm) * g, dip = 10 * (v.wide.x * 2 - 1), q = Math.min(1, v.wide.x);
    const hole = `M${n1(5 - w)} ${n1(gt)}Q0 ${n1(gt + dip)} ${n1(w - 5)} ${n1(gt)}Q${n1(w + 2)} ${n1(gt - 1)} ${n1(w)} ${n1(gt + 7)}C${n1(w - 8 * q)} ${n1(gt + gd * 0.78)} ${n1(w - 30 * q)} ${n1(gt + gd)} 0 ${n1(gt + gd)}S${n1(8 * q - w)} ${n1(gt + gd * 0.78)} ${n1(-w)} ${n1(gt + 7)}Q${n1(-w - 2)} ${n1(gt - 1)} ${n1(5 - w)} ${n1(gt)}z`;
    set(P.hole, { d: hole }); set(P.throat, { d: hole }); const o = clamp(v.talk.x, 0, 1), oy = n1(gt + gd - (gd + 9) * o); set(P.open, { d: `M-99 ${oy}Q0 ${n1(oy + 14 * (1 - o))} 99 ${oy}V9H-99z` });
    const tw = 30 * v.wide.x, b = gt + gd; set(P.tongue, { d: `M${n1(-tw)} ${n1(b - 5)}Q0 ${n1(b - 26)} ${n1(tw)} ${n1(b - 5)}Q14 ${n1(b)} 0 ${n1(b)}T${n1(-tw)} ${n1(b - 5)}z` });
    set(P.cheeks, { opacity: n1(0.45 * (1 - sm)) });
    drawEye('L', mix(-32, -34, sm), v.lidL.x, sm); drawEye('R', mix(28, 30, sm), v.lidR.x, sm);
    set(P.er, { opacity: size >= 60 ? n1(clamp(v.er.x, 0, 1)) : 0, y: n1(-232 + (1 - v.er.x) * 10) });
    const s = paper > 0 ? (now - paper) / 1000 : -1; if (s > 1.5) paper = -1;
    P.paper.childNodes.forEach((e, i) => {
      const p = PAPER[i], out = 1 - Math.pow(1 - clamp(s / 0.5, 0, 1), 3), on = s < 0 || s > 1.5 ? 0 : Math.min(1, s * 12) * (1 - soft((s - 0.8) / 0.7));
      set(e, { transform: `translate(${n1(p[0] * out)} ${n1(-120 + (p[1] + 120) * out + 45 * Math.max(0, s - 0.35) ** 2)}) rotate(${n1(p[2] + s * 90 * (i % 2 ? 1 : -1))})`, opacity: n1(on) });
    });
  }

  // Asleep: one slow breath, over and over, by the browser itself. Nothing of ours runs.
  function sleepOn() {
    if (breath || less()) return;
    const play = { duration: 4600, iterations: Infinity, easing: 'ease-in-out' };
    breath = [svg.animate([{ transform: 'scale(1,1)' }, { transform: 'scale(.99,1.028)', offset: 0.42 }, { transform: 'scale(1,1)' }], play)];
    if (big()) breath.push(P.z.animate([{ transform: 'translate(-126px,-186px) scale(.6)', opacity: 0 }, { opacity: 0.9, offset: 0.35 }, { opacity: 0.9, offset: 0.6 }, { transform: 'translate(-158px,-262px) scale(1.1)', opacity: 0 }], play));
    if (document.hidden) breath.forEach((b) => b.pause());
  }
  function wakeUp() {
    if (!breath) return;
    const m = new DOMMatrix(getComputedStyle(svg).transform); v.sq.x *= m.d; // carry the breath on, so it doesn’t jump
    breath.forEach((b) => b.cancel()); breath = null;
  }
  function run() { if (!o.manual && !raf && !document.hidden) { clearTimeout(timer); last = performance.now() - 8; raf = requestAnimationFrame(frame); } }
  function frame(t) {
    raf = 0; if (dead) return;
    const busy = step(t);
    if (busy) raf = requestAnimationFrame(frame);
    else { const next = Math.min(...steps.map((s) => s[0]), blink || Infinity, eye && !free && !trip && FREE[state] !== undefined ? since + FREE[state] + 1 : Infinity); if (next < Infinity) timer = setTimeout(run, Math.max(0, next - performance.now())); }
  }
  function step(t) {
    const busy = tick(t);
    if (!busy && !steps.length && /^(dormant|sleep|say|nod|yawn)$/.test(state)) { blink = 0; if (state !== 'say') { if (o.asleep) o.asleep(); else sleepOn(); } }
    return busy;
  }
  const seen = () => { if (breath) breath.forEach((b) => document.hidden ? b.pause() : b.play()); if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else run(); };
  document.addEventListener('visibilitychange', seen);
  set(P.z, { opacity: 0 });
  const pose = () => { const p = {}; for (const k in v) if (!/^(x|y|size|shade|tx|ty)$/.test(k)) p[k] = [v[k].x, v[k].v]; return p; };
  if (o.pose) for (const k in o.pose) Object.assign(v[k], { x: o.pose[k][0], v: o.pose[k][1] });
  const api = { to, go, look: gaze, please, pose, tick: step, el: box, get state() { return state; }, end() { dead = true; cancelAnimationFrame(raf); clearTimeout(timer); document.removeEventListener('visibilitychange', seen); wakeUp(); box.remove(); } };
  if (o.state && o.state !== 'dormant') { STATES[o.state].forEach((s) => snap(s[1])); state = o.state; since = now; blink = now + 2000; }
  draw(); run();
  return api;
}
