import { clashOf, type Session } from '../../lib/sessions';
import { shortDay } from './dates';

/** What else is in the calendar at that time, in words for the forms: “You have A2 Morning at that time.” */
export function clashLine(at: Pick<Session, 'start' | 'mins' | 'repeat' | 'tz'>, others: Session[], classes: { id: string; name: string }[]): string | undefined {
  const hit = clashOf(at, others);
  return hit && `You have ${classes.find((c) => c.id === hit.o.s.classId)?.name ?? (hit.o.s.title || 'a meeting')} at that time${hit.start === at.start ? '' : ` on ${shortDay(hit.start)}`}.`;
}
