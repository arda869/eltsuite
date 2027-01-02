import { useEffect, useMemo, useState } from 'react';
import { useAppOn, useMyOrg } from '../lib/admin';
import type { Person } from '../lib/chat';
import { keepKnown, lastKnown } from '../lib/lastKnown';
import { useDirectory } from '../lib/directory';
import { placeCard, sendEach, type Told } from '../lib/sendMaterial';
import { answerPath, desk, roundNow, type SurveyState } from './store';

// Everybody a survey was sent to, and one message to those who haven't answered. With an anonymous survey nobody can say who
// has, so the message goes to everyone who was asked, and says so.

export function useAsked(id: string, title: string, state: SurveyState | null | undefined, uid: string) {
  const dir = useDirectory(), org = useMyOrg(), on = useAppOn()('messages');
  const asked = useMemo(() => {
    const out = new Map<string, { p: Person; classId?: string }>();
    for (const g of dir?.groups ?? []) for (const p of g.people) {
      if (p.key === uid || out.has(p.key)) continue;
      if (p.role === 'learner' && p.classId && state?.to.classes[p.classId]) out.set(p.key, { p, classId: p.classId });
      else if (p.role === 'teacher' && (state?.to.people[p.key] !== undefined || (state?.to.org && org?.teachers?.[p.key]))) out.set(p.key, { p });
    }
    return [...out.values()];
  }, [dir, state, org, uid]);
  const did = (done: Set<string>) => ({ p }: { p: Person }) => done.has(p.key) || (!!p.authUid && done.has(p.authUid));
  /** Who a reminder would go to now. */
  const left = async () => { if (state?.anonymous) return asked; const { people } = await desk<{ people: string[] }>(id, 'answered'), done = new Set(people); return asked.filter((x) => !did(done)(x)); };
  const tell = async (who: typeof asked, words: string): Promise<Told> => {
    const all: Told = { sent: [], notAllowed: [], failed: [] };
    if (!dir) return all;
    for (const c of [...new Set(who.map((x) => x.classId))]) { const t = await sendEach(dir.me, who.filter((x) => x.classId === c).map((x) => x.p), () => placeCard({ kind: 'survey', title, to: answerPath(id, c) }, dir.me, words, words)); for (const k of ['sent', 'notAllowed', 'failed'] as const) all[k].push(...t[k]); }
    return all;
  };
  return { asked, left, tell, did, on: on && !!dir };
}

/** How many of the people who were asked have answered the latest round, class by class, and who hasn't. For a survey with
 *  names only: null for an anonymous one, where even a number can say who has. */
export type Turnout = { /** The answers there were when they were counted, so every number changes together. */ n: number; done: number; of: number; /** Answers from people who weren't asked by name: by the link, or from somebody who has left the class since. */ more: number; byLink: boolean; groups: { key: string; name: string; done: number; of: number; left: string[] }[] };
type Who = { round: number; /** How many answers there were then. */ n: number; people: string[] };
export function useTurnout(id: string, state: SurveyState | null | undefined, { asked, did }: Pick<ReturnType<typeof useAsked>, 'asked' | 'did'>): { turnout: Turnout | null; /** They are being counted for the first time, so its place is kept. */ counting: boolean } {
  const r = roundNow(state), named = !!state && !state.anonymous, mark = r ? `${r.n}.${r.count}` : '', key = `surveyAnswered ${id}`;
  const [who, setWho] = useState<Who | null>(() => lastKnown<Who>(key) ?? null), [lost, setLost] = useState(''), now = named && r && who?.round === r.n && lost !== mark ? who : null, people = now?.people;
  useEffect(() => {
    if (!named || !r) return;
    if (!r.count) return setWho({ round: r.n, n: 0, people: [] });
    let on = true;
    const wait = window.setTimeout(() => void desk<{ people: string[] }>(id, 'answered').then((x) => { const w = keepKnown<Who>(key, { round: r.n, n: r.count, people: x.people }); if (on) setWho(w); }, () => on && setLost(mark)), who ? 300 : 0);
    return () => { on = false; window.clearTimeout(wait); };
  }, [id, named, mark]); // eslint-disable-line react-hooks/exhaustive-deps
  const counting = named && !!r?.count && !now && lost !== mark && !!(state.to.org || Object.keys(state.to.classes).length || Object.keys(state.to.people).length);
  const turnout = useMemo(() => {
    if (!people || !asked.length || !state) return null;
    const has = did(new Set(people)), groups = new Map<string, Turnout['groups'][number]>();
    for (const x of asked) {
      const key = x.classId ?? 'people', g = groups.get(key) ?? { key, name: x.classId ? state.to.classes[x.classId]?.name ?? 'A class' : 'Colleagues', done: 0, of: 0, left: [] };
      g.of++; if (has(x)) g.done++; else g.left.push(x.p.name);
      groups.set(key, g);
    }
    const all = [...groups.values()].sort((a, b) => a.name.localeCompare(b.name));
    const done = all.reduce((n, g) => n + g.done, 0), more = Math.max(0, now!.n - new Set(asked.filter(has).map((x) => x.p.key)).size);
    return { n: now!.n, done, of: asked.length, more, byLink: more > 0 && more === r!.by.link, groups: all };
  }, [people, asked, state]); // eslint-disable-line react-hooks/exhaustive-deps
  return { turnout, counting };
}
/** After the large number, on the dashboard and over the answers: “31” and “of 40 people answered”. Without everybody it was sent to, or with answers from others too, only how many answered. */
export const answeredWords = (n: number, t: Turnout | null) => (t && t.of && !t.more ? `of ${t.of === 1 ? '1 person' : `${t.of} people`} answered` : n === 1 ? 'person answered' : 'people answered');
/** “4 of 6 answered”. */
export const turnoutLine = (t: Turnout) => `${t.done} of ${t.of} answered${t.more ? t.byLink ? `, and ${t.more} by link` : `, and ${t.more} more` : ''}`;
