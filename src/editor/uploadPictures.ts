import type { Editor, JSONContent } from '@tiptap/react';
import { closeHistory } from '@tiptap/pm/history';
import type { Transaction } from '@tiptap/pm/state';
import { insideCommunicativeActivity } from '../communicative/pictureContext';
import { auth } from '../lib/firebase';
import { addJobs, dropJob, jobOf, setJob } from '../lib/fileJobs';
import { imageToData } from '../lib/flash';
import { Stopped, uploadEach } from '../lib/uploadPlan';
import { leaveSelection } from './fromWords';
import { uploadActivityPicture, uploadPicture } from '../lib/uploadPicture';
import type { PicQuality } from '../lib/picturePrepare';

let last: Promise<unknown> = Promise.resolve();

/** Pictures from the teacher's computer, put in where the cursor is now (or at `at`) as each one arrives. The teacher
 *  goes on writing meanwhile: the panel at the bottom right (FileJobs) shows how each is doing, with Cancel and Try again. */
export function uploadPictures(editor: Editor, classId: string, files: File[], as: (src: string) => JSONContent, { quality, at: dropped }: { quality?: PicQuality; at?: number } = {}) {
  if (dropped === undefined) leaveSelection(editor, 'image');
  let at = dropped ?? editor.state.selection.to;
  // The place moves with what is written before it. A colleague's change replaces the page whole, so the place stays.
  const follow = ({ transaction: tr }: { transaction: Transaction }) => {
    if (!tr.docChanged) return;
    const to = tr.mapping.mapResult(at, 1);
    at = Math.min(to.deleted && tr.steps.length === 1 && tr.getMeta('y-sync$') ? at : to.pos, tr.doc.content.size);
  };
  editor.on('transaction', follow);
  const ofActivity = insideCommunicativeActivity(editor), uid = auth.currentUser?.uid;
  // In a class the picture is kept with the class. Elsewhere (a document, notes) it sits in the page itself; a copy goes into My Files.
  const save = async (f: File) => {
    if (classId) return ofActivity ? uploadActivityPicture(classId, f, quality) : uploadPicture(classId, f, quality);
    const src = await imageToData(f, 1100);
    if (uid) void uploadPicture('user:' + uid, f, quality).catch(() => {});
    return src;
  };
  const put = (src: string) => {
    const $at = editor.state.doc.resolve(at), pic = as(src), node = editor.schema.nodeFromJSON($at.parent.inlineContent ? pic : { type: 'paragraph', content: [pic] });
    editor.view.dispatch(closeHistory(editor.state.tr).insert(at, node));
  };
  const stop = (id: number) => () => setJob(id, { state: 'stopped', stop: undefined });
  const ids = addJobs(files.map((f) => ({ way: 'up' as const, name: f.name || 'Picture', state: 'waiting' as const })));
  let left = files.length;
  const one = async (f: File, id: number) => {
    if (jobOf(id)?.state === 'stopped') return void left--;
    setJob(id, { state: 'going', why: undefined, again: undefined, stop: stop(id) });
    const out = await uploadEach([f], async () => {
      const src = await save(f);
      if (jobOf(id)?.state === 'stopped') throw new Stopped();
      if (!editor.isDestroyed) put(src);
    });
    if (jobOf(id)?.state === 'stopped') return void left--;
    if (out.length) return setJob(id, { state: 'failed', stop: undefined, why: out[0].why.charAt(0).toUpperCase() + out[0].why.slice(1), again: () => { setJob(id, { state: 'waiting', why: undefined, again: undefined, stop: stop(id) }); inTurn(() => one(f, id)); } });
    left--;
    // In a message it is in the box already, and the notice would lie over Send.
    if (classId?.startsWith('chat:') && !editor.isDestroyed) dropJob(id);
    // Its task was closed before it arrived, so there was nowhere to put it.
    else setJob(id, editor.isDestroyed ? { state: 'failed', stop: undefined, why: 'You left before the picture arrived. It’s in My Files, so you can add it from there.' } : { state: 'done', part: 1, stop: undefined });
    if (!left) editor.off('transaction', follow);
  };
  const inTurn = (run: () => Promise<unknown>) => { last = last.then(run, run); };
  ids.forEach((id) => setJob(id, { stop: stop(id) }));
  files.forEach((f, i) => inTurn(() => one(f, ids[i])));
}
