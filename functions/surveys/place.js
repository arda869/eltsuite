// A survey that a class was asked through something in it: an item beside the lessons, or a task in a lesson. The class can
// answer while that place is open to its learners. Read by the server, which decides (core.js), and by the teacher's page,
// which only says what the server will do (src/surveys/usePlace.ts). Pure.

const LIVE = 3 * 60 * 60_000;
const shut = x => x.hidden === true || x.locked === true;
const holds = (n, survey) => !!n && ((n.type === 'askSurvey' && n.attrs?.survey === survey) || (n.content ?? []).some(c => holds(c, survey)));
const time = t => (typeof t === 'number' ? t : t?.toMillis?.() ?? 0);

/** 'open', or why not: 'gone' (it isn't there, or holds another survey), 'hidden', 'locked', 'topic', 'task' (its task is
 *  hidden or locked) or 'few'. The same as what learners can open (learnerMayOpenItem and topicLetsIn in firestore.rules): a
 *  topic that is hidden or locked closes what is in it, except the lesson being taught now. */
export function placeNow({ item, topic, tasks, live, survey, anonymous, fewest, now }) {
  if (!item) return 'gone';
  const beside = item.tool === 'survey' && item.survey?.survey === survey, held = beside ? [] : (tasks ?? []).filter(t => holds(t.content, survey));
  if (!beside && !held.length) return 'gone';
  if (item.hidden === true) return 'hidden';
  if (item.locked === true) return 'locked';
  if (topic && shut(topic) && !(live?.itemId === item.id && time(live.updatedAt) > now - LIVE)) return 'topic';
  if (beside) return 'open';
  const shown = held.filter(t => !shut(t));
  if (!shown.length) return 'task';
  // A task can be for chosen learners only. With an anonymous survey that would say whose the next answer is.
  if (anonymous && shown.every(t => t.restricted) && new Set(shown.flatMap(t => t.allowed ?? [])).size < fewest) return 'few';
  return 'open';
}
