// Builds the proposed top bars (board 09). One function, so every screen uses the same parts and sizes.
const BI = {
  video: '<path d="M3.5 7.5h11v9h-11z"/><path d="M14.5 10.5l6-3v9l-6-3"/>',
  ai: '<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M18.5 15v4M16.5 17h4"/>',
  pen: '<path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 6l3 3"/>',
  teach: '<rect x="3.5" y="4.5" width="17" height="11" rx="1.5"/><path d="M8 20l4-4 4 4"/>',
  eye: '<path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  screen: '<rect x="3" y="4.5" width="18" height="12" rx="1.5"/><path d="M8.5 20h7M12 16.5V20"/>',
  paper: '<path d="M6 3.5h8l4 4V20.5H6z"/><path d="M14 3.5v4h4M9 12h6M9 15.5h6"/>',
  print: '<path d="M7 8V3.5h10V8"/><rect x="3.5" y="8" width="17" height="8" rx="1.5"/><path d="M7 13.5h10v7H7z"/>',
  comment: '<path d="M4 5h16v10H9l-5 4z"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  more: '<g fill="currentColor" stroke="none"><circle cx="5.5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="18.5" cy="12" r="1.7"/></g>',
  search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>',
  apps: '<g fill="currentColor" stroke="none">' + [5, 12, 19].flatMap(x => [5, 12, 19].map(y => `<circle cx="${x}" cy="${y}" r="1.8"/>`)).join('') + '</g>',
  chevd: '<path d="M6 9l6 6 6-6"/>',
  back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  code: '<path d="M8.5 7l-5 5 5 5M15.5 7l5 5-5 5"/>',
  check: '<circle cx="12" cy="12" r="8.5"/><path d="M8 12.5l2.7 2.7L16 9.8"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 16v4h16v-4"/>',
  keys: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 10h1M9.5 10h1M13 10h1M16.5 10h1M7 14h10"/>',
  save: '<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>',
  export: '<path d="M12 4v11M7 10l5 5 5-5M4 19h16"/>',
  timer: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4.5l3 2M9.5 2.5h5"/>',
  qr: '<rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1"/><rect x="14" y="3.5" width="6.5" height="6.5" rx="1"/><rect x="3.5" y="14" width="6.5" height="6.5" rx="1"/><path d="M14 14h2.5v2.5H14zM18 18h2.5v2.5H18zM14 20.5h2M20.5 14v2"/>',
  full: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
  sync: '<path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5"/><path d="M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5"/>',
  act: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><path d="M17 13.5v7M13.5 17h7"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8v.2"/>',
  history: '<path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.5"/><path d="M4 4v4.5h4.5M12 8v4.5l3 2"/>',
  help: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.6a2.4 2.4 0 1 1 3.3 2.2c-.6.3-.9.8-.9 1.4M12 16.3v.2"/>',
  textsize: '<path d="M3.5 7V5.5h10V7M8.5 5.5v13M12 12v-1.5h8.5V12M16.2 10.5v8"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  user: '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c1.2-3.6 4-5.3 7.5-5.3s6.3 1.7 7.5 5.3"/>',
  out: '<path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10"/>',
  people: '<circle cx="9" cy="8.5" r="3.3"/><path d="M3 19c.9-3.2 3.1-4.7 6-4.7s5.1 1.5 6 4.7"/><path d="M15.5 5.6a3.3 3.3 0 0 1 0 6M17.5 14.6c1.8.6 3 2 3.5 4.4"/>',
  folder: '<path d="M3.5 7.3A1.8 1.8 0 0 1 5.3 5.5h3.9l2 2.3h7.5a1.8 1.8 0 0 1 1.8 1.8v8.6a1.8 1.8 0 0 1-1.8 1.8H5.3a1.8 1.8 0 0 1-1.8-1.8z"/><path d="M3.5 10.8h17"/>',
  hub: '<path d="M4 6.2A1.2 1.2 0 0 1 5.2 5h13.6A1.2 1.2 0 0 1 20 6.2v2.3H4z"/><path d="M5 8.5h14v10.3a1.7 1.7 0 0 1-1.7 1.7H6.7A1.7 1.7 0 0 1 5 18.8z"/><path d="M9.8 12h4.4"/>',
  doc: '<path d="M6 3.5h8l4 4V20.5H6z"/><path d="M14 3.5v4h4M9 12h6M9 15.5h4"/>',
  mic: '<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/>',
  film: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M3.5 9h17M3.5 15h17M8 5v4M16 5v4M8 15v4M16 15v4"/>',
  home: '<path d="M4 11l8-6.5 8 6.5V20H4z"/><path d="M10 20v-5h4v5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
};
const bi = (k, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" ${extra}>${BI[k]}</svg>`;
const CR = `<svg class="cr" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${BI.chevd}</svg>`;
const APP = {
  classes: ['Classes', '#c8764a', null], files: ['My Files', '#3667a6', 'folder'], hub: ['Resource Hub', '#74762f', 'hub'], collab: ['Collab', '#3c6f9e', 'doc'],
  home: ['Home', '#7a3b52', 'home'], rec: ['Recordings', '#9c4636', 'mic'], video: ['Video editor', '#3f7e86', 'film'],
};
// Items: 'dv' divider, 'sp' spacer, or { k: 'c' | 'seg' | 'chip' | 'status' | 'presence', ... }
function item(x) {
  if (x === 'dv') return '<span class="dv"></span>';
  if (x === 'sp') return '<span class="sp"></span>';
  if (typeof x === 'string') return x;
  const nb = x.nb ? ' nb' : '';
  if (x.k === 'seg') return `<span class="seg${nb}">${x.items.map((s, i) => `<span class="${i === x.on ? 'on' : ''} ${s.startsWith('#') ? 'ic' : ''}">${s.startsWith('#') ? bi(s.slice(1)) : s}</span>`).join('')}</span>`;
  if (x.k === 'chip') return `<span class="chipd${nb}">${x.label}${x.menu ? CR : ''}</span>`;
  if (x.k === 'status') return `<span class="status${nb}">${x.dot ? `<i class="${x.dot}"></i>` : ''}${x.label}</span>`;
  if (x.k === 'presence') return `<span class="presence${nb}">${x.people.map(([l, c]) => `<span style="background:${c}">${l}</span>`).join('')}</span>`;
  const cls = ['c', x.ic && !x.label ? 'ic' : '', x.pri ? 'pri' : '', x.ink ? 'ink' : '', x.on ? 'on' : '', x.ghost ? 'ghost' : '', x.dis ? 'dis' : ''].join(' ');
  return `<span class="${cls}${nb}">${x.dot ? `<span class="dot ${x.dot}"></span>` : ''}${x.ic ? bi(x.ic) : ''}${x.label || ''}${x.bdg ? `<span class="bdg">${x.bdg}</span>` : ''}${x.menu ? CR : ''}</span>`;
}
const GLOBAL = ['dv', '<span class="search">' + bi('search') + 'Search<kbd>Ctrl K</kbd></span>', { k: 'c', ic: 'apps', ghost: true }, '<span class="av">A</span>'];
function tb2({ app = 'classes', crumbs = [], status, items = [], dark = false, global = true, shot, extra = '' } = {}) {
  const [name, colour, icon] = APP[app];
  const mark = icon ? `<span class="pm" style="background:${colour}">${bi(icon)}</span>` : `<span data-eltmark="28"></span>`;
  return `<div class="tb2 ${dark ? 'dark' : ''}" ${shot ? `data-shot="${shot}"` : ''}><span class="prod">${mark}<span><small>ELT SUITE</small><b style="color:${dark ? '#fff' : colour}">${name}</b></span></span>
    ${crumbs.length ? `<span class="crumbs">${crumbs.slice(0, -1).map(c => `<span>${c}</span><span>/</span>`).join('')}<b>${crumbs.at(-1)}</b></span>` : ''}
    ${status ? item(status) : ''}<span class="sp"></span>${items.map(item).join('')}${global ? GLOBAL.map(item).join('') : ''}${extra}</div>`;
}
function bmenu(items, style) {
  return `<div class="bmenu" style="${style}">${items.map(m => m === '-' ? '<div class="sepm"></div>' : m.h ? `<div class="mh">${m.h}</div>` : m.nt ? `<div class="nt">${m.nt}</div>` : `<div class="mi ${m.on ? 'on' : ''}">${m.ic ? bi(m.ic) : ''}${m.t}${m.k ? `<small>${m.k}</small>` : ''}</div>`).join('')}</div>`;
}
