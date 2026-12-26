import { useEffect, useState } from 'react';
import { addDoc, collection, deleteDoc, deleteField, doc, onSnapshot, orderBy, query, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { ask, tell } from '../lib/ask';
import { tellClass, useClassPeople } from './named';
import { OnPage } from './OnPage';
import { CommentList } from './List';
import { Write } from './Talk';
import { keepUnsent, namedIn, paperOf, unsentIn, type Note, type Place } from './model';

// Teacher training: comments at moments in a lesson video. Pressing one goes to its moment and opens the conversation.
// An answer is kept as a comment at the same moment, with a `parent`.

type Moment = { id: string; t: number; text: string; by: string; name: string; at: number; edited?: number; parent?: string; re?: Record<string, string> };
const at = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function MomentNotes({ classId, noteKey, time, seek, teacher, itemId, taskId }: { classId: string; noteKey: string; time: number; seek: (t: number) => void; teacher?: boolean; itemId?: string; taskId?: string }) {
  const { user, profile } = useAuth(), [list, setList] = useState<Moment[]>([]), [open, setOpenNow] = useState<string | null>(null), [root, setRoot] = useState<HTMLDivElement | null>(null);
  const key = `moment:${classId}/${noteKey}`, [text, setNow] = useState(() => unsentIn({ key }, 'draft')), setText = (t: string) => { keepUnsent({ key }, 'draft', t); setNow(t); };
  const col = collection(db, 'classes', classId, 'ttnotes', noteKey, 'c');
  useEffect(() => {
    if (!classId || !noteKey) return;
    return onSnapshot(query(collection(db, 'classes', classId, 'ttnotes', noteKey, 'c'), orderBy('t')), (s) => setList(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Moment, 'id'>) }))), () => {});
  }, [classId, noteKey]);
  const mates = useClassPeople(classId, '', !!teacher, profile?.role === 'learner' ? profile.learnerId : undefined);
  if (!user) return null;
  const uid = user.uid, name = profile?.role === 'learner' ? profile.displayName : user.displayName || 'Trainer';
  const people = [...mates, ...list.filter((m) => !mates.some((x) => x.name === m.name)).map((m) => ({ id: m.by, name: m.name })), { id: uid, name }].filter((p, i, all) => all.findIndex((x) => x.id === p.id) === i);
  const notes = list.filter((m) => !m.parent).map((m): Note => ({
    id: m.id, colour: paperOf(m.by), where: `At ${at(m.t)}`,
    said: [m, ...list.filter((r) => r.parent === m.id).sort((a, b) => a.at - b.at)].map((s) => ({ key: s.id, id: s.by, name: s.name, text: s.text, at: s.at, edited: !!s.edited, mayEdit: s.by === uid, mayDelete: !!teacher || s.by === uid, re: s.re })),
  }));
  const ok = (job: Promise<unknown>) => job.then(() => true, () => { void tell('We couldn’t save that just now. Check your connection and try again. Your words are still here.'); return false; });
  const post = (t: string, more: { t: number; parent?: string }) => ok(addDoc(col, { text: t.slice(0, 1000), by: uid, name, at: Date.now(), ...more }).then(() => { const who = namedIn(t, people, uid); if (who.length && itemId && taskId) tellClass(classId, { uid, name }, who, { what: 'in a comment on a video', text: t, itemId, taskId }); }));
  const setOpen = (id: string | null) => { const m = list.find((x) => x.id === id); if (m) seek(m.t); setOpenNow(id); };
  const place: Place = {
    key, me: { id: uid, name }, people, notes, draft: null, text: '', setText: () => {}, send: () => {}, cancel: () => {}, chosen: null, begin: () => {}, open, setOpen, canReply: true,
    linesOf: () => [], ground: () => { const r = root!.getBoundingClientRect(); return { sheet: r, text: r, limit: document.documentElement.clientWidth }; }, typing: {}, setTyping: () => {}, back: () => {},
    reply: (id, t) => post(t, { t: list.find((m) => m.id === id)?.t ?? 0, parent: id }),
    react: (_, k, e) => void ok(updateDoc(doc(col, k), { [`re.${uid}`]: e ?? deleteField() })),
    edit: (_, k, t) => ok(updateDoc(doc(col, k), { text: t.slice(0, 1000), edited: Date.now() })),
    remove: async (id, k) => {
      const replies = k === id ? list.filter((m) => m.parent === id) : [], n = replies.length;
      if (k === id && !(await ask(`Delete this comment? ${n ? `Its ${n === 1 ? 'reply goes' : `${n} replies go`} too. ` : ''}You can’t undo this.`, { ok: 'Delete comment', danger: true }))) return;
      void ok(deleteDoc(doc(col, k)));
      replies.filter((r) => teacher || r.by === uid).forEach((r) => void deleteDoc(doc(col, r.id)).catch(() => {}));
    },
  };
  return (
    <div className="tn" ref={setRoot}>
      <div className="cx-list"><Write place={place} note="moment" value={text} onChange={setText} label={`Write a comment at ${at(time)}`} sendLabel="Send" onLeave={() => (document.activeElement as HTMLElement | null)?.blur()} onSend={(t) => { setText(''); void post(t, { t: Math.max(0, time) }).then((done) => { if (!done) setText(t); }); }} /></div>
      {notes.length > 0 && <CommentList notes={notes} open={open} onOpen={setOpen} placeKey={key} empty="" now={(id) => Math.abs(time - (list.find((m) => m.id === id)?.t ?? -9)) < 2} />}
      {root && <OnPage place={place} host={root} />}
    </div>
  );
}
