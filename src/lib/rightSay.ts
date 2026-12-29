import type { JSONContent } from '@tiptap/core';
import { shownByEntry, shownEntry } from './keptPlaces';
import { packWant } from './pack';
import { numberQuestions, rowsOf } from './questionNumbers';
import { drawnCards, matchWant, questionIds, scoreQuestion, type AnswerKey, type Responses } from './questions';

/** A result in words, said one way wherever a learner sees it: “All 3 right”, or “2 of 3 right”. */
export function rightSay(got: number, total: number): string {
  if (got >= total) return total === 1 ? 'Right' : total === 2 ? 'Both right' : `All ${total} right`;
  return total === 1 && got <= 0 ? 'Not right' : `${Math.round(got * 10) / 10} of ${total} right`;
}

/** “Look at number 2.” or “Look at numbers 2 and 3.”: the numbers the task shows of what isn't right. '' when there are
 *  more than two, when one of them shows no number, or when two questions show the same one. `drawn`: the cards drawn. */
export function lookAt(content: JSONContent | null | undefined, key: AnswerKey, responses: Responses, drawn: Responses = responses): string {
  const doc = content ?? null, q = numberQuestions(doc, { cards: (node) => drawnCards(drawn[node.attrs?.id]) });
  const rows: Record<string, number> = {};
  const walk = (n: JSONContent) => { if (n.attrs?.id) rows[n.attrs.id] = rowsOf(n); n.content?.forEach(walk); };
  if (doc) walk(doc);
  const owners = new Map<string, Set<string>>(), wrong = new Set<string>();
  for (const { id } of questionIds(doc, drawn)) {
    const entry = key[id], s = scoreQuestion(entry, responses[id]);
    const line = q.lines[id], label = line ? line.label : q.listed.has(id) ? '' : String(q.numbers[id] ?? '');
    const own = (l: string, who: string) => owners.set(l, (owners.get(l) ?? new Set()).add(who));
    if (!line && (rows[id] ?? 1) > 1) {
      // A matching set has a number for each row.
      const e = shownEntry(entry ?? ({} as typeof entry)), given = shownByEntry(entry ?? {}, responses[id]), first = q.numbers[id];
      const want = e?.kind === 'match' ? matchWant(e, given) : e?.kind === 'pack' && e.t === 'matching' ? packWant(e, given) : null;
      for (let i = 0; i < rows[id]; i++) own(String(first + i), id);
      if (s.got >= s.max) continue;
      if (!want) return '';
      want.forEach((w, i) => { if (w >= 0 && (Array.isArray(given) ? given[i] : undefined) !== w) wrong.add(String(first + i)); });
      continue;
    }
    own(label, line ? `line${line.key}` : id);
    if (s.max > 0 && s.got < s.max) wrong.add(label);
  }
  const list = [...wrong];
  if (!list.length || list.length > 2 || list.some((l) => !/^\d+$/.test(l) || owners.get(l)!.size > 1)) return '';
  return list.length === 1 ? `Look at number ${list[0]}.` : `Look at numbers ${list[0]} and ${list[1]}.`;
}
