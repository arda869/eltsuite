import { onDevice } from '../devices/base/where';
import { useSyncExternalStore } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { UiIcon } from './UiIcon';
import type { ClassDoc } from '../lib/classes';
import { openCall, openCallNow, useOpenCall, wasInVideo, type OpenCall } from '../lib/calls';
import { tell } from '../lib/ask';
import { noVideoUntil, NO_VIDEO_LEARNER, startsAgain, videoUsedText } from '../lib/videoStop';
import { isLive, liveRef, micsStartOff, type LiveState } from '../lib/live';

// Where the class meets now: our own tool while a super admin has chosen it for this class, and its Daily room
// otherwise. The server sets it (functions/calls/classCall.js), so everyone is in the same one.
export const classRoomUrl = (c: Pick<ClassDoc, 'video'>) => c.video?.own || c.video?.url || '';

// The class's own video room (made by scripts/video.mjs). Teachers join as hosts: mute, remove,
// share the screen. It opens in the Rooms call window, beside the lesson or the whole screen.
export async function joinClassVideo(c: Pick<ClassDoc, 'id' | 'name' | 'video' | 'themeColor'>, teacher?: boolean, room?: { url: string; title: string; group?: string }, start: { micOff?: boolean; camOff?: boolean } = {}) {
  // The week's group video is used: the lesson opens without it. Someone already in the call can always move in it.
  const until = noVideoUntil(c);
  if (until && teacher && openCallNow()?.classId !== c.id) return void tell(videoUsedText(until));
  if (room || c.video?.url) openCall(await classCall(c, teacher, room, start));
}
async function classCall(c: Pick<ClassDoc, 'id' | 'name' | 'video' | 'themeColor'>, teacher?: boolean, room?: { url: string; title: string; group?: string }, start: { micOff?: boolean; camOff?: boolean } = {}): Promise<OpenCall> {
  const token = teacher && !room ? ((await getDoc(doc(db, 'classes', c.id, 'video', 'host')).catch(() => null))?.data()?.token as string | undefined) : undefined;
  return { url: room?.url ?? classRoomUrl(c), title: room?.title ?? c.name, sub: room ? c.name : 'Class video room', kind: 'video', token, classId: c.id, theme: c.themeColor, ...(room?.group ? { group: room.group } : {}), ...start };
}

// People see and set their camera and microphone first (JoinVideo, shown by CallHost over any page), and start
// with them. quiet: the class's microphones are off now, so theirs starts off. done: how they went in, with the
// call already open for 'video'; null when they closed the window.
export type JoinHow = 'video' | 'plain' | null;
export type JoinAsk = { call: OpenCall; quiet?: boolean; title?: string; go?: string; without?: string; done?: (how: JoinHow) => void };
let asking: JoinAsk | null = null;
const askSubs = new Set<() => void>();
export const askToJoin = (a: JoinAsk | null) => { asking = a; askSubs.forEach((f) => f()); };
export const useJoinAsk = () => useSyncExternalStore((f) => (askSubs.add(f), () => void askSubs.delete(f)), () => asking);
export async function previewClassVideo(c: Pick<ClassDoc, 'id' | 'name' | 'video' | 'themeColor' | 'learnerCount'>, room?: { url: string; title: string }, start?: { quiet: boolean }, more?: Pick<JoinAsk, 'title' | 'without' | 'done'>) {
  if (!room && !c.video?.url) return;
  const live = start ? null : ((await getDoc(liveRef(c.id)).catch(() => null))?.data() as LiveState | undefined);
  const quiet = start?.quiet ?? (isLive(live) && micsStartOff(live, c.learnerCount));
  askToJoin({ ...more, quiet, call: { url: room?.url ?? classRoomUrl(c), title: room?.title ?? c.name, sub: room ? c.name : 'Class video room', kind: 'video', classId: c.id, theme: c.themeColor, micOff: quiet } });
}

// Online, a lesson and its video start and end together (LessonEditor's startTeaching and toggleTeaching).
// The teacher: themselves first, then one press for both. The lesson itself is started by whoever asked.
export const previewTeaching = (c: Pick<ClassDoc, 'id' | 'name' | 'video' | 'themeColor'>) =>
  classCall(c, true).then((call) => new Promise<JoinHow>((done) => askToJoin({ call, title: 'Start teaching', go: 'Start teaching', without: 'Start without video', done })));
// A learner, from anywhere: the lesson, and its video with it while the teacher is in it. `online`: the lesson can have video.
export function joinLiveLesson(c: ClassDoc | null | undefined, live: LiveState, online: boolean, go: (to: string) => void) {
  const to = `/learn/${live.itemId}`;
  if (!c?.video?.url || c.video.paused || !online || !live.video || openCallNow()?.classId === c.id) return go(to);
  void previewClassVideo(c, undefined, { quiet: micsStartOff(live, c.learnerCount) }, { title: 'Join the lesson', without: 'Join without video', done: (how) => how && go(to) });
}

// The button that opens it: shown once the class has its room.
export function VideoButton({ c, teacher }: { c: ClassDoc; name?: string; teacher?: boolean }) {
  const open = useOpenCall();
  if (onDevice) return teacher ? <button type="button" className="btn small-btn vc-join" aria-disabled="true" data-tip="Calls don’t run in the preview."><UiIcon name="video" size={15} /> Start video</button> : null;
  if (!c.video?.url) return teacher ? <button type="button" className="btn small-btn vc-join" aria-disabled="true" data-tip="We’re making this class’s video room. It takes a few minutes. You can start teaching without it."><UiIcon name="video" size={15} /> Start video</button> : null;
  const until = noVideoUntil(c);
  if (until && open?.classId !== c.id)
    return teacher ? <button type="button" className="btn small-btn vc-join" onClick={() => void tell(videoUsedText(until))}><UiIcon name="video" size={15} /> Video {startsAgain(until).replace('S', 's')}</button> : <span className="hint vc-soon">{NO_VIDEO_LEARNER}</span>;
  // The organisation has used its call minutes for this month: the room opens again on the 1st.
  if (c.video?.paused)
    return (
      <span className="hint vc-soon" data-tip="Your organisation has used its call minutes for this month. The room opens again on the 1st, or when ELT Suite raises the limit.">
        Video paused until next month
      </span>
    );
  const here = open?.classId === c.id, back = wasInVideo(c.id); // the page was closed or loaded again while they were in it
  return (
    <button type="button" className={'btn small-btn vc-join' + (here ? ' on' : '')} disabled={here} onClick={() => void (teacher ? joinClassVideo(c, true) : previewClassVideo(c))}>
      <UiIcon name="video" size={15} /> {here ? 'In the video room' : teacher ? (back ? 'Go back to the video' : 'Start video') : 'Join video'}
    </button>
  );
}
