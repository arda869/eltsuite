import { setTopFolded, useTopFolded } from '../lib/topFold';
import { Chevron } from './Chevron';

// At the right end of every file's tools: folds the title and menus away, and brings them back.
export function FoldTop() {
  const folded = useTopFolded();
  const label = folded ? 'Show the title and menus' : 'Hide the title and menus';
  return (
    <button type="button" className="top-fold" aria-label={label} aria-expanded={!folded} data-tip={label} onMouseDown={(e) => e.preventDefault()} onClick={() => setTopFolded(!folded)}>
      <Chevron open={!folded} size={14} />
    </button>
  );
}
