import { cleanGuide, cleanTaskGuide, readyGuide } from './guides.js';

/** The whole guide a task is marked with, notes and all, for the jobs that suggest marks. The task keeps only names, so
 *  the notes are read here, and only from a guide that is the class's teacher's own or their school's. Its criteria stay
 *  those of the task. */
export async function fullGuide(db, taskGuide, teacherIds) {
  const kept = cleanTaskGuide(taskGuide);
  if (!kept) return null;
  let notes = readyGuide(kept.id);
  if (!notes && /^[\w-]{1,100}$/.test(kept.id)) {
    const saved = await db.doc('guides/' + kept.id).get().catch(() => null), ids = teacherIds.filter(Boolean);
    if (saved?.exists) {
      const org = saved.get('org');
      const ours = ids.includes(saved.get('owner')) || (org && (await Promise.all(ids.map(id => db.doc('accounts/' + id).get()))).some(a => a.get('org') === org));
      if (ours) notes = saved.data();
    }
  }
  const full = notes ? cleanGuide(notes) : null;
  return { ...kept, criteria: kept.criteria.map(c => { const n = full?.criteria.find(x => x.name === c.name && x.max === c.max); return { ...c, looks: n?.looks ?? '', marks: n?.marks ?? [], ...(readyGuide(kept.id)?.criteria.find(x => x.name === c.name)?.task ? { task: true } : {}) }; }) };
}
