import { useRef, useState } from 'react';
import { MoreButton } from '../components/MoreButton';
import { showUndo } from '../components/UndoToast';
import { showToast } from '../components/Window';
import { ask } from '../lib/ask';
import { gameAgain } from './fromFile';
import type { MiniGame } from './model';

// A game in a lesson that came from a file in My Files: which one, and the same two things flashcards in a lesson have
// (DeckSetup in src/flash/DeckPlayer.tsx), to open the file and to copy it again after a change there.

const day = (t: number) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
export function CopyAgain({ game, space, onChange }: { game: MiniGame; space: string; onChange: (g: MiniGame) => void }) {
  const [busy, setBusy] = useState(false), now = useRef({ game, onChange }); now.current = { game, onChange };
  if (!game.from) return null;
  const { id, title, at } = game.from, name = title || 'Minigame';
  const again = async () => {
    if (!await ask(`Copy “${name}” again? The game here becomes the same as the one in the file: its title, words, pictures, sounds and settings. What you changed only in this lesson goes. Your learners’ results stay.`, { ok: 'Copy the game again' })) return;
    setBusy(true);
    try {
      const was = now.current.game, got = await gameAgain(was, space);
      now.current.onChange(got);
      showUndo(`“${got.from!.title || name}” copied again.`, () => now.current.onChange(was));
    } catch (e) {
      const gone = (e as { gone?: true }).gone;
      if (!gone) console.error(e);
      // In a notice: the settings can close behind the question, and what went wrong must still be read.
      showToast(gone ? 'This game isn’t in My Files any more, so it can’t be copied again. The game here still works.' : 'We couldn’t copy that game. Check your connection and try again. The game here is as it was.', true);
    }
    setBusy(false);
  };
  return (
    <div className="mini-from">
      <span><b>{name}</b><span className="hint">{busy ? 'Copying…' : `From a file, copied ${day(at)}`}</span></span>
      <MoreButton label="More for this game" disabled={busy} items={() => [
        { label: 'Open the game', icon: 'open', onClick: () => void window.open(`/doc/${id}`, '_blank', 'noreferrer') },
        { label: 'Copy the game again', icon: 'sync', onClick: () => void again() },
      ]} />
    </div>
  );
}
