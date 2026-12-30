// A small, kind way on for a learner who has gone quiet: a few beginnings that fit what the partner has just said.
// Taken from the sentence itself, here in the browser: nothing is asked of AI, and a whole answer is never given.

const WAYS: [RegExp, string[]][] = [
  [/\b(what|how) about\b|\bshall we\b|\bwhy don[’']t we\b|\blet[’']s\b/i, ['That sounds good, but…', 'I’d rather…', 'Yes, let’s…']],
  [/\bwhy\b[^?]*\?/i, ['Because…', 'Well, I think…', 'There are two reasons…']],
  [/\bwhen\b[^?]*\?|\bwhat time\b/i, ['Maybe on…', 'The best time is…', 'I’m free…']],
  [/\bwhere\b[^?]*\?/i, ['Maybe near…', 'How about the…', 'I’d like to go to…']],
  [/\bwho\b[^?]*\?/i, ['It’s my…', 'I think it’s…', 'I’m not sure, but…']],
  [/\bwould you (like|rather|prefer|want)( to\b)[^?]*\?|\bdo you want to\b/i, ['I’d like to…', 'Maybe we could…', 'I’d rather…']],
  [/\bwould you like\b|\bwhat[’']?s? (can i|would you)|\bcan i (get|help)\b/i, ['I’d like…', 'Could I have…', 'I’m looking for…']],
  [/(^|[.,!?]\s+)(so |and |but |well,? |oh,? )?(do|does|did|are|is|was|were|have|has|can|could|will|would|should)\b[^.?]*\?/i, ['Yes, because…', 'No, but…', 'It depends…']],
  [/\?/, ['I think…', 'Well, for me…', 'I’m not sure, but…']],
];
export function starters(lastSaid: string): string[] {
  const end = lastSaid.match(/[^.!?…]+[.!?…]*\s*$/)?.[0] ?? lastSaid;
  const found = lastSaid.trim() ? WAYS.find(([r]) => r.test(end))?.[1] ?? ['Really? Why…', 'I see. And what about…', 'For me, it’s…'] : ['Hello! I’d like to…', 'Hi! How are you?', 'I think…'];
  return [...found.slice(0, 2), 'Sorry, can you say that again?'];
}
