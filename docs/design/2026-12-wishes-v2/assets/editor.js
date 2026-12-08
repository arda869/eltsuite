// The lesson editor shell, drawn from captures of the live app (before/editor-*.png). Every control here
// exists today, in the place it is today. Proposed changes are passed in and drawn with a dashed blue
// outline (.newbox / .newmark) so they can't be mistaken for what is already live.
const SV = {
  video: '<path d="M3 7h12v10H3z"/><path d="M15 10l6-3v10l-6-3"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.4 2.3c-.6.3-.9.8-.9 1.4v.3M12 16.8v.2"/>',
  apps: '<g fill="currentColor" stroke="none">' + [5, 12, 19].flatMap(x => [5, 12, 19].map(y => `<circle cx="${x}" cy="${y}" r="1.8"/>`)).join('') + '</g>',
  pen: '<path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 6l3 3"/>',
  comment: '<path d="M4 5h16v10H9l-5 4z"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1" fill="currentColor"/><circle cx="4.5" cy="12" r="1" fill="currentColor"/><circle cx="4.5" cy="18" r="1" fill="currentColor"/>',
  olist: '<path d="M10 6h10M10 12h10M10 18h10"/><path d="M4 4.5h1.5V9M4 14h2.5L4 18h2.8"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  ref: '<circle cx="6" cy="12" r="3"/><path d="M11 12h9M17 9l3 3-3 3"/>',
  q: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.4 2.3c-.6.3-.9.8-.9 1.4M12 16.5v.2"/>',
  pron: '<path d="M3 15c2-6 4-6 6 0s4 6 6 0 3-5 6-2"/><circle cx="18" cy="6" r="1.4" fill="currentColor"/>',
  grid: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M17 14v6M14 17h6"/>',
  table: '<rect x="3.5" y="5" width="17" height="14" rx="1.5"/><path d="M3.5 10h17M9 10v9M15 10v9"/>',
  smile: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0"/><circle cx="9" cy="10" r=".9" fill="currentColor"/><circle cx="15" cy="10" r=".9" fill="currentColor"/>',
  addbox: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 8v8M8 12h8"/>',
  hl: '<path d="M5 17l3-1 9-9-2-2-9 9z"/>',
  arrowne: '<path d="M7 17L17 7M9 7h8v8"/>',
  back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  aimark: '<path d="M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/><path d="M5 4v3M3.5 5.5h3"/>',
  files: '<path d="M3.5 7.3A1.8 1.8 0 0 1 5.3 5.5h3.9l2 2.3h7.5a1.8 1.8 0 0 1 1.8 1.8v8.6a1.8 1.8 0 0 1-1.8 1.8H5.3a1.8 1.8 0 0 1-1.8-1.8z"/><path d="M3.5 10.8h17"/>',
  chevl: '<path d="M15 6l-6 6 6 6"/>',
  chevr: '<path d="M9 6l6 6-6 6"/>',
  hub: '<path d="M4 6.2A1.2 1.2 0 0 1 5.2 5h13.6A1.2 1.2 0 0 1 20 6.2v2.3H4z"/><path d="M5 8.5h14v10.3a1.7 1.7 0 0 1-1.7 1.7H6.7A1.7 1.7 0 0 1 5 18.8z"/><path d="M9.8 12h4.4"/><path d="M8 3.2h8"/>',
};
const sv = (k, s = 16, extra = '') => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" ${extra}>${SV[k]}</svg>`;

// Product marks and colours from AppGrid.tsx (Classes uses the ELT Suite mark in its own bar).
const PROD = {
  classes: { name: 'Classes', colour: '#c8764a', mark: `<span data-eltmark="28"></span>` },
  lesson: { name: 'My Files', colour: '#3667a6', mark: `<span class="pm" style="background:#3667a6">${sv('files', 19)}</span>` },
  hub: { name: 'Resource Hub', colour: '#74762f', mark: `<span class="pm" style="background:#74762f">${sv('hub', 19)}</span>` },
};
const CRUMB = { classes: ['Classes', 'B1 Evening', 'Talk about last weekend'], lesson: ['My Files', 'Talk about last weekend'], hub: ['Resource Hub', 'Editor'] };

