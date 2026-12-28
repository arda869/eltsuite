import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { UiIcon } from './UiIcon';
import type { ClassDoc } from '../lib/classes';
import { openCall, useOpenCall } from '../lib/calls';

// Where the class meets now: our own tool while a super admin has chosen it for this class, and its Daily room
// otherwise. The server sets it (functions/calls/classCall.js), so everyone is in the same one.
export const classRoomUrl = (c: Pick<ClassDoc, 'video'>) => c.video?.own || c.video?.url || '';

// The class's own video room (made by scripts/video.mjs). Teachers join as hosts: mute, remove,
// share the screen. It opens in the Rooms call window, beside the lesson or the whole screen.
export async function joinClassVideo(c: Pick<ClassDoc, 'id' | 'name' | 'video'>, teacher?: boolean, room?: { url: string; title: string; group?: string }, start: { micOff?: boolean; camOff?: boolean } = {}) {
  if (!room && !c.video?.url) return;
  const token = teacher && !room ? ((await getDoc(doc(db, 'classes', c.id, 'video', 'host')).catch(() => null))?.data()?.token as string | undefined) : undefined;
  openCall({ url: room?.url ?? classRoomUrl(c), title: room?.title ?? c.name, sub: room ? c.name : 'Class video room', kind: 'video', token, classId: c.id, ...(room?.group ? { group: room.group } : {}), ...start });
}

// The button that opens it: shown once the class has its room.
export function VideoButton({ c, teacher }: { c: ClassDoc; name?: string; teacher?: boolean }) {
  const open = useOpenCall();
  if (!c.video?.url) return teacher ? <button type="button" className="btn small-btn vc-join" aria-disabled="true" data-tip="We’re making this class’s video room. It takes a few minutes. You can start teaching without it."><UiIcon name="video" size={15} /> Start video</button> : null;
  // The organisation has used its call minutes for this month: the room opens again on the 1st.
  if (c.video?.paused)
    return (
      <span className="hint vc-soon" data-tip="Your organisation has used its call minutes for this month. The room opens again on the 1st, or when ELT Suite raises the limit.">
        Video paused until next month
      </span>
    );
  const here = open?.classId === c.id;
  return (
    <button type="button" className={'btn small-btn vc-join' + (here ? ' on' : '')} disabled={here} onClick={() => void joinClassVideo(c, teacher)}>
      <UiIcon name="video" size={15} /> {here ? 'In the video room' : teacher ? 'Start video' : 'Join video'}
    </button>
  );
}
