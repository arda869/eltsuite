// The lesson plan on paper (and as a PDF): A4 in the house style of our worksheets. The front page and the language
// analysis stand up; the procedure lies on its side, where its table has room. Only what is written is printed.
import { esc, houseBand, houseFoot, sheetCss } from '../lib/worksheetHtml';
import { linesHtml, noteParts } from '../lib/teacherNotes';
import { aimOf, hasWords, itemWritten, minutesOf, PATTERNS, rowMinutes, rowName, runningClock, SIDES, totalMinutes, wayOf, type PlanRow } from '../lib/lessonPlan';
import type { PlanPage } from './usePlanPage';

export type PlanLook = { accent: string; cover: string; origin: string; mono: boolean; size: 'standard' | 'large' | 'xl'; clear: boolean; comments: boolean };

export const AIM_LEAD = 'By the end of the lesson, learners will be better able to…';
export const factLine = (p: PlanPage): [string, string][] => ([
  ['Teacher', p.facts.teacher], ['Date', p.facts.date], ['Time', p.facts.start], ['Length', minutesOf(p.facts.length) ? `${minutesOf(p.facts.length)} minutes` : p.facts.length],
  ['Class', p.facts.klass], ['Level', p.facts.level], ['Learners', p.facts.learners], ['Focus', p.plan.focus.join(', ')],
] as [string, string][]).filter(([, v]) => v.trim());
export const lined = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);
/** What a row says when its task has no notes yet: the instruction learners see. */
export const noteOf = (p: PlanPage, r: PlanRow) => { const n = p.notes[r.id]; return n?.text.trim() ? n : null; };
export const planSections = (p: PlanPage) => {
  const { plan } = p;
  return ([['Subsidiary aims', lined(plan.subaims)], ['Personal aim', lined(plan.personal)], ['Materials', [...p.materials, ...lined(plan.materials)]], ['Class profile', lined(plan.profile)], ['Assumptions', lined(plan.assumptions)]] as [string, string[]][]).filter(([, v]) => v.length);
};

const paras = (s: string | string[]) => (typeof s === 'string' ? lined(s) : s).map((l) => `<p>${esc(l)}</p>`).join('');
const heading = (words: string, id = '') => `<div class="u-head"${id ? ` data-id="${id}"` : ''}><h2>${esc(words)}</h2></div>`;
const row = (name: string, body: string) => `<div class="unit lf"><h3>${esc(name)}</h3><div class="lf-v" data-split>${body}</div></div>`;

