// onSchedule, where a job that fails is kept with what else broke (keep.js), so somebody hears of it.
import { onSchedule as plain } from 'firebase-functions/v2/scheduler';
import { keepJobFault } from './keep.js';

export const watched = (name, run, keep = keepJobFault) => async (...a) => {
  try { return await run(...a); } catch (e) { await keep(name, e); throw e; }
};
/** name: what the job does, in our words: “Email: invitations”. */
export const onSchedule = (name, options, run) => plain(options, watched(name, run));
