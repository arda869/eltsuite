// Who may draw on a drawing board in a task (`pen`): “teacher”, “all”, one learner's uid, or “locked”. Locking
// remembers who had the pen (“locked:all”), so unlocking gives it back, also after the page is opened again.
// database.rules.json lets nobody but the teacher draw with any of these.
export const penLocked = (pen: string) => pen === 'locked' || pen.startsWith('locked:');
export const lockedPen = (pen: string) => (penLocked(pen) ? pen : `locked:${pen}`);
/** Who has the pen after unlocking. A board of a group, a learner or a self-practice needs no pen: null. */
export const unlockedPen = (pen: string, free: boolean) => (free ? null : pen.startsWith('locked:') ? pen.slice(7) || 'teacher' : 'teacher');
