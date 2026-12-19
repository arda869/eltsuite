import { collectionLevelColour } from '../lib/collectionHeader';

/** An activity's level in the level's own colour, as on the printed page, a shade darker so the white letters can be read. */
export function LevelChip({ level }: { level: string }) {
  if (!level) return null;
  return <span className="hb-level" style={{ background: `color-mix(in srgb, ${collectionLevelColour(level)} 60%, #1f1d1a)` }}>{level.replace(/\s/g, '')}</span>;
}