// The task toolbar as it is live (TaskEditor), in its default order. Teachers can still show, hide and move
// any tool into More (toolbarPrefs.ts); nothing here is removed.
function toolbar(compact) {
  const t = (inner, cls = '') => `<span class="tb ${cls}">${inner}</span>`;
  const main = [
    t('<b style="font:700 13px var(--sans)">B</b>'), t('<i style="font:italic 600 13px var(--serif)">I</i>'), t('<u style="font:600 13px var(--sans)">U</u>'),
    t('<span style="font:700 13px var(--sans);border-bottom:2.5px solid #d98f63;line-height:1">A</span>'), t(sv('hl') + '<i style="position:absolute;left:19px;bottom:9px;width:9px;height:3px;background:#f3d65a"></i>'), t('▾', 'sm'),
    t('<b style="font:700 12px var(--sans)">H</b>'), t(sv('list')), t(sv('olist')), t(sv('link')), t(sv('ref')),
  ];
  const rest = [`<span class="tsep"></span>`, t(sv('q') + '<span style="font-size:9px;margin-left:1px">⌄</span>'), t(sv('pron')), t(sv('grid')), `<span class="tsep"></span>`,
    t('<s style="font:600 12px var(--sans)">S</s>'), t(sv('table')), t('<span style="font:600 12px var(--sans);text-decoration:underline">Aa</span>'), t(sv('smile')), t(sv('addbox')), t(sv('chevl'))];
  return `<div class="tbar">${main.join('')}${compact ? t('›') : rest.join('')}</div>`;
}
function notes() {
  return `<div class="notes-p"><div class="nh"><b>NOTES</b>Only you see these<span>▾</span></div><div class="ntb">${['<b>B</b>', '<i style="font-family:var(--serif)">I</i>', '<u>U</u>', '<span style="border-bottom:2.5px solid #d98f63">A</span>', sv('hl'), '▾', '<b style="font-family:var(--serif)">H</b>', '•', '1.', sv('arrowne', 14)].map(x => `<span class="tb" style="font:600 13px var(--sans)">${x}</span>`).join('')}</div><div class="ph">Click to add notes</div></div>`;
}

// Right panel: each context keeps its own folds, by their live names. Proposed (row 20): the same folds as
// tabs, so nothing needs scrolling. o.folds = true draws the live folds instead.
const PANES = {
  classes: [['users', 'Who sees this'], ['layers', 'Layout'], ['checkc', 'Checking'], ['history', 'History and tips']],
  lesson: [['users', 'Who sees this'], ['layers', 'Layout'], ['paper', 'On paper'], ['history', 'History and tips']],
  hub: [['users', 'Who sees this'], ['task', 'Versions'], ['paper', 'On paper'], ['checkc', 'Readiness', 6]],
};
function whoSees(ctx, v) {
  if (ctx === 'hub') return `<div class="seg3"><span class="on">Learners</span><span>Teachers only</span></div><p>Printed for learners and copied to Classes as a task.</p>`;
  return `<div class="seg3"><span class="on">Everyone</span><span>Groups</span><span>Learners</span></div>
    <h5>Versions</h5><p>Learners always see one task here, with the same title.</p>
    ${v ? `<div class="seg3"><span class="${v === 'A' ? 'on' : ''}">Learner A</span><span class="${v === 'B' ? 'on' : ''}">Learner B</span></div>` : `<span class="sbtn2">Make version B</span><span class="sbtn2">Make level versions</span>`}`;
}
function insp(o) {
  const ctx = o.ctx;
  if (o.folds) return `<div class="insp"><h5>Who sees this <span style="font-size:13px;color:var(--muted)">⌄</span></h5>${whoSees(ctx, o.version)}${PANES[ctx].slice(1).map(([, n, b]) => `<div class="fold">${n}${b ? ` <span class="itabs" style="display:inline"><span class="bdg" style="position:static">${b}</span></span>` : ''}${sv('chevr', 14)}</div>`).join('')}</div>`;
  const tab = o.tab || 0;
  const body = tab === 0 ? whoSees(ctx, o.version) : (o.pane || '');
  return `<div class="insp"><div class="itabs ${o.markTabs ? 'newbox' : ''}">${PANES[ctx].map(([i, n, b], k) => `<span class="${k === tab ? 'on' : ''}"><i data-i="${i}"></i>${n}${b ? `<span class="bdg">${b}</span>` : ''}</span>`).join('')}</div>
    <h5>${PANES[ctx][tab][1]}</h5>${body}${ctx === 'hub' && tab === 0 ? `<a style="font-size:12px;color:var(--ink);margin-top:8px;text-decoration:underline">Remove this task</a>` : ''}</div>`;
}

