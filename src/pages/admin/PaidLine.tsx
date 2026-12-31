import { onDay, usePaid } from '../../lib/payments';
import { planOf } from '../../lib/plans';

/** In Super Admin's panel for one teacher: what they pay for. Nothing when they don't. */
export function PaidLine({ uid }: { uid: string }) {
  const p = usePaid(uid);
  if (!p?.running || !p.plan) return null;
  return <p className="hint">Pays for {planOf(p.plan).label} every {p.every}{p.env === 'sandbox' ? ', in the sandbox' : ''}. {p.status === 'past_due' ? 'The last payment didn’t go through.' : p.ending ? `Ends on ${onDay(p.ending)}.` : p.next ? `Next payment on ${onDay(p.next)}.` : ''} A plan you choose here is never lowered by a payment.</p>;
}
