import { createContext, useEffect, useMemo, useRef, useState } from 'react';
import { serverNow } from './serverTime';
import { shortName } from './shortNames';
import type { TeachCopies } from './teachCopies';

// “Play with …”: while a lesson is taught live to one learner, the teacher can take a place as a real player in the open task's minigame or
// communicative activity. It is said in the teacher's own presence in the copy (`plays`, copyStore.ts), so it ends by itself when their page
// closes, and the learner goes on as they would alone. With two learners in a copy nothing here applies.

/** For the task's communicative activity (LiveActivity.tsx): which learner the teacher wants to play with, or null. */
export type PlayWithNow = { /** The learner's account. */ uid: string; name: string } | null;
export const PlayWith = createContext<PlayWithNow>(null);
/** On the learner's screen: whether a teacher says, in this copy, that they are playing. An activity goes on without one who has gone. */
export const TeacherPlays = createContext(false);

const keyOf = (classId: string) => `play-with:${classId}`;
const chosen = (classId: string): boolean | null => { try { const v = sessionStorage.getItem(keyOf(classId)); return v === null ? null : v === '1'; } catch { return null; } };

type Person = { uid: string; name: string };
/** The one learner of the open copy: whoever is in it, or the only one it is for. null with none or several. */
export function onlyLearner(copies: Pick<TeachCopies, 'active' | 'here' | 'copies'>): Person | null {
  const here = Object.entries(copies.here).filter(([, p]) => !p.teacher), all = (copies.active?.people ?? copies.copies?.list.flatMap((c) => c.people) ?? []).filter((p) => p.uid);
  if (here.length > 1) return null;
  if (here.length) return { uid: here[0][0], name: here[0][1].n };
  return all.length === 1 ? { uid: all[0].uid, name: all[0].name } : null;
}
export function usePlayWith(o: { classId: string; taskId: string; copies: TeachCopies; me: string; /** The task has something for two, and it is taught now. */ on: boolean; /** This screen teaches the lesson. */ lead: boolean; /** How many learners the class has. */ size: number; say: (since: number | null) => void; open: (copy: string) => void }) {
  const { classId, copies, me } = o;
  const [choice, setChoice] = useState(() => chosen(classId)), learner = o.on ? onlyLearner(copies) : null;
  // On from the start where the class has one learner. A second teacher who looks in doesn't play unless they say so.
  const want = choice ?? (o.size === 1 && o.lead);
  const other = Object.entries(copies.here).filter(([uid, p]) => uid !== me && p.teacher && p.plays).map(([, p]) => p.n)[0] ?? '';
  // Each learner has their own copy: the game is there, so the teacher goes to it once. They can leave it again. Starting an activity can
  // put the learner in another copy (a new group): the teacher goes there too.
  const taken = useRef(''), own = !copies.active && copies.copies?.way !== 'class' ? copies.copies?.list.find((c) => c.people.length === 1 && c.people[0].uid === learner?.uid)?.id ?? '' : '';
  const place = `${o.taskId}:${own}`, goes = want && own && taken.current !== place;
  useEffect(() => { if (!goes) return; taken.current = place; o.open(own); }, [goes, own, place]); // eslint-disable-line react-hooks/exhaustive-deps
  const plays = !!learner && want && !!copies.active && !other, since = useRef<number | null>(null);
  if (plays) since.current ??= serverNow(); else since.current = null;
  const said = since.current, { say } = o;
  useEffect(() => { say(said); }, [said, say]);
  const uid = learner?.uid ?? '', name = learner?.name ?? '';
  return {
    learner, other, plays, now: useMemo((): PlayWithNow => (plays ? { uid, name } : null), [plays, uid, name]),
    set: (on: boolean) => { try { sessionStorage.setItem(keyOf(classId), on ? '1' : '0'); } catch { /* it is remembered while this page is open */ } setChoice(on); if (on && own) { taken.current = place; o.open(own); } },
  };
}
/** The switch, in the pane at the right: the same for minigames and activities. */
export function PlayWithSwitch({ p }: { p: ReturnType<typeof usePlayWith> }) {
  if (!p.learner) return null;
  const name = shortName(p.learner.name, []);
  return <div className="pick-play"><section className="el-sec" aria-label={`Play with ${name}`}>
    <label className="switch-row"><span>Play with {name}</span><input type="checkbox" role="switch" checked={p.plays} disabled={!!p.other} onChange={(e) => p.set(e.target.checked)} /></label>
    <p className="hint">{p.other ? `${p.other} is playing with ${name} now.` : p.plays ? 'You’re a player now. Turn this off to see everything.' : 'Take the other player’s place in this task.'}</p>
  </section></div>;
}
