import { tapWords } from '../lib/tapWords';
import type { ReactNode } from 'react';
import { usePhone } from '../components/phone';
import { DensityControl } from '../components/DensityControl';
import type { Density, PaperBreak } from '../lib/worksheet';
import type { PlaceChoice } from '../communicative/paperKinds';
import { SheetView, type SheetBlock, type SheetParts, type Zoom } from './SheetView';

// The printed page beside the task editor, in Classes and lesson files: one
// component, so a change to one is a change to all. The page is drawn by the print engine itself, so
// it is what prints; click a task on it to edit it, right-click it for a column or page break.
export function PaperPane({ parts, blocks, zoom, onZoom, focus, onMove, onBlank, after, end, density, onDensity, onBreak, onPlace, onPrint }: {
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
  // How tightly the lesson prints (the same control as on the Print screen).
  density?: Density;
  onDensity?: (d: Density) => void;
  onBreak?: (id: string, kind: PaperBreak | null) => void;
  onPlace?: (id: string, place: PlaceChoice['on']) => void;
  onPrint?: () => void;
}) {
  const phone = usePhone(), other: Zoom = phone ? 'large' : 'page';
  return (
    <section className="sh-left" aria-label="The worksheet">
      <div className="sh-left-bar">
        <span className="sh-left-bar-l">
          <span className="sh-switch" role="radiogroup" aria-label="Size of the page">
            <button type="button" role="radio" aria-checked={zoom === 'width'} className={zoom === 'width' ? 'on' : ''} onClick={() => onZoom('width')}>
              Fit width
            </button>
            <button type="button" role="radio" aria-checked={zoom === other} className={zoom === other ? 'on' : ''} onClick={() => onZoom(other)}>
              {phone ? 'Larger' : 'Whole page'}
            </button>
          </span>
          {density && onDensity && <DensityControl value={density} onChange={onDensity} />}
        </span>
        {end ?? <span className="hint">{tapWords('Click a task to edit it')}</span>}
      </div>
      <SheetView parts={parts} zoom={zoom} focus={focus} onBlank={onBlank} onMove={onMove} onBreak={onBreak} onPlace={onPlace} onPrint={onPrint} blocks={blocks} after={after} />
    </section>
  );
}