function topbar(o) {
  const p = PROD[o.ctx], c = CRUMB[o.ctx];
  const save = o.save === 'err' ? `<span class="saved err">Not saved</span>` : o.save === 'ing' ? `<span class="saved">Saving…</span>` : `<span class="saved">Saved</span>`;
  let mid = '', right = '';
  if (o.ctx === 'classes') {
    mid = `<span class="vroom">${sv('video', 13)}Video room on its way</span><span class="lbtn">${sv('aimark')}AI tools <span style="font-size:10px">⌄</span></span><span class="lbtn ic">•••</span>`;
    right = `<span class="vseg"><span class="${o.paper ? '' : 'on'}"><i data-i="screen" data-s="16"></i></span><span class="${o.paper ? 'on' : ''}"><i data-i="paper" data-s="16"></i></span></span>${o.paper ? `<span class="lbtn grey">Print or PDF</span>` : ''}${save}<span class="lbtn">${sv('pen')}Editing <span style="font-size:9px">▼</span></span><span class="lbtn ic" style="font:600 13px var(--sans)">Tт</span>`;
  } else if (o.ctx === 'lesson') {
    mid = `<span class="lbtn">${sv('aimark')}AI tools <span style="font-size:9px">▼</span></span><span class="lbtn">Lesson <span style="font-size:9px">▼</span></span>`;
    right = `<span class="vseg"><span class="${o.paper ? '' : 'on'}">Digital</span><span class="${o.paper ? 'on' : ''}">Paper</span><span>Learner preview</span></span><span class="lbtn ic" style="font:600 13px var(--sans)">Tт</span><span class="lbtn">${sv('comment', 14)}Comments</span><span class="lbtn acc">${sv('lock', 14)}Share</span>`;
  }
  return `<div class="gbar"><span class="prod">${p.mark}<span><small>ELT SUITE</small><b style="color:${p.colour}">${p.name}</b></span></span>
    <span class="crumbs">${c.slice(0, -1).map(x => `<span>${x}</span><span>/</span>`).join('')}<b>${c.at(-1)}</b></span>${mid}<span class="sp"></span>${right}
    <span class="gsearch"><i data-i="search"></i>Search</span><span class="gico">${sv('help', 20)}</span><span class="gico">${sv('apps', 20)}</span><span class="avatar">A</span></div>`
    + (o.ctx === 'hub' ? `<div class="hbar"><span style="color:var(--ink)">${sv('back', 18)}</span><span class="kick">OTP · B1</span><span class="draft">Draft</span>${save}<span>Not published yet</span><span class="sp" style="flex:1"></span>
      <span class="lbtn">SuiteScript task</span><span class="lbtn">SuiteScript activity</span><span class="vseg"><span class="${o.paper ? '' : 'on'}">Digital</span><span class="${o.paper ? 'on' : ''}">Paper</span><span>Details</span><span>History</span></span>
      <span class="need">Add a level. +2 more</span><span class="lbtn dis">Send for review</span><span class="lbtn grey">Save draft</span><span class="lbtn ic">•••</span></div>` : '<div></div>');
}

function taskCard(o) {
  const body = o.body ?? `Walk around the class. Ask your classmates. Write a name for each one.
    <div class="inline-el" style="${o.editing ? 'border-color:var(--accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 18%,transparent)' : ''}"><div class="ih"><span>Find someone who</span><span>${o.editing ? 'Editing' : ''}</span></div>
    ${['… ' + (o.editing ? '<span class="gap edit">went</span>' : '<span class="gap">went</span>') + ' to the cinema', '… cooked something new', '… met an old friend'].map(t => `<div style="padding:5px 0;border-bottom:1px solid #e2e0dc">${t}</div>`).join('')}</div>`;
  return `<div class="tcard">${o.paper && o.ctx !== 'hub' ? `<div class="onpaper"><span class="k">ON PAPER</span><span>Show it</span><span class="sel">On paper and on screen<i data-i="chevd"></i></span><span><span class="cbx"></span>A different instruction on paper</span></div>` : ''}
    <div class="thead"><span class="aid-add"><i data-i="plus"></i>Add an activity type</span><div class="ttitle">${o.title || 'Find someone who'}</div><div class="tinstr">${o.instr || 'Walk around the class.'}</div></div>
    ${toolbar(o.paper)}<div class="tbody">${body}</div>${o.inCard || ''}</div>`;
}

