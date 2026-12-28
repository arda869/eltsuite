// The words in a PDF that somebody could choose, copy or search for, with where each piece stands on its page (shares of
// the page, from its top left), all it draws (`all`, without places), and the other words and files in it. `lib` is pdf.js.
const strings = v => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(strings) : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : []);

export async function readPdfWith(lib, bytes) {
  const pdf = await lib.getDocument({ data: bytes, isEvalSupported: false, disableFontFace: true, useSystemFonts: false, verbosity: 0, maxImageSize: 1 }).promise;
  try {
    const pages = [], more = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n), view = page.getViewport({ scale: 1 }), text = await page.getTextContent({ includeMarkedContent: false });
      pages.push({ items: text.items.filter(i => i.str?.trim()).map(i => {
        const [a, b, c, d, e, f] = i.transform, up = Math.hypot(c, d) || i.height || 1, along = Math.hypot(a, b) || 1;
        // The two ends of the line of words, and its height, as the page is shown.
        const p = [[e, f], [e + (a / along) * i.width, f + (b / along) * i.width], [e + (c / up) * up * 0.75, f + (d / up) * up * 0.75], [e + (a / along) * i.width + c * 0.75, f + (b / along) * i.width + d * 0.75]].map(([x, y]) => view.convertToViewportPoint(x, y));
        const xs = p.map(q => q[0]), ys = p.map(q => q[1]), x = Math.min(...xs), y = Math.min(...ys);
        return { s: i.str, x: x / view.width, y: y / view.height, w: (Math.max(...xs) - x) / view.width, h: (Math.max(...ys) - y) / view.height };
      }) });
      // pdf.js leaves out words beyond the edge of the page. They are still in the file, so everything the page draws is read too.
      const { fnArray, argsArray } = await page.getOperatorList();
      let all = '';
      fnArray.forEach((fn, k) => { if (fn === lib.OPS.showText) all += (argsArray[k][0] ?? []).map(g => (g && typeof g === 'object' ? g.unicode ?? '' : '')).join(''); });
      pages[n - 1].all = all;
      for (const note of await page.getAnnotations()) more.push(...strings([note.contentsObj?.str, note.titleObj?.str, note.fieldValue, note.alternativeText, note.url, note.unsafeUrl]));
    }
    const meta = await pdf.getMetadata().catch(() => null);
    more.push(...strings(meta?.info ?? {}), String(meta?.metadata?.getRaw?.() ?? ''));
    const outline = list => (list ?? []).forEach(o => { more.push(String(o.title ?? '')); outline(o.items); });
    outline(await pdf.getOutline().catch(() => null));
    const files = Object.keys(await pdf.getAttachments().catch(() => null) ?? {}).length;
    return { pages, more, files };
  } finally { await pdf.destroy(); }
}
