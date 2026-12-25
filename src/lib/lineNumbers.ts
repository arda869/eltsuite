/** Number every fifth line of a reading text in its margin, from where the lines really are once it is laid out:
 *  subheadings, gaps and the space between paragraphs never put a number beside the wrong line. `wraps` are the
 *  parts of one text (`.ln-wrap` round `.ln-text`): a text that goes on over a page goes on counting.
 *  The worksheet's own script runs this too (worksheetHtml.ts), so it uses nothing from outside itself. */
export function numberLines(wraps: HTMLElement[]): number {
  let count = 0;
  for (const wrap of wraps) {
    const text = wrap.querySelector<HTMLElement>(':scope > .ln-text');
    if (!text) continue;
    let gutter = wrap.querySelector<HTMLElement>(':scope > .ln-gutter');
    if (!gutter) { gutter = document.createElement('div'); gutter.className = 'ln-gutter'; gutter.setAttribute('aria-hidden', 'true'); wrap.insertBefore(gutter, text); }
    gutter.textContent = '';
    // A page that lies at a slight angle is measured straight.
    const tilted: { el: HTMLElement; transform: string; transition: string }[] = [];
    for (let el: HTMLElement | null = wrap; el; el = el.parentElement) {
      const m = getComputedStyle(el).transform;
      if (m === 'none' || Math.abs(Number(m.replace(/^matrix(3d)?\(/, '').split(',')[1]) || 0) < 0.0001) continue;
      tilted.push({ el, transform: el.style.transform, transition: el.style.transition });
      el.style.transition = 'none';
      el.style.transform = 'none';
    }
    const box = wrap.getBoundingClientRect(), scale = box.width / (wrap.offsetWidth || 1) || 1;
    const least = (parseFloat(getComputedStyle(text).fontSize) || 16) * scale * 0.85;
    const found: { top: number; bottom: number; words: boolean }[] = [];
    const read = (el: Element) => {
      for (const n of Array.from(el.childNodes)) {
        if (n.nodeType === 3) {
          if (!(n.nodeValue ?? '').trim()) continue;
          const range = document.createRange();
          range.selectNodeContents(n);
          // Small words over or under a line (a sound, a stress mark) are not a line of their own.
          for (const r of Array.from(range.getClientRects())) if (r.width > 0 && r.height >= least) found.push({ top: r.top, bottom: r.bottom, words: true });
          continue;
        }
        if (n.nodeType !== 1) continue;
        const e = n as Element, look = getComputedStyle(e);
        if (look.display === 'none' || look.visibility === 'hidden' || look.position === 'absolute' || look.position === 'fixed') continue;
        const media = /^(img|svg|canvas|video|audio|iframe|hr)$/i.test(e.tagName);
        // What stands in a line as one thing (a gap, choices one over the other) is part of that line.
        if (media || /^(input|select|textarea|button)$/i.test(e.tagName) || /^inline-/.test(look.display)) {
          const r = e.getBoundingClientRect();
          if (r.width > 0 && r.height > 0) found.push({ top: r.top, bottom: r.bottom, words: !media && r.height >= least });
        } else read(e);
      }
    };
    read(text);
    found.sort((a, b) => a.top - b.top);
    const lines: { top: number; bottom: number; at: number }[] = [];
    for (const r of found) {
      const last = lines[lines.length - 1], mid = (r.top + r.bottom) / 2;
      if (last && mid < last.bottom) { last.bottom = Math.max(last.bottom, r.bottom); if (r.words && !last.at) last.at = mid; }
      else lines.push({ top: r.top, bottom: r.bottom, at: r.words ? mid : 0 });
    }
    for (const l of lines) {
      if (!l.at) continue;
      count++;
      if (count % 5) continue;
      const mark = document.createElement('span');
      mark.textContent = String(count);
      mark.style.top = `${(l.at - box.top) / scale}px`;
      gutter.appendChild(mark);
    }
    for (const t of tilted) { t.el.style.transform = t.transform; void t.el.offsetWidth; t.el.style.transition = t.transition; }
  }
  return count;
}
