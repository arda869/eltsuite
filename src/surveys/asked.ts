import { useMemo } from 'react';
import { useAppOn, useMyOrg } from '../lib/admin';
import type { Person } from '../lib/chat';
import { useDirectory } from '../lib/directory';
import { placeCard, sendEach, type Told } from '../lib/sendMaterial';
import { answerPath, desk, type SurveyState } from './store';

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
  /** Who a reminder would go to now. */
  const left = async () => { if (state?.anonymous) return asked; const { people } = await desk<{ people: string[] }>(id, 'answered'), done = new Set(people); return asked.filter((x) => !done.has(x.p.key) && !(x.p.authUid && done.has(x.p.authUid))); };
  const tell = async (who: typeof asked, words: string): Promise<Told> => {
    const all: Told = { sent: [], notAllowed: [], failed: [] };
    if (!dir) return all;
    for (const c of [...new Set(who.map((x) => x.classId))]) { const t = await sendEach(dir.me, who.filter((x) => x.classId === c).map((x) => x.p), () => placeCard({ kind: 'survey', title, to: answerPath(id, c) }, dir.me, words)); for (const k of ['sent', 'notAllowed', 'failed'] as const) all[k].push(...t[k]); }
    return all;
  };
  return { asked, left, tell, on: on && !!dir };
}
