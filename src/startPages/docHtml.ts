import type { JSONContent } from '@tiptap/react';

// A Collab template as HTML: what the new document starts from (saveStart) and what its preview shows, so
// the two can't differ. Only the parts the templates use (collab/buildingBlocks.ts).

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const MARK: Record<string, string> = { bold: 'strong', italic: 'em' };

// The document reads colwidth; the style is what a preview, which is plain HTML, goes by.
const wide = (n: JSONContent) => (n.attrs?.colwidth ? ` colwidth="${n.attrs.colwidth[0]}" style="width:${n.attrs.colwidth[0]}px"` : '');

export function docHtml(nodes: JSONContent[] = []): string {
  return nodes.map((n): string => {
    const inside = docHtml(n.content);
    switch (n.type) {
      case 'text': return (n.marks ?? []).reduce((t, m) => (MARK[m.type] ? `<${MARK[m.type]}>${t}</${MARK[m.type]}>` : t), esc(n.text ?? ''));
      case 'heading': return `<h${n.attrs?.level ?? 2}>${inside}</h${n.attrs?.level ?? 2}>`;
      case 'paragraph': return `<p>${inside}</p>`;
      case 'bulletList': return `<ul>${inside}</ul>`;
      case 'orderedList': return `<ol>${inside}</ol>`;
      case 'listItem': return `<li>${inside}</li>`;
      case 'taskList': return `<ul data-type="taskList">${inside}</ul>`;
      case 'taskItem': return `<li data-type="taskItem" data-checked="${!!n.attrs?.checked}"><label><input type="checkbox" tabindex="-1"><span></span></label><div>${inside}</div></li>`;
      case 'table': return `<table${n.attrs?.fit ? ` data-fit="${n.attrs.fit}"` : ''}${n.attrs?.look ? ` data-look="${n.attrs.look}"` : ''}><tbody>${inside}</tbody></table>`;
      case 'tableRow': return `<tr>${inside}</tr>`;
      case 'tableHeader': return `<th${wide(n)}>${inside}</th>`;
      case 'tableCell': return `<td${wide(n)}>${inside}</td>`;
      case 'horizontalRule': return '<hr>';
      default: throw new Error(`Templates can’t use “${n.type}” yet.`);
    }
  }).join('');
}