function front(p: PlanPage) {
  const { plan } = p, out: string[] = [];
  out.push(`<div class="unit"><dl class="facts">${factLine(p).map(([k, v]) => `<div class="f-${k.toLowerCase()}"><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></div>`);
  if (plan.aim.trim()) out.push(`<div class="unit lf main"><h3>Main aim</h3><div class="lf-v"><p class="lead">${AIM_LEAD}</p>${paras(plan.aim)}</div></div>`);
  for (const [name, list] of planSections(p)) out.push(row(name, paras(list)));
  const bad = plan.problems.filter(hasWords);
  if (bad.length) {
    out.push(heading('Anticipated problems'));
    out.push(`<div class="unit g2 th" data-th><span>Problem</span><span>Solution</span></div>`);
    out.push(...bad.map((x) => `<div class="unit g2"><div data-split>${paras(x.p)}</div><div>${paras(x.s)}</div></div>`));
  }
  const items = plan.language.filter(itemWritten);
  if (items.length) out.push(heading('Language analysis'));
  items.forEach((x) => {
    const sides = SIDES.filter(({ k }) => hasWords([x[k], x.problems[k]]) || (k === 'meaning' && hasWords(x.ccqs)));
    out.push(`<div class="unit lang" data-keep><h3>${esc(x.target || 'Language')}</h3>${x.sentence.trim() ? `<p class="marker"><span>Marker sentence</span>${esc(x.sentence)}</p>` : ''}</div>`);
    if (sides.length) out.push(`<div class="unit g4 th" data-th><span></span><span>Analysis</span><span>Problem</span><span>Solution</span></div>`);
    out.push(...sides.map(({ k, label }) => `<div class="unit g4"><h4>${label}</h4><div data-split>${paras(x[k])}${k === 'meaning' && x.ccqs.trim() ? `<div class="ccq"><span>Concept-checking questions</span>${paras(x.ccqs)}</div>` : ''}</div><div>${paras(x.problems[k]?.p ?? '')}</div><div>${paras(x.problems[k]?.s ?? '')}</div></div>`));
  });
  return out.join('\n');
}

const noteHtml = (p: PlanPage, r: PlanRow) => {
  const n = noteOf(p, r);
  if (!n) return r.instruction ? `<p class="start">${esc(r.instruction)}</p>` : '';
  return noteParts(n).map((x) => (x.label ? `<p class="n-h">${esc(x.label)}</p>` : '') + linesHtml(x.lines)).join('');
};
function procedure(p: PlanPage, comments: boolean) {
  const { plan, stages } = p, clock = runningClock(plan, stages, p.facts.start);
  return stages.map((s) => `<div class="stage" style="--n:${s.rows.length}">
    <div class="c-stage"><h3>${esc(s.name)}</h3></div><div class="c-aim">${paras(aimOf(plan, s))}</div>
    ${s.rows.map((r, i) => {
      const name = rowName(s, r), mins = rowMinutes(plan, r);
      return `<div class="r" style="--r:${i + 1}"><div class="c-time">${clock[r.id] ? `<b>${clock[r.id]}</b>` : ''}${mins ? `<span>${mins} min</span>` : ''}</div><div class="c-do" data-split>${name ? `<p class="t"><b>${r.no}</b>${esc(name)}</p>` : ''}${noteHtml(p, r)}</div><div class="c-way">${wayOf(plan, r).join('<br>')}</div>${comments ? '<div class="c-com"></div>' : ''}</div>`;
    }).join('')}</div>`).join('\n');
}

const css = (o: PlanLook) => {
  const k = o.size === 'xl' ? 1.4 : o.size === 'large' ? 1.2 : 1;
  // Larger text gives its room to the Procedure, not to the columns beside it.
  const mm = (at: number, least: number) => `${Math.max(least, at / k).toFixed(1)}mm`;
  const cols = o.comments ? `${mm(17, 14.5)} ${mm(31, 25)} ${mm(42, 30)} minmax(0, 1fr) ${mm(21, 18)} ${mm(50, 34)}` : `${mm(18, 15)} ${mm(36, 27)} ${mm(54, 38)} minmax(0, 1fr) ${mm(24, 19)}`;
  return `
.band-over { margin: 0 0 1mm; font: 800 7pt/1.2 Karla, sans-serif; letter-spacing: .14em; text-transform: uppercase; color: var(--accent-ink); }
.body { flex: 1; min-height: 0; overflow: hidden; margin: 7mm var(--side) 0; } .page.later > .body { margin-top: 12mm; } .page.land > .body { margin-top: 11mm; }
.body > * { zoom: ${k}; }
.body p { margin: 0; } .body p + p { margin-top: 1.1mm; }
.body h3, .body h4 { margin: 0; font: 800 8.6pt/1.35 Karla, sans-serif; color: var(--accent-ink); }
.body .unit { padding: 0; overflow-wrap: anywhere; }
.facts { display: grid; grid-template-columns: 1.1fr 1.35fr .8fr 1.05fr; margin: 0 0 3mm; border-top: .5pt solid #d6d3cd; border-left: .5pt solid #d6d3cd; }
.facts > div:last-child:nth-child(4n + 1) { grid-column: 1 / -1; } .facts > div:last-child:nth-child(4n + 2) { grid-column: 2 / -1; } .facts > div:last-child:nth-child(4n + 3) { grid-column: 3 / -1; }
.facts > div { min-width: 0; padding: 1.5mm 2.4mm 1.8mm; border-right: .5pt solid #d6d3cd; border-bottom: .5pt solid #d6d3cd; }
.facts dt { font: 700 6.8pt/1.3 Karla, sans-serif; color: var(--muted); } .facts dd { margin: .2mm 0 0; line-height: 1.35; }
.lf { display: grid; grid-template-columns: 34mm minmax(0, 1fr); gap: 0 5mm; padding: 2.8mm 0 3mm !important; border-top: .5pt solid #d6d3cd; } .unit:has(> .facts) + .lf { border-top: 0; }
.lf > h3 { padding-top: .45mm; } .lf .lead { color: var(--muted); font-style: italic; } .lf .lead + p { margin-top: .4mm; } .lf.main p:not(.lead) { font-size: 1.1em; font-weight: 500; }

.u-head { padding: 5.5mm 0 1.8mm; } .body > .u-head:first-child { padding-top: 0; }
.u-head h2 { display: flex; align-items: center; gap: 2.5mm; margin: 0; font: 800 10.5pt/1.3 Karla, sans-serif; letter-spacing: .04em; text-transform: uppercase; color: var(--accent-ink); }
.u-head h2::after { content: ''; flex: 1; height: 1.4pt; background: var(--accent); }
.g2, .g4 { display: grid; border-bottom: .5pt solid #d6d3cd; } .g2 { grid-template-columns: 1fr 1fr; } .g4 { grid-template-columns: 27mm minmax(0, 1.65fr) minmax(0, 1fr) minmax(0, 1fr); }
.g2 > *, .g4 > * { min-width: 0; padding: 2mm 3mm 2.2mm; } .g2 > :first-child, .g4 > :first-child { padding-left: 0; } .g2 > * + *, .g4 > * + * { border-left: .5pt solid #d6d3cd; }
.th { border-bottom-color: #a9a49d; } .th > * { padding-top: 0; padding-bottom: 1.1mm; font: 700 7.4pt/1.3 Karla, sans-serif; color: var(--muted); border-left: 0 !important; }
.g4 > div { font-size: .95em; line-height: 1.45; }
.lang { padding: 1mm 0 3mm !important; } .g4 + .lang { padding-top: 6mm !important; } .lang h3 { font-size: 11pt; color: var(--ink); } .lang .marker { margin-top: 1mm; font-size: 1.1em; font-style: italic; } .marker span { margin-right: 2.4mm; font: 700 7.4pt/1 Karla, sans-serif; color: var(--muted); }
.ccq { margin-top: 1.8mm; } .ccq > span { display: block; font: 700 7.4pt/1.4 Karla, sans-serif; color: var(--muted); } .ccq p + p { margin-top: .2mm; }
.steps-h, .stage { display: grid; grid-template-columns: ${cols}; }
.steps-h { border-bottom: .8pt solid #a9a49d; } .steps-h > span { padding: 0 2.6mm 1.2mm; font: 700 7.6pt/1.3 Karla, sans-serif; color: var(--muted); } .steps-h > span:first-child { padding-left: 0; }
.stage { border-bottom: .5pt solid #a9a49d; font-size: .96em; line-height: 1.46; } .stage .r { display: contents; }
.stage .r > div, .c-stage, .c-aim { min-width: 0; padding: 2.1mm 2.6mm 2.4mm; border-left: .5pt solid #d6d3cd; overflow-wrap: anywhere; } .stage .r > .c-time { padding-left: 0; border-left: 0; }
.stage .r + .r > div { border-top: .5pt solid #d6d3cd; }
.stage .r > div { grid-row: var(--r); } .c-stage { grid-area: 1 / 2 / span var(--n) / 3; } .c-aim { grid-area: 1 / 3 / span var(--n) / 4; }
.r > .c-time { grid-column: 1; font: 500 8.4pt/1.4 Karla, sans-serif; } .c-time b { display: block; font-weight: 800; } .r > .c-do { grid-column: 4; } .r > .c-way { grid-column: 5; font: 700 8.4pt/1.4 Karla, sans-serif; } .r > .c-com { grid-column: 6; }
.stage h3 { font-size: 9pt; } .stage h3 small { display: block; font: 500 7.4pt/1.4 Karla, sans-serif; color: var(--muted); }
.c-do .t { font: 700 8.6pt/1.45 Karla, sans-serif; } .c-do .t b { margin-right: 1.6mm; font-weight: 800; color: var(--accent-ink); } .c-do .start { color: var(--muted); }
.c-do .n-h { margin-top: 1.4mm; font: 700 8.4pt/1.4 Karla, sans-serif; } .c-do > .n-h:first-child { margin-top: 0; }
.c-do .tn-li { display: grid; grid-template-columns: minmax(5mm, max-content) minmax(0, 1fr); } .c-do .tn-li > :first-child { padding-right: 1.2mm; } .c-do .tn-li + .tn-li { margin-top: .5mm; } .c-do p + .tn-li, .c-do .tn-li + p { margin-top: 1mm; }
.end { display: flex; justify-content: space-between; gap: 6mm; padding-top: 2.4mm; font: 500 7.8pt/1.4 Karla, sans-serif; color: var(--muted); } .end b { color: var(--ink); font-weight: 800; } .end .key { display: flex; flex-wrap: wrap; gap: 0 5mm; }
`;
};

// Lays the units out page by page. A row stays whole; a stage longer than the page goes on over the page with its
// name again, and only a single row that no page could hold is divided, between its lines.
const script = `
(function () {
  var ua = navigator.userAgent, ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (ios || (/AppleWebKit/.test(ua) && !/Chrome|Chromium|Edg|OPR|Android/.test(ua))) document.documentElement.className += ' wk';
  if (!window.CSS || !CSS.supports('page', 'land')) document.documentElement.className += ' noland';
  var pages = document.getElementById('pages');
  function html(id) { return document.getElementById(id).innerHTML; }
  function kids(id) { return [].slice.call(document.getElementById(id).content.children).map(function (n) { return document.importNode(n, true); }); }
  function newPage(cls, band) {
    var p = document.createElement('div');
    p.className = 'page ' + cls + (band ? '' : ' later');
    p.innerHTML = (band ? html('band') : '') + '<div class="body"></div>' + html('foot');
    pages.appendChild(p);
    return p.querySelector('.body');
  }
  function over(body) { return body.scrollHeight > body.clientHeight + 1; }
  // A row no page could hold: its lines go on in a second row like it.
  function divide(el, body) {
    var from = el.querySelector('[data-split]') || el, rest = el.cloneNode(true), to = rest.matches('[data-split]') ? rest : rest.querySelector('[data-split]') || rest;
    to.innerHTML = '';
    while (over(body) && from.children.length > 1) to.insertBefore(from.lastElementChild, to.firstChild);
    if (over(body)) for (var z = 95; z >= 45 && over(body); z -= 5) el.style.fontSize = z + '%';
    [].forEach.call(rest.children, function (c) { if (c !== to && !c.contains(to)) c.innerHTML = ''; });
    return to.children.length ? rest : null;
  }
  function front() {
    var body = newPage('', true), th = null, list = kids('front');
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      if (el.hasAttribute('data-th')) th = el; else if (!/g2|g4/.test(el.className)) th = null;
      body.appendChild(el);
      if (!over(body)) continue;
      // Headings and table heads go to the next page with the row they belong to.
      var take = [el];
      while (body.children.length > take.length) { var up = body.children[body.children.length - 1 - take.length]; if (!up.matches('.u-head, [data-th], [data-keep]')) break; take.unshift(up); }
      if (body.children.length > take.length) {
        take.forEach(function (n) { n.remove(); });
        body = newPage('', false);
        if (th && take.indexOf(th) < 0 && /g2|g4/.test(el.className)) body.appendChild(th.cloneNode(true));
        take.forEach(function (n) { body.appendChild(n); });
      }
      if (over(body)) { var rest = divide(el, body); if (rest) list.splice(i + 1, 0, rest); }
    }
  }
  function steps() {
    var stages = kids('steps'), body = null;
    if (!stages.length) return;
    function open(first) {
      body = newPage('land', false);
      if (first) body.insertAdjacentHTML('beforeend', html('steps-title'));
      body.insertAdjacentHTML('beforeend', html('steps-head'));
    }
    // How tall what is written in a cell is, not the cell.
    function inner(c) { var a = c.firstElementChild, z = c.lastElementChild; return a ? z.getBoundingClientRect().bottom - a.getBoundingClientRect().top : 0; }
    function rows(s) { return [].slice.call(s.querySelectorAll('.r')); }
    function number(s) { var r = rows(s); s.style.setProperty('--n', r.length); r.forEach(function (x, i) { x.style.setProperty('--r', i + 1); }); }
    function more(s) { var c = s.cloneNode(false); c.appendChild(s.querySelector('.c-stage').cloneNode(true)); c.insertAdjacentHTML('beforeend', '<div class="c-aim"></div>'); if (!c.querySelector('h3 small')) c.querySelector('h3').insertAdjacentHTML('beforeend', '<small>continued</small>'); return c; }
    open(true);
    for (var i = 0; i < stages.length; i++) {
      var s = stages[i], fresh = !body.querySelector('.stage');
      body.appendChild(s);
      if (!over(body)) continue;
      var next = more(s), moved = [];
      while (over(body) && rows(s).length > 1) { var r = rows(s).pop(); r.remove(); moved.unshift(r); number(s); }
      if (over(body)) {
        // Not even one row fits: all of it starts the next page. On a page of its own it is divided, and so is a
        // row most of a page long, or longer, when there is room here for a good part of it.
        var tall = body.clientHeight, room = body.getBoundingClientRect().bottom - s.getBoundingClientRect().top;
        var part = !fresh && room > tall * .4 && inner(rows(s)[0].querySelector('.c-do')) > tall * .8 && inner(s.querySelector('.c-aim')) < room * .8;
        if (!fresh && !part) { moved.forEach(function (m) { s.appendChild(m); }); number(s); s.remove(); open(false); i--; continue; }
        var rest = divide(rows(s)[0], body);
        if (rest) moved.unshift(rest);
      }
      if (moved.length) { moved.forEach(function (m) { next.appendChild(m); }); number(next); stages.splice(i + 1, 0, next); open(false); }
    }
    body.insertAdjacentHTML('beforeend', html('end'));
    if (over(body)) { var end = body.lastElementChild; end.remove(); body.style.overflow = 'visible'; body.appendChild(end); end.style.cssText = 'position:absolute;left:var(--side);right:var(--side);bottom:12mm'; }
  }
  var done = false;
  function go() {
    if (done) return; done = true;
    front(); steps();
    var all = pages.querySelectorAll('.page');
    [].forEach.call(all, function (p, i) { p.querySelector('.pn').textContent = (i + 1) + ' / ' + all.length; });
    document.getElementById('status').textContent = all.length + (all.length === 1 ? ' page' : ' pages');
    window.__laidOut = true;
    if (window.__autoPrint) setTimeout(function () { window.print(); }, 120);
  }
  Promise.all(['400 10pt Fraunces', '500 10pt Fraunces', 'italic 400 10pt Fraunces', '500 10pt Karla', '700 10pt Karla', '800 10pt Karla', '400 10pt "Atkinson Hyperlegible"'].map(function (f) { return document.fonts.load(f, 'aɪ–’'); })).then(function () { return document.fonts.ready; }).then(go, go);
  setTimeout(go, 4000);
})();`;

export function planHtml(p: PlanPage, o: PlanLook) {
  const { klass, level } = p.facts, total = totalMinutes(p.plan, p.stages);
  const look = { accent: o.accent, cover: o.cover, mono: o.mono, clear: o.clear, origin: o.origin, className: klass, level, header: false, key: false, columns: 1 as const, paper: 'A4' as const };
  const used = PATTERNS.filter((x) => p.stages.some((s) => s.rows.some((r) => wayOf(p.plan, r).includes(x.v))));
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(p.title)} · Lesson plan</title>${o.clear ? '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:ital,wght@0,400;0,700;1,400&display=block">' : ''}
<style>${sheetCss(look)}${css(o)}</style></head><body>
<div class="toolbar"><span id="status">Laying out the pages…</span><button onclick="window.print()">Print or save as PDF</button></div>
<div id="pages"></div>
<template id="band">${houseBand(p.title, 'Lesson plan', look)}</template>
<template id="foot">${houseFoot([klass, p.title, 'Lesson plan'].filter(Boolean).join(' · '))}</template>
<template id="front">${front(p)}</template>
<template id="steps-title">${heading('Procedure')}</template>
<template id="steps-head"><div class="steps-h"><span>Time</span><span>Stage</span><span>Stage aim</span><span>Procedure</span><span>Interaction</span>${o.comments ? '<span>Tutor’s comments</span>' : ''}</div></template>
<template id="steps">${procedure(p, o.comments)}</template>
<template id="end"><div class="end"><span>${total ? `Total: <b>${total} minutes</b>` : ''}</span><span class="key">${used.map((x) => `<span><b>${x.v}</b> ${x.what.toLowerCase()}</span>`).join('')}</span></div></template>
<script>${script}</script>
</body></html>`;
}
