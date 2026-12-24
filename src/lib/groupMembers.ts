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
