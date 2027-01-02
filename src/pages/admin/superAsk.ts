import { ask } from '../../lib/ask';

/** Before somebody is made a super admin, wherever it is done: who they are, and what they will be able to do. */
export const askMakeSuper = (t: { name?: string; email: string }, school = '') =>
  ask(`Make ${t.name || t.email} a super admin? ${t.name ? `Their email is ${t.email}${school ? `, and they teach at ${school}` : ''}. ` : ''}They’ll see and change everything in ELT Suite: every teacher, organisation and switch. They can also make other people super admins.`, { ok: 'Make them a super admin' });
