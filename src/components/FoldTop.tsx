import { useEffect } from 'react';
import { setTopFolded, useTopFolded } from '../lib/topFold';
import { keyLabel } from '../lib/keys';
import { Chevron } from './Chevron';

// At the right end of every file's tools: folds the title and menus away, and brings them back.
export function FoldTop() {
  const folded = useTopFolded();
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || !e.shiftKey || e.altKey || e.code !== 'KeyF') return;
      e.preventDefault();
      setTopFolded(!folded);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [folded]);
  const label = folded ? 'Show the title and menus' : 'Hide the title and menus';
  return (
    <button type="button" className="top-fold" aria-label={label} aria-expanded={!folded} data-tip={`${label} (${keyLabel('Mod+Shift+F')})`} onMouseDown={(e) => e.preventDefault()} onClick={() => setTopFolded(!folded)}>
      <Chevron open={!folded} size={14} />
    </button>
  );
}
