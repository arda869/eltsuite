// Draws SuiteScript code into .code blocks: <div class="code" data-src="id" data-cur="6" data-err="9" data-add="" data-del="">
(() => {
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  function hl(line, depth) {
    if (/^SuiteScript v1/.test(line)) return [`<span class="tk-h">${esc(line)}</span>`, depth];
    if (/^\s*\/\//.test(line)) return [`<span class="tk-c">${esc(line)}</span>`, depth];
    let out = '', i = 0;
    while (i < line.length) {
      const rest = line.slice(i);
      let m;
      if ((m = rest.match(/^"(?:[^"\\]|\\.)*"?/))) {
        const after = line.slice(i + m[0].length);
        out += `<span class="${/^\s*:/.test(after) ? 'tk-p' : 'tk-s'}">${esc(m[0])}</span>`; i += m[0].length; continue;
      }
      if ((m = rest.match(/^@[a-zA-Z]+/))) { out += `<span class="tk-at">${m[0]}</span>`; i += m[0].length; continue; }
      if ((m = rest.match(/^[a-zA-Z]+(?=\s*:)/))) { out += `<span class="tk-p">${m[0]}</span>`; i += m[0].length; continue; }
      if ((m = rest.match(/^(true|false)\b/))) { out += `<span class="tk-k">${m[0]}</span>`; i += m[0].length; continue; }
      if ((m = rest.match(/^\d+(\.\d+)?/))) { out += `<span class="tk-n">${m[0]}</span>`; i += m[0].length; continue; }
      const c = line[i];
      if ('([{'.includes(c)) { out += `<span class="tk-b${depth % 3 + 1}">${c}</span>`; depth++; i++; continue; }
      if (')]}'.includes(c)) { depth = Math.max(0, depth - 1); out += `<span class="tk-b${depth % 3 + 1}">${c}</span>`; i++; continue; }
      out += esc(c); i++;
    }
    return [out, depth];
  }
  window.drawCode = () => document.querySelectorAll('.code[data-src]').forEach(box => {
    const el = document.getElementById(box.dataset.src), src = (el.content ? el.content.textContent : el.textContent).replace(/^\n/, '').replace(/\s+$/, '');
    const set = k => new Set((box.dataset[k] || '').split(',').filter(Boolean).map(Number));
    const cur = set('cur'), err = set('err'), add = set('add'), del = set('del'), fold = set('fold');
    const squig = box.dataset.squig || '';
    const start = Number(box.dataset.start || 1);
    let depth = 0, n = start - 1, html = '';
    for (const line of src.split('\n')) {
      let h; [h, depth] = hl(line, depth);
      const marker = line.startsWith('+') || line.startsWith('-');
      if (marker) { const sign = line[0]; [h] = hl(line.slice(1), depth); line.startsWith('+') ? add.add(n + 1) : del.add(n + 1); }
      n++;
      if (squig && line.includes(squig) && err.has(n)) h = h.replace(esc(squig), `<span class="squig">${esc(squig)}</span>`);
      const g = err.has(n) ? '<span style="color:#e0726a">●</span>' : add.has(n) ? '+' : del.has(n) ? '−' : fold.has(n) ? '⌄' : '';
      const ind = (line.match(/^\s*/)[0].length / 2) | 0;
      const guides = Array.from({ length: ind }, (_, k) => `<i class="guide" style="left:${k * 2}ch"></i>`).join('');
      html += `<div class="ln${cur.has(n) ? ' cur' : ''}${err.has(n) ? ' err' : ''}${add.has(n) ? ' add' : ''}${del.has(n) ? ' del' : ''}"><span class="n">${n}</span><span class="g">${g}</span><span class="t">${guides}${h || ' '}</span></div>`;
    }
    box.insertAdjacentHTML('afterbegin', html);
  });
  document.addEventListener('DOMContentLoaded', () => window.drawCode());
})();
