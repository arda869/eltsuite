// Shared drawing for boards 16–22. Load after icons.js and appmarks.js.
//   <span data-tile="classes" data-s="28"></span>            an app tile (lighter symbol, board 12)
//   <div data-tb='{"app":"resourcehub","crumbs":["Discover"]}'></div>   a top bar
//   <div data-tb='{"app":"files","file":"Travel words","type":"Flashcards","meta":"Only you"}'></div>
(() => {
  const M = window.APP_MARKS, COL = Object.fromEntries(window.APP_LIST.map(a => [a.k, a.color]));
  const NAME = Object.fromEntries(window.APP_LIST.map(a => [a.k, a.name]));
  COL.home = '#8b3d6b'; NAME.home = 'Home'; COL.flash = '#7a4fa3';
  const tile = (k, s = 28) => {
    const g = Math.round(s * 0.64), sw = (1.15 * 24 / g).toFixed(2);
    return `<span class="tile" style="width:${s}px;height:${s}px;background:${COL[k] || '#33302c'};border-radius:${Math.round(s * 0.28)}px"><svg style="width:${g}px;height:${g}px" viewBox="0 0 24 24" stroke-width="${sw}">${M[k] || ''}</svg></span>`;
  };
  window.R5 = { tile, COL, NAME };
  const ic = n => `<i data-i="${n}"></i>`;
  const bar = o => {
    const right = o.right ?? `<span class="tb-search">${ic('search')}Search</span><span class="tb-ic">${ic('info')}</span><span class="tb-ic" data-apps></span><span class="ava on">A</span>`;
    const left = o.file
      ? `${tile(o.app, 32)}<span class="tl-file"><span class="tl-kick">${NAME[o.app]}${o.path ? ' · ' + o.path : ''}</span><span class="tl-file-name">${o.file}<span class="ftype">${o.type}</span></span></span>`
      : `${tile(o.app, 32)}<span class="tl-txt"><span class="tl-kick">ELT Suite</span><span class="tl-app">${NAME[o.app]}</span></span>${o.crumbs?.length ? `<span class="tl-sep"></span><span class="crumbs">${o.crumbs.map((c, i) => i === o.crumbs.length - 1 ? `<b>${c}</b>` : `${c}<i>/</i>`).join(' ')}</span>` : ''}`;
    return `<div class="tb"><span class="tl">${left}</span>${o.mid ?? ''}<span class="sp"></span>${right}</div>`;
  };
  const APPS = '<svg viewBox="0 0 24 24"><g fill="currentColor">' + [5, 12, 19].flatMap(x => [5, 12, 19].map(y => `<circle cx="${x}" cy="${y}" r="1.7"/>`)).join('') + '</g></svg>';
  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('[data-tb]').forEach(e => { e.outerHTML = bar(JSON.parse(e.dataset.tb)); });
    document.querySelectorAll('[data-tile]').forEach(e => { e.outerHTML = tile(e.dataset.tile, +e.dataset.s || 28); });
    document.querySelectorAll('[data-apps]').forEach(e => { e.innerHTML = APPS; });
    document.querySelectorAll('[data-phone]').forEach(e => {
      const body = e.innerHTML;
      e.outerHTML = `<div class="phone"><div class="phone-screen"><div class="phone-status"><span>9:41</span><span class="isl"></span><span class="sig"><i style="height:5px"></i><i style="height:7px"></i><i style="height:9px"></i><i style="height:11px"></i><span class="bat" style="margin-left:6px"></span></span></div><div class="phone-body">${body}</div><span class="phone-home"></span></div></div>`;
    });
    if (window.paintIcons) paintIcons();
  });
})();
