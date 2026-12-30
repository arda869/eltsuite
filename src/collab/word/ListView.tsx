import { tapWords } from '../../lib/tapWords';
import type { ReactNode } from 'react';
import { indexLines, LIST_NAMES, type ListOf, type RefNode, type Refs } from '../refs';
import '../text-pane.css';

// A table of contents, a list of tables, figures, charts or pictures, or the index, on screen: the same in the editor
// and where the document is read.
export type Head = { level: number; text: string; num?: string; node: RefNode };
/** The headings a table of contents lists: levels 1 to 3. */
export const headList = (refs: Refs): Head[] => refs.all.filter((t) => t.kind === 'heading' && !(Number(t.node.attrs?.level) > 3)).map((t) => ({ level: Number(t.node.attrs?.level) || 1, text: t.text, num: t.num, node: t.node }));
export const EMPTY: Record<ListOf, string> = {
  headings: 'No headings yet. Use Heading 1, 2 or 3 in the text to add them here.',
  Table: tapWords('No tables with a caption yet. Click in a table, then choose Insert, Caption.'), Figure: 'No figures yet. Choose a picture, then Insert, Caption.',
  Chart: 'No charts with a caption yet. Choose a chart, then Insert, Caption.', Picture: 'No pictures with a caption yet. Choose a picture, then Insert, Caption.',
  index: 'No index entries yet. Select a word, then choose Insert, References, Index entry.',
};
export function listNodes(of: ListOf, heads: Head[], refs: Refs): RefNode[] {
  return of === 'headings' ? heads.map((h) => h.node) : of === 'index' ? refs.entries.map((e) => e.node) : refs.all.filter((t) => t.cap === of).map((t) => t.node);
}
export function ListView({ of, heads, refs, pages, paged, go }: { of: ListOf; heads: Head[]; refs: Refs; /** The page of each, or null: no pages to number. */ pages: (nodes: RefNode[]) => string | null; paged: boolean; go: (n: RefNode) => void }) {
  const number = (nodes: RefNode[]): ReactNode => { const p = pages(nodes); return p ? <span className="doc-toc-page"><span className="sr-only">page </span>{p}</span> : null; };
  const rows: { level: number; num?: string; text: string; node: RefNode }[] = of === 'headings' ? heads : refs.all.filter((t) => t.cap === of).map((t) => ({ level: 1, num: t.num, text: t.text, node: t.node }));
  const letters = of === 'index' ? indexLines(refs.entries) : [];
  return <>
    <b className="doc-toc-h">{LIST_NAMES[of]}</b>
    {of === 'index' ? (letters.length ? <>
      <div className="doc-index">{letters.map((g) => (
        <section key={g.letter} aria-label={g.letter}><b className="doc-index-l">{g.letter}</b>
          {g.lines.map((l) => <div key={l.term} className="doc-index-t"><button type="button" onClick={() => go(l.nodes[0] ?? l.subs[0].nodes[0])}>{l.term}</button>{!!l.nodes.length && number(l.nodes)}
            {l.subs.map((s) => <div key={s.term} className="doc-index-s"><button type="button" onClick={() => go(s.nodes[0])}>{s.term}</button>{number(s.nodes)}</div>)}</div>)}
        </section>
      ))}</div>
      {!paged && <p className="doc-toc-empty">The page numbers show in Pages view and in print.</p>}
    </> : <p className="doc-toc-empty">{EMPTY.index}</p>)
      : rows.length ? <ol className="doc-toc-list">{rows.map((h, i) => <li key={i} className={'lv' + h.level}><button type="button" onClick={() => go(h.node)}>{h.num && <span className="doc-toc-num">{h.num}</span>}{h.text}</button>{number([h.node])}</li>)}</ol>
      : <p className="doc-toc-empty">{EMPTY[of]}</p>}
  </>;
}
/** The endnotes, after the text. */
export function EndnoteList({ refs, go }: { refs: Refs; go?: (n: RefNode) => void }) {
  return <><b className="doc-ends-h">Endnotes</b><ol>{refs.end.map((e) => <li key={e.label}><sup>{go ? <button type="button" aria-label={`Go to endnote ${e.label} in the text`} onClick={() => go(e.node)}>{e.label}</button> : e.label}</sup> {e.text || <i>Empty endnote</i>}</li>)}</ol></>;
}
