import { useEffect, useMemo, useRef, useState } from 'react';
import { getDoc } from 'firebase/firestore';
import type { JSONContent } from '@tiptap/core';
import { bodyRef } from './privateBodyRef';
import { taskRef, type AnswerDoc } from './tasks';

// The scores of minigames, in words, beside the results in Reports. A score is never a mark: nothing here is added to
// a result, an average or a download.

const isPlay = (r: unknown) => !!r && typeof r === 'object' && !Array.isArray(r) && !!(r as { mini?: unknown }).mini;
/** “40 points” for each answer to a minigame, found by lesson and learner. The games are read once, when somebody has played one. */
export function useGameScores(classId: string, answers: AnswerDoc[]): (itemId: string, uid: string | undefined) => string {
  const played = useMemo(() => answers.filter((a) => Object.values(a.responses ?? {}).some(isPlay)), [answers]);
  const [contents, setContents] = useState<Record<string, JSONContent | null>>({}), asked = useRef(new Set<string>());
  const [kit, setKit] = useState<{ score: (n: JSONContent, r: unknown) => string; games: (c: JSONContent | null) => JSONContent[] } | null>(null);
  const keys = [...new Set(played.map((a) => `${a.itemId}/${a.taskId}`))].sort().join(' ');
  useEffect(() => {
    if (!keys) return;
    let on = true;
    void Promise.all([import('../minigames/report'), import('../minigames/MiniTeach')]).then(([r, t]) => { if (on) setKit({ score: (n, x) => r.gameScore(t.gameOf(n), x), games: t.minisIn }); }).catch((e) => console.error(e));
    return () => { on = false; };
  }, [!!keys]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    for (const key of keys.split(' ')) {
      const id = `${classId}/${key}`, [itemId, taskId] = key.split('/');
      if (!key || asked.current.has(id)) continue;
      asked.current.add(id);
      void (async () => {
        const task = (await getDoc(taskRef(classId, itemId, taskId))).data() as { content?: JSONContent; restricted?: boolean } | undefined;
        const content = (task?.restricted ? ((await getDoc(bodyRef(classId, itemId, taskId))).data()?.content as JSONContent | undefined) : undefined) ?? task?.content ?? null;
        setContents((was) => ({ ...was, [id]: content }));
      })().catch((e) => { console.error(e); asked.current.delete(id); });
    }
  }, [classId, keys]);
  return (itemId, uid) => {
    if (!kit || !uid) return '';
    const says = played.filter((a) => a.itemId === itemId && a.learnerUid === uid).flatMap((a) => kit.games(contents[`${classId}/${itemId}/${a.taskId}`] ?? null).map((n) => kit.score(n, a.responses?.[String(n.attrs?.id ?? '')]))).filter(Boolean);
    return says.length > 2 ? `${says[0]} and ${says.length - 1} more games` : says.join(' · ');
  };
}
