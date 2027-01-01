import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { JSONContent } from '@tiptap/core';
import { saveBoards, saveFinals } from '../lib/copyStore';
import { CLASS_COPY, isLearnerCopy, readAnswers } from '../lib/copies';
import type { Interaction } from '../lib/interaction';
import type { TeachCopies } from '../lib/teachCopies';
import { serverNow } from '../lib/serverTime';
import { allDone, compares, finalLines, latestPlay, type FinalEntry, type MiniFinal } from './final';
import { kindOf } from './kinds';
import { MINI_SETTINGS, miniName, newMini, wholeItems, type MiniGame } from './model';
import { hasPlayed, playFrom, scoreOf } from './rules';
import type { MiniPlace } from './together';
import { shortName } from '../lib/shortNames';
import '../editor/element-bar.css';
import '../editor/element-tab.css';

// The minigames of a task while it is taught live: their settings in the pane beside the lesson, and the class
// leaderboard and the final scores, which this screen works out and gives to each learner in their own copy.

/** The minigames in a task. */
export function minisIn(content: JSONContent | null | undefined): JSONContent[] {
  if (!content) return [];
  return [...(content.type === 'miniGame' ? [content] : []), ...(content.content ?? []).flatMap(minisIn)];
}
/** Those with a score to put on a leaderboard: a game where people talk has none. */
const scored = (n: JSONContent) => !kindOf((n.attrs?.mini as MiniGame | null)?.game ?? 'bridge').talk;
export const gameOf = (n: JSONContent): MiniGame => { const m = (n.attrs?.mini ?? {}) as Partial<MiniGame>; return { ...newMini(), ...m, items: wholeItems(m.items), settings: { ...MINI_SETTINGS, ...m.settings } }; };
export const withMini = (n: JSONContent, id: string, attrs: Record<string, unknown>): JSONContent =>
  n.type === 'miniGame' && n.attrs?.id === id ? { ...n, attrs: { ...n.attrs, ...attrs } } : n.content ? { ...n, content: n.content.map((c) => withMini(c, id, attrs)) } : n;

/** The final scores of the task's games, for the pane: which are up, which have a score to show, and the button. */
export type MiniFinalsTeach = { of: Record<string, MiniFinal>; ready: Record<string, number>; show: (gameId: string) => void; hide: (gameId: string) => void };

export function MiniTools({ content, way, finals, playing = false, one = false, onChange }: { content: JSONContent; way: Interaction; /** The teacher plays with the learner (lib/playWith.tsx), so it is not a game on one device. */ playing?: boolean; /** A class of one: nobody to compare scores with. */ one?: boolean; /** None in a test: nobody sees anybody else's score there. */ finals?: MiniFinalsTeach | null; onChange: (next: JSONContent) => void }) {
  const all = minisIn(content).filter(scored);
  if (way === 'class' || !all.length || (way === 'groups' && !finals)) return null;
  return (
    <div className="pick-play">
      {all.map((n) => {
        const id = String(n.attrs?.id ?? ''), m = n.attrs?.mini as MiniGame | null, name = m?.title?.trim() || miniName(m?.game ?? 'bridge'), final = n.attrs?.final !== false, up = !!finals?.of[id]?.up;
        return (
          <section key={id} className="el-sec" aria-label={name}>
            <h4 className="el-sec-title">{name}</h4>
            {way === 'own' && <>
              {!playing && <p className="hint">Each learner plays on their own device. To play one game together on the board, choose Whole class under Interaction.</p>}
              {!one && <><label className="switch-row"><span>Class leaderboard</span><input type="checkbox" role="switch" checked={!!n.attrs?.board} onChange={(e) => onChange(withMini(content, id, { board: e.target.checked }))} /></label>
              <p className="hint">While they play, learners see the best scores so far.</p></>}
            </>}
            {finals && !one && <>
              <label className="switch-row"><span>Final scores</span><input type="checkbox" role="switch" checked={final} onChange={(e) => onChange(withMini(content, id, { final: e.target.checked }))} /></label>
              <p className="hint">When everyone has finished, the whole class sees every {way === 'groups' ? 'group' : 'name'} and score.</p>
              {final && <button type="button" className="btn small-btn mf-show" disabled={!up && !finals.ready[id]} onClick={() => (up ? finals.hide(id) : finals.show(id))}>{up ? 'Hide the final scores' : 'Show the final scores'}</button>}
              {final && !up && !finals.ready[id] && <p className="hint">You can show these when two {way === 'groups' ? 'groups' : 'learners'} have played.</p>}
            </>}
            <p className="hint">These scores don’t count as marks.</p>
          </section>
        );
      })}
    </div>
  );
}

