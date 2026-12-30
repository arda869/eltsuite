import { useEffect, useMemo, useState } from 'react';
import { onSnapshot, orderBy, query } from 'firebase/firestore';
import type { JSONContent } from '@tiptap/react';
import type { ClassDoc, Item } from '../lib/classes';
import type { Learner } from '../lib/learners';
import { tasksCol, type Task } from '../lib/tasks';
import { useTaskBodies } from '../lib/groups';
import { isSelfPractice } from '../lib/itemKind';
import { ClassAvatarsContext, useLearnerAvatars } from '../lib/avatars';
import { Board, type BoardAttrs, type BoardMe } from './Board';
import { BoardTask, type BoardAttrs2 } from './BoardTask';
import { SurveyBlock } from './Survey';
import type { AnswerDoc } from '../lib/tasks';
import { gameReport } from '../minigames/report';
import { gameOf, minisIn } from '../minigames/MiniTeach';
import { miniName } from '../minigames/model';

const SHARED = new Set(['survey', 'board', 'drawBoard']);
const sharedIn = (n: JSONContent | null | undefined): JSONContent[] => (!n ? [] : SHARED.has(n.type ?? '') ? [n] : (n.content ?? []).flatMap(sharedIn));

/** Each learner's score in a game, and the words to look at again. A game marks itself and its score is never a mark, so the results
 * above say nothing about it. */
function GamePlayed({ under, node, learners, answers }: { /** The name over it already. */ under: string; node: JSONContent; learners: Learner[]; answers: AnswerDoc[] }) {
  const game = gameOf(node), id = String(node.attrs?.id ?? ''), name = game.title.trim() || miniName(game.game);
  const { lines, hard } = gameReport(game, learners.map((l) => ({ id: l.id, name: l.displayName, response: answers.find((a) => (a.learnerId === l.id || (!!l.authUid && a.learnerUid === l.authUid)) && a.responses?.[id] !== undefined)?.responses[id] })));
  return (
    <div className="rp-game" data-game={id}>
      {name !== under && <h4>{name}</h4>}
      {hard.length > 0 && <p>Practise again: {hard.map((h) => `${h.word} (${h.n})`).join(', ')}</p>}
      <div className="rp-scroll"><table className="rp-table">
        <thead><tr><th scope="col">Learner</th><th scope="col">Score</th><th scope="col">Wrong the first time</th></tr></thead>
        <tbody>{lines.map((l) => <tr key={l.id}><td>{l.name}</td><td>{l.says}</td><td>{l.missed.join(', ') || '–'}</td></tr>)}</tbody>
      </table></div>
    </div>
  );
}

// The minigames, and the surveys and boards of one lesson or self-practice, under its results in Reports. There is nothing to mark in
// them, and self-practice has no teaching view, so this is where the teacher reads them, takes a message out or
// locks a drawing board.
export function LearnersShared({ c, item, learners, answers, me }: { c: ClassDoc; item: Item; learners: Learner[]; answers: AnswerDoc[]; me: { uid: string; name: string } }) {
  const [raw, setRaw] = useState<Task[]>([]);
  useEffect(() => onSnapshot(query(tasksCol(c.id, item.id), orderBy('order')), (s) => setRaw(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Task, 'id'>) }))), () => {}), [c.id, item.id]);
  const tasks = useTaskBodies(c.id, item.id, raw, () => true);
  const people = useMemo(() => learners.map((l) => ({ id: l.id, name: l.displayName })), [learners]);
  const avatars = useLearnerAvatars(c.id);
  const found = tasks.filter((t) => t.kind !== 'section').map((t) => ({ t, nodes: sharedIn(t.content) })).filter((x) => x.nodes.length);
  const games = tasks.filter((t) => t.kind !== 'section').map((t) => ({ t, nodes: minisIn(t.content) })).filter((x) => x.nodes.length);
  if (!found.length && !games.length) return null;
  return (
    <ClassAvatarsContext.Provider value={avatars}>
      {games.length > 0 && <section className="rp-shared">
        <h3>Minigames</h3>
        <p className="hint">These scores don’t count as marks.</p>
        {games.map(({ t, nodes }) => (
          <div key={t.id} className="cw-topic rp-shared-task" data-task={t.id}>
            {t.title.trim() && <b>{t.title}{t.variant && t.family !== t.id ? ` · ${t.variant}` : ''}</b>}
            {nodes.map((n) => <GamePlayed key={String(n.attrs?.id ?? '')} under={t.title.trim()} node={n} learners={learners} answers={answers.filter((a) => a.itemId === item.id && a.taskId === t.id)} />)}
          </div>
        ))}
      </section>}
      {found.length > 0 && <section className="rp-shared">
        <h3>Surveys and boards</h3>
        {found.map(({ t, nodes }) => {
          const boardMe: BoardMe = { classId: c.id, taskId: t.id, itemId: item.id, uid: me.uid, name: me.name, teacher: true, people, practice: isSelfPractice(item.type) };
          return (
            <div key={t.id} className="cw-topic rp-shared-task" data-task={t.id}>
              <b>{t.title || 'Untitled task'}{t.variant && t.family !== t.id ? ` · ${t.variant}` : ''}</b>
              {nodes.map((n) => {
                const id = String(n.attrs?.id ?? '');
                return n.type === 'survey' ? <SurveyBlock key={id} attrs={n.attrs as never} classId={c.id} teacher />
                  : n.type === 'board' ? <Board key={id} attrs={n.attrs as BoardAttrs} me={boardMe} />
                    : <div key={id} className="drawboard"><BoardTask a={n.attrs as BoardAttrs2} me={boardMe} classmates={people} /></div>;
              })}
            </div>
          );
        })}
      </section>}
    </ClassAvatarsContext.Provider>
  );
}
