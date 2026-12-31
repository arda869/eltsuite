import type { JSONContent } from '@tiptap/core';
import { PSeg } from '../editor/ElementPanel';
import type { Interaction } from '../lib/interaction';
import { picksIn, withPick } from '../lib/followWay';

const KIND: Record<string, string> = { cards: 'Card pack', wheel: 'Wheel', boxes: 'Boxes' };

/** Who draws from the class's one pile: under Interaction in Teach live, and in the pane while teaching. */
export function PickWhoDraws({ content, id = null, onChange }: { content: JSONContent; id?: string | null; onChange: (next: JSONContent) => void }) {
  const packs = picksIn(content).filter((p) => id === null || p.attrs?.id === id);
  if (!packs.length) return null;
  return <PSeg label="Who can draw" value={packs.every((p) => p.attrs?.whoDraws === 'anyone') ? 'anyone' : 'teacher'} options={[['teacher', 'Only I draw'], ['anyone', 'Any learner']] as const} set={(v) => onChange(withPick(content, id, { whoDraws: v }))} />;
}

/** A pack of cards in the pane beside the lesson while teaching: never above the cards. Who plays is the task's
 *  own menu (Whole class, On their own, Pairs or groups). Changing anything here keeps the cards drawn so far. */
export function PickPlay({ content, way, onChange }: { content: JSONContent | null; way: Interaction; onChange: (next: JSONContent) => void }) {
  const picks = picksIn(content);
  if (!content || !picks.length) return null;
  return (
    <div className="pick-play">
      {picks.map((p, i) => {
        const id = String(p.attrs?.id ?? '');
        const name = (KIND[String(p.attrs?.mode ?? 'cards')] ?? 'Card pack') + (picks.length > 1 ? ` ${i + 1}` : '');
        return (
          <section key={id || i} className="el-sec" aria-label={name}>
            <h4 className="el-sec-title">{name}</h4>
            <PSeg label="Cards" value={p.attrs?.repeat ? 'repeat' : 'once'} options={[['once', 'Each card once'], ['repeat', 'Cards can repeat']] as const} set={(v) => onChange(withPick(content, id, { repeat: v === 'repeat' }))} />
            {way === 'class' && <PickWhoDraws content={content} id={id} onChange={onChange} />}
          </section>
        );
      })}
    </div>
  );
}
