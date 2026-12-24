// Text copied from a chat, a web page or Word often loses its headings, bold words, lists and tables on the way.
// When the same text came with its formatting, this writes the formatting back as Markdown, which read.ts knows.

const BLOCK = /^(?:p|div|section|article|h[1-6]|ul|ol|table|pre|blockquote|hr)$/;

function inline(node: Node): string {
  if (node.nodeType === 3) return (node.textContent ?? '').replace(/\u00a0/g, ' ');
  if (node.nodeType !== 1) return '';
  const el = node as HTMLElement, tag = el.tagName.toLowerCase();
  if (tag === 'br') return '\n';
  if (/^(?:script|style|button|svg|img)$/.test(tag)) return '';
  const text = [...el.childNodes].map(inline).join(''), style = el.style;
  if (!text.trim() || text.includes('\n')) return text;
  const wrap = (sign: string) => text.replace(/^(\s*)([\s\S]*?)(\s*)$/, (_all, a: string, b: string, c: string) => `${a}${sign}${b}${sign}${c}`);
  const weight = style.fontWeight, bold = weight ? weight === 'bold' || Number(weight) >= 600 : /^(?:b|strong)$/.test(tag);
  const italic = style.fontStyle ? style.fontStyle === 'italic' : /^(?:i|em)$/.test(tag);
  return bold && italic ? wrap('***') : bold ? wrap('**') : italic ? wrap('*') : text;
}
function blocks(el: Element, depth = 0): string[] {
  const out: string[] = [];
  let words = '';
  const flush = () => { if (words.trim()) out.push(words.replace(/^\s*\n|\n\s*$/g, '').trim()); words = ''; };
  for (const child of el.childNodes) {
    const tag = child.nodeType === 1 ? (child as Element).tagName.toLowerCase() : '';
    if (!BLOCK.test(tag)) {
      // A span or a bold tag around whole paragraphs is only a wrapper.
      if (tag && (child as Element).querySelector('p, div, ul, ol, table, h1, h2, h3, pre')) { flush(); out.push(...blocks(child as Element, depth)); } else words += inline(child);
      continue;
    }
    flush();
    const e = child as HTMLElement;
    if (/^h[1-6]$/.test(tag)) out.push(`${'#'.repeat(Number(tag[1]))} ${(e.textContent ?? '').trim()}`);
    else if (tag === 'pre') out.push((e.textContent ?? '').replace(/\n+$/, ''));
    else if (tag === 'hr') out.push('---');
    else if (tag === 'ul' || tag === 'ol') out.push([...e.children].filter((x) => x.tagName === 'LI').flatMap((li, i) => { const [first = '', ...rest] = blocks(li, depth + 1), pad = '  '.repeat(depth); return [`${pad}${tag === 'ol' ? `${i + 1}.` : '-'} ${first.replace(/\n/g, ' ')}`, ...rest.map((x) => (/^\s*(?:-|\d+\.) /.test(x) ? x : `${pad}  ${x}`))]; }).join('\n'));
    else if (tag === 'table') {
      const rows = [...e.querySelectorAll('tr')].map((tr) => [...tr.children].map((c) => inline(c).trim().replace(/\n+/g, ' // ').replace(/\|/g, '\\|')));
      if (rows.length) out.push([rows[0], rows[0].map(() => '---'), ...rows.slice(1)].map((r) => `| ${r.join(' | ')} |`).join('\n'));
    } else if (tag === 'blockquote') out.push(blocks(e, depth).join('\n').replace(/^/gm, '> '));
    else out.push(...blocks(e, depth));
  }
  flush();
  return out;
}

const signs = (text: string) => text.replace(/[^{}]/g, '');
const FORMATTED = /<(?:h[1-6]|ul|ol|table|strong|b|em|i|p)[\s>]/i;
/** The text a teacher pasted, with the formatting it lost put back when its HTML has it. */
export function withFormatting(text: string, html: string | null | undefined): string {
  if (!html || typeof DOMParser === 'undefined' || !FORMATTED.test(html) || /data-pm-slice|data-lessonlit/.test(html)) return text;
  // Already written as Markdown (a chat’s Copy button), or copied from a code block: nothing was lost.
  if (/^\s{0,3}#{1,6}\s|\*\*\S|^\s*\|?\s*:?-{3,}\s*\|/m.test(text)) return text;
  try {
    const body = new DOMParser().parseFromString(html, 'text/html').body;
    // Inside brackets the lines belong together; between them, blocks stand apart.
    let depth = 0;
    const joined = blocks(body).join('\n\n').split('\n').filter((line) => { const inside = depth > 0; for (const c of line) depth += c === '{' ? 1 : c === '}' ? -1 : 0; if (depth < 0) depth = 0; return !(inside && !line.trim()); }).join('\n');
    return signs(joined) === signs(text) ? joined : text;
  } catch { return text; }
}