/** Keeps the leaderboards in the learners' copies in step with their games, while the teacher has the task open. */
export function useMiniBoards({ classId, content, version, copies, on }: { classId: string; content: JSONContent | null | undefined; version: string; copies: TeachCopies; on: boolean }) {
  const has = useMemo(() => minisIn(content).map((n) => ({ id: String(n.attrs?.id ?? ''), board: !!n.attrs?.board && scored(n), game: gameOf(n) })), [content]);
  const task = copies.main?.id ?? '', own = copies.copies?.way === 'own';
  const boards = useMemo(() => {
    if (!on || !own || !has.length) return '';
    const there = copies.copies!.list.filter((c) => isLearnerCopy(c.id) && (copies.data[c.id]?.p || copies.data[c.id]?.r));
    const lines = Object.fromEntries(has.filter((h) => h.board).map(({ id, game }) => [id, there.flatMap((c) => {
      const r = readAnswers(copies.data[c.id]?.r?.[version])[id], play = playFrom(r);
      return play && hasPlayed(r) ? [{ copy: c.id, n: shortName(c.name, copies.copies!.list.map((x) => x.name)), s: scoreOf(play, game) }] : [];
    }).sort((a, b) => b.s - a.s || a.n.localeCompare(b.n))]));
    return JSON.stringify(Object.fromEntries(there.map((c) => [c.id, Object.keys(lines).length ? Object.fromEntries(Object.entries(lines).map(([id, l]) => [id, l.map(({ copy, ...x }): MiniPlace => (copy === c.id ? { ...x, me: 1 } : x))])) : null])));
  }, [on, own, has, copies.copies, copies.data, version]);
  useEffect(() => {
    if (!boards || boards === '{}' || !task) return;
    const t = window.setTimeout(() => void saveBoards(classId, task, JSON.parse(boards)).catch(() => {}), 400);
    return () => window.clearTimeout(t);
  }, [boards, classId, task]);
}

const AFTER = 3000;
/** The final scores of the task's games. What is up is kept in the copies themselves, so it is the same after the teacher's
 * page loads again, for a second teacher and for a learner who comes late. `lead`: this screen keeps them in step and brings
 * them by themselves; any teacher's screen can show and hide them. `inLesson`: the learners in the lesson now, by account. */
