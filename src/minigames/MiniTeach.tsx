import { useEffect, useMemo } from 'react';
import type { JSONContent } from '@tiptap/core';
import { saveBoards } from '../lib/copyStore';
import { isLearnerCopy, readAnswers } from '../lib/copies';
import type { Interaction } from '../lib/interaction';
import type { TeachCopies } from '../lib/teachCopies';
import { kindOf } from './kinds';
import { MINI_SETTINGS, miniName, newMini, wholeItems, type MiniGame } from './model';
import { hasPlayed, playFrom, scoreOf } from './rules';
import type { MiniPlace } from './together';
import { shortName } from '../lib/shortNames';

// The minigames of a task while it is taught live: their settings in the pane beside the lesson, and the class
// leaderboard, which this screen works out and gives to each learner in their own copy.

/** The minigames in a task. */
export function minisIn(content: JSONContent | null | undefined): JSONContent[] {
  if (!content) return [];
  return [...(content.type === 'miniGame' ? [content] : []), ...(content.content ?? []).flatMap(minisIn)];
}
/** Those with a score to put on a leaderboard: a game where people talk has none. */
const scored = (n: JSONContent) => !kindOf((n.attrs?.mini as MiniGame | null)?.game ?? 'bridge').talk;
const gameOf = (n: JSONContent): MiniGame => { const m = (n.attrs?.mini ?? {}) as Partial<MiniGame>; return { ...newMini(), ...m, items: wholeItems(m.items), settings: { ...MINI_SETTINGS, ...m.settings } }; };
export const withMini = (n: JSONContent, id: string, attrs: Record<string, unknown>): JSONContent =>
  n.type === 'miniGame' && n.attrs?.id === id ? { ...n, attrs: { ...n.attrs, ...attrs } } : n.content ? { ...n, content: n.content.map((c) => withMini(c, id, attrs)) } : n;

export function MiniTools({ content, way, onChange }: { content: JSONContent; way: Interaction; onChange: (next: JSONContent) => void }) {
  const all = minisIn(content).filter(scored);
  if (way !== 'own' || !all.length) return null;
  return (
    <div className="pick-play">
      {all.map((n) => {
        const id = String(n.attrs?.id ?? ''), m = n.attrs?.mini as MiniGame | null, name = m?.title?.trim() || miniName(m?.game ?? 'bridge');
        return (
          <section key={id} className="el-sec" aria-label={name}>
            <h4 className="el-sec-title">{name}</h4>
            <label className="switch-row"><span>Class leaderboard</span><input type="checkbox" role="switch" checked={!!n.attrs?.board} onChange={(e) => onChange(withMini(content, id, { board: e.target.checked }))} /></label>
            <p className="hint">Learners see everyone’s first name and score. The score never counts as a mark.</p>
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
