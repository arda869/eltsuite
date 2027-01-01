// Who leads what is taught in a call, and where it is written down. No database here: the app (src/lib/callLesson.ts)
// and the service (call-lesson.js) read the same lines.
//
// The organiser is who rang, who started the group’s call, whose meeting it is, or who made the link. Everybody else
// takes part as a learner, unless the organiser makes them a teacher for that call.

export const CALL_MS = 8 * 3600e3; // the longest a call is taken to be on (src/lib/calls.ts)

/** Where a call’s lesson is kept. A class’s own room has none: its lessons are the class’s. */
export const callKey = ({ chatId, sessionId, code } = {}) => (chatId ? `chat-${chatId}` : sessionId ? `session-${sessionId}` : code ? `link-${code}` : '');

const teacherHere = (chat, key, now) => chat.roles?.[key] === 'teacher' && (chat.members ?? []).includes(key) && !(chat.cover?.[key] <= now);
/** A learner can ring, but can’t teach: then it is the teacher who made the chat, or the first teacher in it. */
export function chatOrganiser(chat, now = Date.now()) {
  const by = chat?.call?.by;
  if (!by) return '';
  if (teacherHere(chat, by, now)) return by;
  return teacherHere(chat, chat.createdBy, now) ? chat.createdBy : (chat.members ?? []).filter((key) => teacherHere(chat, key, now)).sort()[0] ?? '';
}
export const isOn = (at, ended, now = Date.now()) => typeof at === 'number' && !ended && now - at < CALL_MS;
