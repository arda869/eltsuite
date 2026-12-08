// Draws a row card for each <div data-row="N"> from window.ROWS (tools/rows.mjs) and window.MOCK[N] (the board's mocks).
// Runs before icons.js swaps the icons in, because it is placed at the end of <body>.
function rowCards() {
  const pat = { picker: 'Picker window', stepper: 'Steady dialog', toast: 'Toast', assist: 'AI assistant window', people: 'People picker', progress: 'Progress panel', activity: 'Activity view', editor: 'Lesson editor shell', menu: 'Menu' };
  for (const el of document.querySelectorAll('[data-row]')) {
    const n = +el.dataset.row, r = window.ROWS.find(x => x.n === n), m = (window.MOCK || {})[n] || '';
    el.className = 'rc'; el.dataset.shot = r.shot;
    el.innerHTML = `<div class="rc-meta"><div class="rc-n"><b>${n}</b><span>Row ${n} of 55</span></div>
      <h3 class="rc-t">${r.title}</h3><p class="rc-req">${r.req.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')}</p>
      <div class="rc-links">${r.links.map((l, i) => `<a href="${l}"><span class="chip"><i data-i="link" data-s="12"></i>Before ${i + 1}</span></a>`).join('')}</div>
      <div class="rc-k">Interaction</div><p class="rc-p">${r.ix}</p>
      <div class="rc-k">Codex dependency</div><p class="rc-p">${r.dep}</p>
      <div class="rc-pat"><span class="chip acc">${pat[r.pattern]}</span></div></div>
      <div class="rc-stage"><span class="pd">Proposed design</span>${m}<div class="rc-after">${r.after}</div></div>`;
  }
}