export function useMiniFinals({ classId, content, copies, on, lead, inLesson }: { classId: string; content: JSONContent | null | undefined; copies: TeachCopies; on: boolean; lead: boolean; inLesson: string[] }): MiniFinalsTeach | null {
  const task = copies.main?.id ?? '', plan = copies.copies, apart = on && !!plan && plan.way !== 'class' && !!task;
  const games = useMemo(() => minisIn(content).filter(scored).map((n) => ({ id: String(n.attrs?.id ?? ''), game: gameOf(n), final: n.attrs?.final !== false })), [content]);
  const now = useMemo(() => {
    if (!apart) return null;
    const names = plan!.list.flatMap((c) => c.people.map((p) => p.name)), there = plan!.list.filter((c) => c.id !== CLASS_COPY && copies.data[c.id]);
    const waiting = inLesson.filter((uid) => { const c = plan!.list.find((x) => x.people.some((p) => p.uid === uid)); return !!c && !Object.keys(copies.data[c.id]?.p ?? {}).some((u) => c.people.some((p) => p.uid === u)); }).length;
    return { there: there.map((c) => c.id), games: Object.fromEntries(games.map((g) => {
      const all = there.map((c): FinalEntry => {
        const data = copies.data[c.id], single = isLearnerCopy(c.id);
        return { copy: c.id, name: single ? shortName(c.name, names) : c.name, ...(single ? {} : { who: c.people.map((p) => shortName(p.name, names)) }), here: c.people.some((p) => !!data.p?.[p.uid]),
          answer: c.versions.map((v) => readAnswers(data.r?.[v])[g.id]).find((r) => playFrom(r)) };
      });
      const lines = finalLines(g.game, all), kept = there.map((c) => copies.data[c.id].final?.[g.id]).filter((f): f is MiniFinal => !!f).sort((a, b) => b.t - a.t)[0] as MiniFinal | undefined;
      return [g.id, { on: g.final && compares(lines), lines, kept, due: g.final && !kept?.up && allDone(all, lines, waiting, kept) }];
    })) };
  }, [apart, plan, copies.data, games, inLesson.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const latest = useRef(now); latest.current = now;
  /** What every copy of the task is given: its own line is marked. */
  const giving = (id: string, say: Pick<MiniFinal, 'up' | 't' | 'r'> | null, from = latest.current) => {
    const g = from?.games[id]; if (!g) return {};
    return Object.fromEntries(from!.there.map((copy) => [copy, say && { ...say, ...(say.up ? { l: g.lines.map((l) => (l.copy === copy ? { ...l.line, me: 1 as const } : l.line)) } : {}) }]));
  };
  const say = useCallback((id: string, up: 1 | 0) => {
    const g = latest.current?.games[id]; if (!g) return;
    void saveFinals(classId, task, id, giving(id, { up, t: serverNow(), r: latestPlay(g.lines) })).catch(() => {});
  }, [classId, task]);
  // While they are up, a new score goes into every copy, and somebody who has just come gets them too. Turned off, they go.
  const next = now && lead ? JSON.stringify(Object.fromEntries(Object.entries(now.games).filter(([, g]) => g.kept?.up).map(([id, g]) => [id, giving(id, g.on ? { up: 1, t: g.kept!.t, r: g.kept!.r } : null, now)]))) : '';
  useEffect(() => {
    if (!next || next === '{}') return;
    const t = window.setTimeout(() => { for (const [id, f] of Object.entries(JSON.parse(next) as Record<string, Record<string, MiniFinal | null>>)) void saveFinals(classId, task, id, f).catch(() => {}); }, 300);
    return () => window.clearTimeout(t);
  }, [next, classId, task]);
  // Everyone has finished: a moment to see their own result, then the last screen.
  const due = now && lead ? Object.entries(now.games).filter(([, g]) => g.due).map(([id]) => id).join() : '';
  useEffect(() => {
    if (!due) return;
    const t = window.setTimeout(() => { for (const id of due.split(',')) if (latest.current?.games[id]?.due) say(id, 1); }, AFTER);
    return () => window.clearTimeout(t);
  }, [due, say]);
  const seen = now ? JSON.stringify(Object.entries(now.games).map(([id, g]) => [id, g.on && g.kept?.up ? { up: 1, t: g.kept.t, r: g.kept.r, l: g.lines.map((l) => l.line) } : null, compares(g.lines) ? g.lines.length : 0])) : '';
  return useMemo(() => {
    if (!seen) return null;
    const all = JSON.parse(seen) as [string, MiniFinal | null, number][];
    return { of: Object.fromEntries(all.flatMap(([id, f]) => (f ? [[id, f]] : []))), ready: Object.fromEntries(all.map(([id, , n]) => [id, n])), show: (id) => say(id, 1), hide: (id) => say(id, 0) };
  }, [seen, say]);
}
