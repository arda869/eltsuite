import type { JSONContent } from '@tiptap/core';
import { PHint, PSeg } from '../editor/ElementPanel';
import { INTERACTION_NAME, type Interaction } from '../lib/interaction';
import { picksIn, withPick } from '../lib/pickWay';

const KIND: Record<string, string> = { cards: 'Card pack', wheel: 'Wheel', boxes: 'Boxes' };
const WHO: Record<Interaction, string> = {
  class: 'One pile for the class. Every draw shows on everyone’s screen.',
  groups: 'Each group has its own pile.',
  own: 'Every learner draws on their own screen.',
};

/** How a pack of cards is played, in the pane beside the lesson while teaching: never above the cards. Who plays
 *  is the task's own choice; changing anything here keeps the cards drawn so far. */
export function PickPlay({ content, way, onWay, onChange }: { content: JSONContent | null; way: Interaction; onWay?: { allowed: Interaction[]; set: (to: Interaction) => void }; onChange: (next: JSONContent) => void }) {
  const picks = picksIn(content);
  if (!content || !picks.length) return null;
  return (
    <div className="pick-play">
      {picks.map((p, i) => {
        const id = String(p.attrs?.id ?? '');
        const name = KIND[String(p.attrs?.mode ?? 'cards')] ?? 'Card pack';
        return (
          <section key={id || i} className="el-sec" aria-label={picks.length > 1 ? `${name} ${i + 1}` : name}>
            <h4 className="el-sec-title">{picks.length > 1 ? `${name} ${i + 1}` : name}</h4>
            {i === 0 && (onWay && onWay.allowed.length > 1
              ? <PSeg label="Who plays" value={way} options={onWay.allowed.map((w) => [w, INTERACTION_NAME[w]] as const)} set={onWay.set} />
              : <div className="el-field"><span className="el-label">Who plays</span><span className="pick-play-way">{INTERACTION_NAME[way]}</span></div>)}
            {i === 0 && <PHint>{WHO[way]}</PHint>}
            <PSeg label="Cards" value={p.attrs?.repeat ? 'repeat' : 'once'} options={[['once', 'Each card once'], ['repeat', 'Cards can repeat']] as const} set={(v) => onChange(withPick(content, id, { repeat: v === 'repeat' }))} />
            {way === 'class' && <PSeg label="Who can draw" value={p.attrs?.whoDraws === 'anyone' ? 'anyone' : 'teacher'} options={[['teacher', 'Only I draw'], ['anyone', 'Any learner']] as const} set={(v) => onChange(withPick(content, id, { whoDraws: v }))} />}
          </section>
        );
      })}
    </div>
  );
}
