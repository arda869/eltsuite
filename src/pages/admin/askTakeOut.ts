import { ask } from '../../lib/ask';
import { PLANS, libName, type Account, type Org, type OrgClass } from '../../lib/admin';
import { teachesIn } from './attention';
import { GB, fmtBytes, plural } from './ui';

const FREE_GB = PLANS.find((p) => p.k === 'free')?.gb ?? 1;
type Leaver = { uid: string; name: string; email?: string };

/** What taking these teachers out of an organisation means for them, their classes and their space. */
export function takeOutFacts(org: Org | null, who: Leaver[], classes: OrgClass[], accounts: Record<string, Account>): string {
  const one = who.length === 1;
  const own = classes.filter((c) => c.status !== 'deleted' && who.some((t) => teachesIn(c, t.uid)));
  const learners = own.reduce((n, c) => n + (c.learnerCount ?? 0), 0);
  const over = who.filter((t) => (accounts[t.uid]?.usedBytes ?? 0) >= FREE_GB * GB);
  const admins = org ? who.filter((t) => t.email && org.adminEmails.includes(t.email.toLowerCase())) : [];
  const keep = own.length ? `, their files and their ${plural(own.length, 'class', 'classes')} with ${plural(learners, 'learner')}` : ' and files';
  return [
    `They keep their ${one ? 'account' : 'accounts'}${keep}.`,
    `They go on the free plan, with ${FREE_GB} GB${one ? '' : ' each'}.`,
    over.length ? (one ? `They use ${fmtBytes(accounts[who[0].uid]?.usedBytes ?? 0)}, so they can’t add files until they make room.` : `${over.length} of them ${over.length === 1 ? 'uses' : 'use'} more than that, so they can’t add files until they make room.`) : '',
    admins.length ? (one ? 'They stop being an admin too.' : `${admins.length} of them ${admins.length === 1 ? 'stops being an admin' : 'stop being admins'} too.`) : '',
    org && own.length ? `${org.name}’s admins still see ${own.length === 1 ? 'that class' : 'those classes'}.` : '',
    org ? `They can’t open ${libName(org)} any more, and what they put in it stays.` : '',
  ].filter(Boolean).join(' ');
}

/** Before a teacher, or several, leave an organisation. */
export const askTakeOut = (org: Org, who: Leaver[], classes: OrgClass[], accounts: Record<string, Account>) =>
  ask(`Take ${who.length === 1 ? who[0].name : plural(who.length, 'teacher')} out of ${org.name}? ${takeOutFacts(org, who, classes, accounts)}`, { ok: 'Take out', danger: true });
