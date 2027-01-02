import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from './firebase';
import { serverNow } from './serverTime';
import { opensAt, whyNot, type Limits, type MessageRules, type WhyNot } from '../../functions/messaging/class-rules.js';

export * from '../../functions/messaging/class-rules.js';

/** The line of an organisation its learners and teachers can read: what it allows in messages and discussions. */
export type Shown = Limits & { name?: string };
export function useOrgShown(org?: string | null): Shown | null {
  const [s, setS] = useState<Shown | null>(null);
  useEffect(() => {
    setS(null);
    if (org) return onSnapshot(doc(db, 'orgs', org, 'shown', 'messages'), (d) => setS((d.data() as Shown | undefined) ?? {}), () => setS({}));
  }, [org]);
  return s;
}

/** Minutes after midnight, as people write a time: 7:00, 21:30. */
export const timeText = (min: number) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`;
export const hoursText = (h: { from: number; to: number }) => `From ${timeText(h.from)} to ${timeText(h.to)}`;
export const myZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
/** “You can write from 7:00.” in the reader's own time, with the day when that isn't today or the next morning. */
export function fromWhen(at: number | null, now = serverNow()) {
  if (at === null) return 'You can’t write here now.';
  const d = new Date(at), far = at - now > 24 * 3600_000;
  return `You can write from ${timeText(d.getHours() * 60 + d.getMinutes())}${far ? ` on ${d.toLocaleDateString('en-GB', { weekday: 'long' })}` : ''}.`;
}

/** Why this learner can't write now, in their words. Looked at again as a time comes round. */
export function useWhyNot(r: MessageRules | null, chat: Parameters<typeof whyNot>[1], live: Parameters<typeof whyNot>[2]['live']): { why: WhyNot; words: string } {
  const [, tick] = useState(0), timed = !!r?.hours.length;
  useEffect(() => {
    if (!timed) return;
    const t = window.setInterval(() => tick((x) => x + 1), 15_000);
    return () => window.clearInterval(t);
  }, [timed]);
  const now = serverNow(), why = r ? whyNot(r, chat, { now, live }) : '';
  const words = !why ? '' : why === 'hours' ? fromWhen(opensAt(r!.hours, now), now) : why === 'off' ? (r!.on ? 'The class chat is off. You can write to your teacher.' : 'Messages are off in your class. You can still read them.') : why === 'who' ? 'You can only read this chat.' : why === 'lesson' ? 'The class chat is closed in this lesson.' : live ? 'Only teachers can write here now.' : 'Your teacher’s messages to the class appear here.';
  return { why, words };
}
