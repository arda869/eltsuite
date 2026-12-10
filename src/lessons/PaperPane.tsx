import type { ReactNode } from 'react';
import { SheetView, type SheetBlock, type SheetParts, type Zoom } from './SheetView';

// The printed page beside the task editor, in Classes, lesson files and the Resource Hub editor: one
// component, so a change to one is a change to all. The page is drawn by the print engine itself, so
// it is what prints; click a task on it to edit it.
export function PaperPane({ parts, blocks, zoom, onZoom, focus, onMove, onBlank, after, end }: {
  parts: SheetParts;
  blocks: SheetBlock[];
  zoom: Zoom;
  onZoom: (z: Zoom) => void;
  focus?: string;
  onMove?: (id: string, before: string | null) => void;
  onBlank?: () => void;
  after?: ReactNode;
  // The end of the bar: by default a hint; Classes puts Expand page here while a task is open.
  end?: ReactNode;
}) {
  return (
    <section className="sh-left" aria-label="The worksheet">
      <div className="sh-left-bar">
        <span className="sh-switch" role="radiogroup" aria-label="Size of the page">
          <button type="button" role="radio" aria-checked={zoom === 'width'} className={zoom === 'width' ? 'on' : ''} onClick={() => onZoom('width')}>
            Fit width
          </button>
          <button type="button" role="radio" aria-checked={zoom === 'page'} className={zoom === 'page' ? 'on' : ''} onClick={() => onZoom('page')}>
            Whole page
          </button>
        </span>
        {end ?? <span className="hint">Click a task to edit it</span>}
      </div>
      <SheetView parts={parts} zoom={zoom} focus={focus} onBlank={onBlank} onMove={onMove} blocks={blocks} after={after} />
    </section>
  );
}