function shell(o = {}) {
  o.ctx = o.ctx || 'classes';
  const outline = o.ctx === 'hub'
    ? `<h4>Talk about last weekend</h4><div class="ot"><span class="n lk">${sv('lock', 12)}</span>Teacher notes</div><div class="ot ${o.task === 1 ? '' : 'on'}"><span class="n">1</span>${o.title || 'Find someone who'}<span class="ab">A · B</span></div><div class="ot"><span class="n">2</span>Report back</div><div class="ot"><span class="n lk">${sv('lock', 12)}</span>Answer key</div>`
    : `<h4>Talk about last weekend</h4><div class="ot"><span class="n">1</span>Warm up</div><div class="ot on"><span class="n">2</span>${o.title || 'Find someone who'}${o.version || o.ab ? '<span class="ab">A · B</span>' : ''}</div><div class="ot"><span class="n">3</span>Report back</div>`;
  const centre = o.paper
    ? `<div class="split" style="grid-template-columns:${o.ratio || '1fr 12px 1fr'}"><div class="paperbox"><div class="pbar"><span class="vseg"><span class="on">Fit width</span><span>Whole page</span></span><span class="sp" style="flex:1"></span>${o.ctx === 'lesson' ? 'Click a task to edit it' : '<span class="lbtn" style="height:30px">Expand page</span>'}</div><div class="mini-page"><div class="mini-band"><div class="l"><i></i><b>Talk about last weekend</b></div><div class="r" style="position:relative"><span style="position:absolute;right:8px;bottom:8px;background:#fff;border-radius:4px;padding:3px 7px;font:800 10px var(--sans);display:flex;align-items:center;gap:4px"><span data-eltmark="11"></span>ELT Suite</span></div></div>${o.page || `<div style="margin:14px 30px 0;border:2.5px solid var(--accent);border-radius:6px;padding:8px 10px"><div style="font:700 10px var(--sans)"><span style="color:var(--accent-text)">1</span> Walk around the class.</div>${Array.from({ length: 4 }, (_, i) => `<span class="wrapline" style="margin:7px 0;width:${[80, 70, 88, 60][i]}%"></span>`).join('')}</div><div style="margin:4px 30px;border:1px dashed #d6d3cd;text-align:center;font:600 9px var(--sans);color:var(--muted);padding:6px">+ Add a task</div>`}</div></div><div class="grip ${o.markGrip ? 'newbox' : ''}"><i></i></div>${taskCard(o)}</div>`
    : taskCard(o);
  const insCol = o.paper ? '0px' : '286px';
  return `<div class="ed ${o.narrow ? 'narrow' : ''}" ${o.shot ? `data-shot="${o.shot}"` : ''}>${topbar(o)}
    <div class="ed-body" style="grid-template-columns:${o.narrow ? '0 1fr 0' : `237px 1fr ${insCol}`}"><div class="outline" style="${o.narrow ? 'display:none' : ''}">${outline}</div>
      <div class="centre"><span class="handle-l">${sv('chevl', 14)}</span><span class="handle-r">${sv(o.paper ? 'chevl' : 'chevr', 14)}</span>${o.banner || ''}${centre}${notes()}</div>${o.paper || o.narrow ? '<div></div>' : insp(o)}</div>
    <div class="messages"><span style="left:16px;display:grid;position:absolute">${sv('comment', 13)}</span>Messages</div>${o.extra || ''}</div>`;
}

// The picture popover as it is live (Picture.tsx). o.size replaces only the Size row with the proposed block.
function picPop(o = {}) {
  const seg = (a, on) => `<div class="seg4">${a.map((x, i) => `<span class="${i === on ? 'on' : ''}">${x}</span>`).join('')}</div>`;
  const size = o.size || `<div class="rl">Size</div>${seg(['Small', 'Medium', 'Large', 'Full width'], 1)}`;
  const rest = [
    `<div class="rl">Label</div>${seg(['None', '1, 2, 3', 'a, b, c', 'A, B, C', 'i, ii, iii'], 0)}`,
    `<div class="rl">Words on it</div><span class="btnw">+ Add a label</span>`,
    `<div class="rl">Cover</div>${seg(['None', 'Until clicked', 'Boxes'], 0)}`,
    `<div class="rl">Black-and-white print</div><span class="btnw" style="justify-self:start;padding:0 10px;width:max-content">Add a black-and-white version</span>`,
  ];
  return `<div class="picpop" style="${o.style || ''}"><span class="pt">PICTURE</span>${size}${(o.short ? rest.slice(0, o.short) : rest).join('')}${o.short ? `<div class="hint" style="text-align:center;margin-top:4px">${['Label', 'Words on it', 'Cover', 'Black-and-white print', 'Description', 'Crop and colour', 'Remove'].slice(o.short).join(', ')}: unchanged</div>` : ''}</div>`;
}
