import { useState } from 'react';
import { NSelect } from '../components/Select';
import { playsAlone } from '../lib/playWays';
import { miniGroups, miniName, type MiniKind } from '../minigames/model';
import { miniNeeds } from '../minigames/needs';
import { gameInFile } from '../minigames/fromFile';
import { samplesLeft, sureOfSamples, withSamples } from '../minigames/samples';
import { FileToClass, type ToClass } from './FileToClass';
import { NEEDS_LESSON } from './model';
import { useSavedFiles } from './SavedFiles';
import { useSchoolFiles } from '../lib/schoolFiles';
import { addToLesson } from './toLesson';

// Add → Minigame in a class: one of the teacher's own games, or a new one, which opens with words to play with.

const GROUPS = miniGroups().map((g) => ({ ...g, games: g.games.filter((x) => playsAlone(x.k)) })).filter((g) => g.games.length);

export function MinigameToClass(p: ToClass) {
  const files = useSavedFiles(['minigame']), school = useSchoolFiles(['minigame']), [game, setGame] = useState<MiniKind>('bridge'), { c } = p;
  return <FileToClass {...p} what={{
    title: 'Minigame', thing: 'minigame', kind: 'minigame', files, school,
    off: (d) => (d.mini && !playsAlone(d.mini.game) ? NEEDS_LESSON(miniName(d.mini.game)) : miniNeeds(gameInFile(d))),
    line: (d) => miniName(gameInFile(d).game),
    fresh: async () => { const { sampleSet } = await import('../startPages/wordSets'), t = sampleSet(game); return { title: t.name, more: { mini: withSamples(game, t.name, t.items, t.settings) } }; },
    sure: async (d) => { const g = gameInFile(d); return !samplesLeft(g) || sureOfSamples(g, 'Add it'); },
    add: async (d, alone) => (await addToLesson(d, 'minigame', undefined, { classId: c.id, className: c.name, item: null, alone }, 'look')).itemId,
    more: (d, busy) => !d && (
      <label className="field"><span>Game</span>
        <NSelect value={game} disabled={busy} onChange={(e) => setGame(e.target.value as MiniKind)}>{GROUPS.map((g) => <optgroup key={g.k} label={g.name}>{g.games.map((x) => <option key={x.k} value={x.k}>{x.name}</option>)}</optgroup>)}</NSelect>
      </label>
    ),
  }} />;
}
