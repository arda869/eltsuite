import { Timestamp } from 'firebase-admin/firestore';

// Stop, pressed by the teacher whose job it is. The part being written at the provider can’t be called back,
// so its credit is used; nothing after it is started and nothing is kept. A page that simply closes or loses
// its connection never stops a job: the draft is still there when the teacher comes back.
export const stoppedFailure = { failureCode: 'stopped', error: 'You stopped this. Your lesson hasn’t changed.' };
export const wasStopped = record => record?.failureCode === 'stopped';
const validId = value => typeof value === 'string' && /^[\w-]{1,100}$/.test(value);
// Jobs that keep their record under a longer name than the page’s own request number.
const PREFIXES = ['', 'resource_', 'suite_repair_', 'resource_import_'];

export async function stopJob({ db, uid, requestId }) {
  if (!validId(requestId)) return { stopped: false };
  for (const prefix of PREFIXES) {
    const job = db.doc(`aiPrivate/${uid}/jobs/${prefix}${requestId}`);
    const stopped = await db.runTransaction(async tx => {
      const saved = await tx.get(job);
      if (!saved.exists) return null;
      if (saved.get('status') !== 'running') return false;
      tx.update(job, { status: 'failed', ...stoppedFailure, stoppedAt: Timestamp.now() });
      return true;
    });
    if (stopped !== null) return { stopped };
  }
  return { stopped: false };
}
