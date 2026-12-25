// Cards, a wheel or boxes played as a whole class have one shared pile (src/lib/picks.ts), kept beside the
// answers and not in them. A score counts the questions on the cards that pile has drawn, as the learner's
// screen does. The same rule as interactionOf in src/lib/interaction.ts: the task's Interaction, on the first
// task of a set of versions; an older pack said it itself (`play`).
const firstPick = node => node?.type === 'randomPick' ? node
  : (node?.content ?? []).reduce((found, child) => found ?? firstPick(child), undefined);
export const picksTogether = (task, content) =>
  (task?.interaction ?? (firstPick(content)?.attrs?.play === 'class' ? 'class' : 'own')) === 'class';

export async function readSharedPicks(root, taskRef, task, content) {
  const picks = [];
  const visit = node => {
    if (node?.type === 'randomPick' && node.attrs?.id) picks.push(String(node.attrs.id));
    node?.content?.forEach(visit);
  };
  visit(content);
  if (!picks.length) return {};
  // A version follows the first task of its set.
  const family = task.family && task.family !== taskRef.id ? await taskRef.parent.doc(String(task.family)).get() : null;
  const main = family?.exists ? family.data() : task;
  if (!picksTogether(main, main.content ?? content)) return {};
  return Object.fromEntries(await Promise.all(picks.map(async id => {
    const pick = await root.collection('picks').doc(`${taskRef.id}_${id}`).get();
    return [id, { h: pick.exists ? pick.get('h') ?? [] : [], b: pick.exists ? pick.get('b') ?? [] : [] }];
  })));
}
