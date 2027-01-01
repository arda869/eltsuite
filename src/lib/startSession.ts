import { joinClassVideo } from '../components/VideoCall';
import { tell } from './ask';
import { callFailed } from './callFailed';
import { openCallNow, openCall, pointGuestLink, takeRoom } from './calls';
import type { ClassDoc, Item } from './classes';
import { canTeachLive, hasVideoRoom, modeOfItem } from './lessonMode';
import { external, joinUrl } from './meetings';
import { onPhone } from './useMedia';
import { noVideoUntil } from './videoStop';
import { isNow, setSessionLive, type Occurrence, type Session } from './sessions';

// A class session's lesson, taught live unless it is on paper (lib/lessonMode).
// The video opens only when the class is taught online: the session is online, and its lesson, if it
// has one, is an online lesson.
// A lesson asks about its own video as it starts (startTeaching in LessonEditor), unless this time has none here.
function classPlan(s: Session, item?: Item, noVideo?: boolean) {
  if (!item) return { to: `/class/${s.classId}`, video: s.online && !noVideo };
  const mode = modeOfItem(item);
  return { to: `/class/${s.classId}/lesson/${item.id}${canTeachLive(mode) ? `?teach=1${hasVideoRoom(mode) && (noVideo || !s.online) ? '&video=no' : ''}` : ''}`, video: false };
}

export const VIDEO_EARLY = 15; // minutes before an online class that its video is offered; learners can join from then too
export const ON_COMPUTER = 'To teach live, open the lesson on a computer.'; // on a phone, beside a lesson that is on
/** The way into an online class's video, from a little before it until it ends: the same as in the video rooms. None for a
 *  lesson in the classroom, a room that can't be opened now, or one they are in. A meeting has its own button. */
export function videoWay(o: Pick<Occurrence, 'start' | 'end'> & { s: Pick<Session, 'kind' | 'online' | 'video'> }, item: Item | undefined, c: ClassDoc | undefined): (() => void) | null {
  if (o.s.kind !== 'class' || !o.s.online || !c || (item && !hasVideoRoom(modeOfItem(item))) || !isNow(o as Occurrence, VIDEO_EARLY)) return null;
  const link = joinUrl(o.s);
  if (external(o.s)) return link ? () => void window.open(link, '_blank', 'noopener') : null;
  return c.video?.url && !c.video.paused && !noVideoUntil(c) && openCallNow()?.classId !== c.id ? () => void joinClassVideo(c, true) : null;
}

// Starting, or joining, a session. item: the lesson of this time (lessonOf in lib/sessions), if it has one.
export async function startSession(o: Occurrence, item: Item | undefined, c: ClassDoc | undefined, me: { uid: string; name: string }, go: (to: string) => void, inPerson = false) {
  const s = o.s;
  // A phone starts no lesson: it only opens it.
  if (onPhone() && s.kind === 'class' && item) return go(`/class/${s.classId}/lesson/${item.id}`);
  // In Google Meet, Teams, Zoom or another tool: that opens in its own tab (the lesson here).
  const link = joinUrl(s);
  // Already known to be face-to-face (the timetable has the lesson): no call opens.
  if (link && !inPerson) {
    window.open(link, '_blank', 'noopener');
    if (s.kind === 'class' && s.classId) go(classPlan(s, item, true).to);
    return;
  }
  if (external(s) && !inPerson) return void tell('The link for this session isn’t ready yet. Save the session first. For Google Meet, connect Google Calendar too.');
  if (s.kind === 'class' && s.classId) {
    const plan = classPlan(s, item, inPerson);
    if (plan.video && c) await joinClassVideo(c, true);
    go(plan.to);
    return;
  }
  if (s.live && Date.now() - s.live.at < 8 * 3600e3) return openCall({ url: s.live.url, title: s.title, kind: 'video', sessionId: s.id, sub: 'Meeting' });
  try {
    const r = await takeRoom('session:' + s.id);
    await setSessionLive(s, { url: r.url, room: r.name, at: Date.now(), by: me.uid, byName: me.name });
    if (s.guest) void pointGuestLink(s.guest, r.url);
    openCall({ url: r.url, title: s.title, kind: 'video', sessionId: s.id, sub: 'Meeting' });
  } catch (e) {
    void callFailed(e, () => startSession(o, item, c, me, go, inPerson), 'meeting');
  }
}
