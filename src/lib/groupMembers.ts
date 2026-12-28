// Who is in a group chat: what adding people or taking someone out writes. The rules let the teacher who
// started the group change this, and ask that names and roles hold exactly the people in it. Someone who
// leaves only takes themselves out of the list, so their old name and role are dropped here.
type Group = { members: string[]; names: Record<string, string>; roles: Record<string, 'teacher' | 'learner'> };
type Someone = { key: string; name: string; role: 'teacher' | 'learner' };

const withNames = (g: Group, members: string[], more: Someone[] = []): Group => {
  const names: Group['names'] = {}, roles: Group['roles'] = {};
  for (const k of members) {
    const p = more.find((x) => x.key === k);
    names[k] = p?.name ?? g.names[k] ?? '';
    roles[k] = p?.role ?? g.roles[k] ?? 'learner';
  }
  return { members, names, roles };
};

export const groupWith = (g: Group, people: Someone[]) => withNames(g, [...new Set([...g.members, ...people.map((p) => p.key)])], people);
export const groupWithout = (g: Group, key: string) => withNames(g, g.members.filter((k) => k !== key));
/** Only the teacher who started a group says who is in it. */
export const managesGroup = (g: { createdBy?: string; roles: Group['roles'] }, me: string) => g.createdBy === me && g.roles[me] === 'teacher';
/** What leaving means for getting back in, for the question that asks first. */
export function leavingMeans(g: Group & { createdBy?: string }, me: string): string {
  if (managesGroup(g, me)) return g.members.length > 1 ? 'If you leave, nobody can add you or anyone else, because only you can add people. You can’t undo this.' : 'You’re the last person in the group, so nobody can add you again. You can’t undo this.';
  const by = g.createdBy ?? '';
  return g.members.includes(by) && managesGroup(g, by) ? `Only ${g.names[by]?.split(' ')[0] || 'the teacher who started it'} can add you again.` : 'The teacher who started it has left, so nobody can add you again. You can’t undo this.';
}
/** Learners from one class only in a group, so their teachers can look after it. Teachers can always be added.
 *  classOf: the class a learner already in the group is in. A learner we can’t place counts as another class. */
export function mixesClasses(picked: { role: 'teacher' | 'learner'; classId?: string }[], group?: { members: string[]; roles: Group['roles']; classId?: string | null }, classOf: (key: string) => string | undefined = () => undefined) {
  const classes = new Set<string>(picked.filter((p) => p.role === 'learner').map((p) => p.classId ?? ''));
  if (!classes.size) return false;
  if (group?.classId) classes.add(group.classId);
  for (const k of group?.members ?? []) if (group!.roles[k] === 'learner') classes.add(classOf(k) ?? group!.classId ?? '');
  return classes.size > 1;
}
