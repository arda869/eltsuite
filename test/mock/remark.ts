import { anyWork, markAgain, markingStarts } from '../../functions/learning/remark.js';
import { adminDb } from './quiz-admin';

// The server's own marking again (functions/learning/remark.js), once a key has stayed the same for a while: a second
// and a half here in place of eight. `mock.noRemark` in localStorage turns it off, `mock.remarkMs` makes it another time.
const waiting = new Map<string, number>();
export function keyWritten(path: string) {
  const [, classId, , itemId, , taskId] = path.split('/');
  if (!path.startsWith('classes/') || localStorage.getItem('mock.noRemark')) return;
  const at = { classId, itemId, taskId };
  void (async () => { if (await anyWork(adminDb as never, at)) await markingStarts(adminDb as never, at, (await adminDb.doc(path).get()).data()); })().catch((e: unknown) => console.error(e));
  window.clearTimeout(waiting.get(path));
  waiting.set(path, window.setTimeout(() => {
    waiting.delete(path);
    void (async () => { if (await anyWork(adminDb as never, at)) await markAgain(adminDb as never, at); })().catch((e: unknown) => console.error(e));
  }, Number(localStorage.getItem('mock.remarkMs')) || 1500));
}
/** The server goes on when a page is left: a page that opens takes over what the last one had begun. */
export function goOn() {
  for (const [path, item] of Object.entries(JSON.parse(localStorage.getItem('mockfs') ?? '{}') as Record<string, { remarking?: Record<string, unknown> }>))
    if (/^classes\/[^/]+\/items\/[^/]+$/.test(path)) for (const taskId of Object.keys(item.remarking ?? {})) keyWritten(`${path}/tasks/${taskId}/private/key`);
}
