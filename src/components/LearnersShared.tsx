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

const SHARED = new Set(['survey', 'board', 'drawBoard']);
const sharedIn = (n: JSONContent | null | undefined): JSONContent[] => (!n ? [] : SHARED.has(n.type ?? '') ? [n] : (n.content ?? []).flatMap(sharedIn));

// The surveys and boards of one lesson or self-practice, under its results in Reports. There is nothing to mark in
// them, and self-practice has no teaching view, so this is where the teacher reads them, takes a message out or
// locks a drawing board.
export function LearnersShared({ c, item, learners, me }: { c: ClassDoc; item: Item; learners: Learner[]; me: { uid: string; name: string } }) {
  const [raw, setRaw] = useState<Task[]>([]);
  useEffect(() => onSnapshot(query(tasksCol(c.id, item.id), orderBy('order')), (s) => setRaw(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Task, 'id'>) }))), () => {}), [c.id, item.id]);
  const tasks = useTaskBodies(c.id, item.id, raw, () => true);
  const people = useMemo(() => learners.map((l) => ({ id: l.id, name: l.displayName })), [learners]);
  const avatars = useLearnerAvatars(c.id);
  const found = tasks.filter((t) => t.kind !== 'section').map((t) => ({ t, nodes: sharedIn(t.content) })).filter((x) => x.nodes.length);
  if (!found.length) return null;
  return (
    <ClassAvatarsContext.Provider value={avatars}>
      <section className="rp-shared">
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
      </section>
    </ClassAvatarsContext.Provider>
  );
}
