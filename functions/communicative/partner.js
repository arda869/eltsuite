// Whether the teacher who plays with a learner is still there: they say so with their presence in the learner's copy of the task
// (lib/copyStore.ts), which the database takes away when their page closes. The learner's copy is their group's, the class's or their own.
export const teacherInCopy = read => async ({ classId, taskId, teacher, learner }) => {
  const at = `copies/${classId}/${taskId}`, own = await read(`${at}/who/${learner}`);
  for (const copy of new Set([own || 'class', `l-${learner}`])) if (typeof await read(`${at}/c/${copy}/p/${teacher}/plays`) === 'number') return true;
  return false;
};
