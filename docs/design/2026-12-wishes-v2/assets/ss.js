// Highlights SuiteScript lines. code(lines, {cur, err:[], add:[], del:[], marks:{n:'#hex'}, start})
function hl(s) {
  const esc = x => x.replace(/&/g,'&amp;').replace(/</g,'&lt;');
  if (/^\s*\/\//.test(s)) return `<span class="t-com">${esc(s)}</span>`;
  let out = '', i = 0;
  const re = /("(?:[^"\\]|\\.)*")|(@[a-zA-Z]+)|(\b[a-zA-Z_]+(?=:))|(\btrue\b|\bfalse\b|\b\d+(?:\.\d+)?\b)|([(){}\[\],:])|(⟦CARET⟧)|(⟦S⟧|⟦\/S⟧|⟦F⟧|⟦\/F⟧)/g;
  let m; while ((m = re.exec(s))) { out += esc(s.slice(i, m.index)); i = re.lastIndex;
    if (m[1]) out += `<span class="t-str">${esc(m[1]).replace('⟦CARET⟧','<span class="caret"></span>')}</span>`;
    else if (m[2]) out += `<span class="${/^@(bold|italic|audio|image|make|gap|answer|underline|br)$/.test(m[2])?'t-cmd':'t-at'}">${m[2]}</span>`;
    else if (m[3]) out += `<span class="t-key">${m[3]}</span>`;
    else if (m[4]) out += `<span class="t-lit">${m[4]}</span>`;
    else if (m[5]) out += `<span class="t-p">${m[5]}</span>`;
    else if (m[6]) out += '<span class="caret"></span>';
    else if (m[7]) out += ({'⟦S⟧':'<span class="sel">','⟦/S⟧':'</span>','⟦F⟧':'<span class="hl-find">','⟦/F⟧':'</span>'})[m[7]];
  } return out + esc(s.slice(i));
}
function code(lines, o = {}) {
  const st = o.start || 1;
  return '<div class="code">' + lines.map((l, k) => { const n = st + k;
    const cls = ['ln', o.cur === n ? 'cur' : '', (o.err||[]).includes(n) ? 'err' : '', (o.add||[]).includes(n) ? 'add' : '', (o.del||[]).includes(n) ? 'del' : ''].join(' ');
    const fold = (o.fold||[]).includes(n) ? '⌄' : '';
    const mk = o.marks && o.marks[n] ? `<b style="background:${o.marks[n]}"></b>` : '';
    return `<div class="${cls}"><span class="mk">${mk}</span><span class="g">${(o.add||[]).includes(n)||(o.del||[]).includes(n)?'':n}</span><span class="f">${fold}</span><span class="t">${hl(l)}</span></div>`; }).join('') + '</div>';
}
document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('script[type="text/ss"]').forEach(s => { const o = JSON.parse(s.dataset.o || '{}');
    const d = document.createElement('div'); d.innerHTML = code(s.textContent.replace(/^\n/, '').replace(/\n\s*$/, '').split('\n'), o); s.replaceWith(d.firstChild); });
});
