import { lineOf, type LastLine } from './chatLast';
import { firstSaid } from './teacherName';

/** The line in a list of chats, with who wrote it. A folded one (from someone this person blocked) names nobody. */
export const listLine = (c: { kind: string; last?: LastLine; fromBlocked?: boolean }, me: string) => (!c.last ? 'No messages yet'
  : c.last.by === me ? `You: ${lineOf(c.last)}` : c.kind === 'group' && !c.fromBlocked ? `${firstSaid(c.last.name)}: ${lineOf(c.last)}` : lineOf(c.last));
