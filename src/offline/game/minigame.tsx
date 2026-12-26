import { useState } from 'react';
import { MiniPlayer } from '../../minigames/MiniPlayer';
import type { MiniGame, MiniResult } from '../../minigames/model';
import type { MiniPlay } from '../../minigames/rules';
import { fileAt } from '../files';
import { ASSET } from '../package';
import { data, keep, open } from './shell';

// A minigame downloaded on its own (scripts/build-offline.mjs). It is the app's own player. The play is kept on the device,
// so a page that is closed or opened again carries on with it.

const load = async (id: string) => fileAt(ASSET + id);
function Game({ game }: { game: MiniGame }) {
  const [play, setPlay] = useState(() => keep.read<MiniPlay>('play')), [best, setBest] = useState(() => keep.read<number>('best') ?? 0), [had, setHad] = useState(best);
  const done = (r: MiniResult) => { setHad(best); if (r.score > best) { setBest(r.score); keep.write('best', r.score); } };
  // Games where people talk, or take turns on one screen, have no score to beat.
  const line = !best ? '' : had && best > had ? 'Your best score yet on this device.' : had ? `Your best score on this device is ${best.toLocaleString('en-GB')}.` : '';
  return <MiniPlayer game={game} look={data.look} fill load={load} saved={play} onPlay={(p) => { setPlay(p); keep.write('play', p); }} onDone={done} aside={line && <p className="mini-best">{line}</p>} />;
}
open(<Game game={data.mini!} />);
