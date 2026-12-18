// Find a time together is scored from what the server recorded, not from what a learner's
// device sends: the agreed time is read from the learner's own view of the pair.
/** The trusted agreement for each Find a time together question, read from the learner's own view. */
export async function agreedPairResponses(root, taskId, uid, key) {
  const ids = Object.keys(key).filter(id => key[id]?.kind === 'calendar' && key[id].pair === true);
  const out = {};
  await Promise.all(ids.map(async id => {
    const view = await root.collection('activities').doc(`${taskId}_cal-${id}`).collection('views').doc(uid).get();
    const p = view.get('calendarPair');
    out[id] = { cal: { s: {}, e: [], ...(p?.done === true && typeof p.agreed === 'string' && p.agreed ? { a: p.agreed } : {}) } };
  }));
  return out;
}
