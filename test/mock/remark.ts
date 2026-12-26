import { noteRemarked, remarkTask } from '../../functions/learning/remark.js';
import { adminDb } from './quiz-admin';

// The server's own marking again (functions/learning/remark.js), once a key has stayed the same for a while: a second
// and a half here in place of eight. `mock.noRemark` in localStorage turns it off.
const waiting = new Map<string, number>();
export function keyWritten(path: string) {
  const [, classId, , itemId, , taskId] = path.split('/');
  if (!path.startsWith('classes/') || localStorage.getItem('mock.noRemark')) return;
  window.clearTimeout(waiting.get(path));
  waiting.set(path, window.setTimeout(() => {
    waiting.delete(path);
    void (async () => { const at = { classId, itemId, taskId }; await noteRemarked(adminDb as never, at, await remarkTask(adminDb as never, at)); })().catch((e) => console.error(e));
  }, 1500));
}
