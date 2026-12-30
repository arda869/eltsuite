import type { JSONContent } from '@tiptap/core';
import { createContext, useEffect, useMemo, useRef, useState } from 'react';
import { leaveTo, pageBefore } from '../../lib/backStep';
import type { Task } from '../../lib/tasks';
import { lookOf, miniName, type MiniGame, type MiniKind, type MiniLook } from '../model';
import { miniNeeds } from '../needs';
import { pictureOf } from '../worlds';
import { gameAhead, type Next } from './ahead';
import { arrived, cross } from './cross';
import { onGamePhone } from './phone';

// The games of a lesson on a phone: which one is played after which, and the one the shelf of games asked for, which opens by
// itself. The lesson's page says it (LearnerLesson); a game anywhere else has no next one from here.

export type LessonGame = { task: string; id: string; name: string; game: MiniKind; look: MiniLook };
/** Every minigame in a task, in order. */
export function minisIn(doc: JSONContent | null | undefined, out: { id: string; mini: MiniGame }[] = []) {
  if (doc?.type === 'miniGame' && doc.attrs?.id && doc.attrs.mini) out.push({ id: String(doc.attrs.id), mini: doc.attrs.mini as MiniGame });
  doc?.content?.forEach((n) => minisIn(n, out));
  return out;
}
/** The games of a lesson's tasks that this learner can play now. */
export const gamesOf = (tasks: Task[], look: MiniLook): LessonGame[] => tasks.flatMap((t) => (t.locked || t.hidden || t.exam || t.kind === 'section' ? [] : minisIn(t.content).filter(({ mini }) => mini.items?.length && !miniNeeds(mini)).map(({ id, mini }) => ({ task: t.id, id, name: mini.title?.trim() || miniName(mini.game), game: mini.game, look: lookOf(mini, look) }))));

/** What the shelf asked a lesson for. It lasts until the game opens, or the page is loaded again. */
let wanted: { item: string; game: string } | null = null;
export const askFor = (item: string, game: string) => { wanted = { item, game }; };

export type Flow = { open: string; /** It is open. */ here: () => void; left: () => void; missed: () => void; next: (id: string) => Next | null };
export const MiniFlow = createContext<Flow | null>(null);

/** `on`: the learner is on their own here. In a lesson taught live the teacher says what comes next. `alone`: the lesson is one game
 * on its own in the class, which opens as it does from the shelf, and leaving it leaves the page. */
export function useLessonGames(item: string, tasks: Task[], look: MiniLook, on: boolean, go: (task: string) => void, alone = false): Flow | null {
  const [phone] = useState(onGamePhone), [open, setOpen] = useState(''), [came, setCame] = useState(false);
  const list = useMemo(() => (phone && on ? gamesOf(tasks, look) : []), [phone, on, tasks, look]);
  const begun = useRef('');
  useEffect(() => {
    if (!alone || wanted?.item === item || list.length !== 1 || begun.current === item) return;
    begun.current = item; setCame(true); setOpen(list[0].id);
  }, [alone, item, list]);
  useEffect(() => {
    if (!wanted || wanted.item !== item || !tasks.length) return;
    const g = list.find((x) => x.id === wanted!.game);
    if (g) { setCame(true); setOpen(g.id); go(g.task); return; }
    // Its words can come a moment later. A game that isn't theirs to play now leaves them in the lesson.
    const t = window.setTimeout(() => { wanted = null; arrived(); }, 2500); return () => window.clearTimeout(t);
  }, [list, item, tasks.length]); // eslint-disable-line react-hooks/exhaustive-deps
  // The lesson's first game is ready before its task is.
  useEffect(() => (list[0] ? gameAhead(list[0].game, list[0].look, 2000) : undefined), [list[0]?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return useMemo(() => (!phone ? null : {
    open,
    here: () => { wanted = null; },
    // Leaving a game that was opened from the shelf goes back to the shelf.
    left: () => { setOpen(''); const before = pageBefore(); if (came && before && (alone || /[?&]part=games/.test(before))) leaveTo(); setCame(false); },
    missed: () => { wanted = null; setOpen(''); setCame(false); arrived(); },
    next: (id) => {
      const g = list[list.findIndex((x) => x.id === id) + 1];
      return g && list.some((x) => x.id === id) ? { name: g.name, game: g.game, look: g.look, go: () => { cross(pictureOf(g.game, g.look)); setOpen(g.id); go(g.task); } } : null;
    },
  }), [phone, open, came, list, alone]); // eslint-disable-line react-hooks/exhaustive-deps
}
