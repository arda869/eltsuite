import { MiniPick, MiniPlayed, MiniWords } from '../minigames/MiniFields';
import { CopyAgain } from '../minigames/CopyAgain';
import { MiniLink } from '../minigames/MiniLink';
import { MiniSoundFields } from '../minigames/MiniSoundFields';
import { miniNeeds } from '../minigames/needs';
import { miniOf } from '../minigames/MiniTask';
import { miniName, miniSection, newMini, type MiniGame } from '../minigames/model';
import { OfflineGame } from '../offline/OfflineGame';
import { useEditorClass } from './context';
import { PField, PSection } from './ElementPanel';
import type { ElementProps } from './elementKinds';

/** A minigame's words and how it is played, in its settings on the right. */
export function Setup({ node, update }: Pick<ElementProps, 'node' | 'update'>) {
  const { classId, games, taskTitle } = useEditorClass(), game = miniOf(node.attrs), change = (mini: MiniGame) => update({ mini });
  const needs = miniNeeds(game);
  return <>
    {/* The choice of game first, as in the file: its words follow from it. */}
    <PSection title="Game">
      <CopyAgain game={game} space={classId} onChange={change} />
      <div className="mini-opts"><PField label="Title" value={game.title} placeholder={miniName(game.game)} set={(title) => change({ ...game, title })} /><MiniPick game={game} onChange={change} /></div>
    </PSection>
    <PSection title={miniSection(game.game)}>
      <MiniWords game={game.items.length ? game : { ...game, items: newMini().items }} onChange={change} space={classId} />
      <MiniSoundFields game={game} onChange={change} space={classId} />
      {/* Under the boxes: it comes and goes while somebody types, and would move them. */}
      {needs && <p className="hint">{needs}</p>}
    </PSection>
    <PSection title="How it’s played"><div className="mini-opts"><MiniPlayed game={game} onChange={change} /></div></PSection>
    {games && node.attrs.id && <PSection title="Link to play"><MiniLink place={games.place(node.attrs.id)} uid={games.uid} title={game.title} game={game.game} needs={needs} before={games.save} /></PSection>}
    <PSection title="Offline game"><OfflineGame game={() => ({ title: game.title || taskTitle || '', space: classId, mini: game })} /></PSection>
  </>;
}
