import { cleanName } from './table';

// Merge fields in a Word file: a MERGEFIELD, out and in.
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
/** What goes in the run of a field, with the words it shows until it is filled in. */
export function fieldParts(D: typeof import('docx'), name: string): object[] {
  const mark = (type: string) => new D.BuilderElement<{ type: string }>({ name: 'w:fldChar', attributes: { type: { key: 'w:fldCharType', value: type } } });
  const words = (tag: string, text: string) => { const e = new D.BuilderElement<{ space: string }>({ name: tag, attributes: { space: { key: 'xml:space', value: 'preserve' } } }); (e as unknown as { root: unknown[] }).root.push(text); return e; };
  return [mark('begin'), words('w:instrText', ` MERGEFIELD "${name.replace(/"/g, '')}" `), mark('separate'), words('w:t', `«${name}»`), mark('end')];
}
const nameIn = (code: string) => { const m = /^\s*MERGEFIELD\s+(?:"([^"]*)"|(\S+))/i.exec(code); return m ? cleanName(m[1] ?? m[2].replace(/_/g, ' ')) : ''; };

/** Before a file is read: each merge field becomes one run with <w:mergeName w:val>, keeping its look. */
export function markFields(body: Element) {
  const put = (run: Element, name: string) => {
    for (const c of [...run.childNodes]) if (c.nodeName !== 'w:rPr') run.removeChild(c);
    const m = run.ownerDocument!.createElementNS(W, 'w:mergeName'); m.setAttribute('w:val', name); run.appendChild(m);
  };
  for (const f of [...body.getElementsByTagName('w:fldSimple')]) {
    const name = nameIn(f.getAttribute('w:instr') ?? ''), first = f.getElementsByTagName('w:r')[0];
    if (!name) continue;
    const run = (first ?? f.ownerDocument!.createElementNS(W, 'w:r')).cloneNode(true) as Element;
    put(run, name); f.parentNode!.replaceChild(run, f);
  }
  // A field may be spread over runs, or all in one.
  const starts = [...body.getElementsByTagName('w:fldChar')].filter((c) => c.getAttribute('w:fldCharType') === 'begin');
  for (const s of starts) {
    const first = s.parentNode as Element, field = [first];
    let code = '', depth = 0, words: Element | undefined, ended = false, shown = false;
    for (let n: Element | null = first; n; n = n.nextSibling as Element | null) {
      if (n !== first) field.push(n);
      if (n.nodeName !== 'w:r') continue;
      for (const c of [...n.childNodes] as Element[]) {
        const kind = c.nodeName === 'w:fldChar' ? c.getAttribute('w:fldCharType') : '';
        if (kind === 'begin') depth++;
        else if (kind === 'separate') shown ||= depth === 1;
        else if (kind === 'end') { if (--depth === 0) { ended = true; break; } }
        else if (!shown && c.nodeName === 'w:instrText') code += c.textContent ?? '';
        else if (shown && !words && c.nodeName === 'w:t') words = n;
      }
      if (ended) break;
    }
    const name = ended ? nameIn(code) : '';
    if (!name) continue;
    const run = (words ?? first).cloneNode(true) as Element;
    put(run, name);
    first.parentNode!.insertBefore(run, first);
    for (const n of field) n.parentNode?.removeChild(n);
  }
}
