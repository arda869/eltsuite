import type { CSSProperties } from 'react';
import { collectionLevelColour } from '../lib/collectionHeader';
import './hubPic.css';

/** An activity's level in the level's own colour, as on the printed page: a light pill with the letters in
 *  a darker shade of the same colour, dark enough to read (at least 4.5:1). */
export function LevelChip({ level }: { level: string }) {
  if (!level) return null;
  return <span className="hb-level" style={{ '--lv': collectionLevelColour(level) } as CSSProperties}>{level.replace(/\s/g, '')}</span>;
}
