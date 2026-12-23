import type { People } from './table';

// A class's learners for a mail merge. Only the names the organisation's rules let teachers show are offered, and
// never an email address: the address a learner signs in with is made up, and one they linked is theirs.
type NameChoice = 'first' | 'initial' | 'full' | 'nick';
export function classPeople(c: { name: string; level?: string; nicknames?: Record<string, string> }, learners: { id: string; displayName: string }[], allowed: NameChoice[], teacher: string): People {
  const can = (...k: NameChoice[]) => k.some((x) => allowed.includes(x));
  const nick = can('nick') && (!can('first', 'initial', 'full') || Object.values(c.nicknames ?? {}).some((n) => n?.trim()));
  const rows = [...learners].sort((a, b) => a.displayName.localeCompare(b.displayName)).map((l) => {
    const parts = l.displayName.trim().split(/\s+/), first = parts[0] ?? '';
    return {
      ...(can('first', 'initial', 'full') ? { 'First name': first } : {}),
      ...(can('full') ? { 'Full name': l.displayName.trim() } : {}),
      ...(can('initial') ? { 'First name and initial': parts.length > 1 ? `${first} ${parts[parts.length - 1][0]}.` : first } : {}),
      ...(nick ? { Nickname: c.nicknames?.[l.id]?.trim() || first } : {}),
      Class: c.name,
      ...(c.level ? { Level: c.level } : {}),
      Teacher: teacher,
    } as Record<string, string>;
  });
  return { fields: rows.length ? Object.keys(rows[0]) : [], rows };
}
