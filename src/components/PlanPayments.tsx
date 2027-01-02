import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ask } from '../lib/ask';
import { useSuper, type Account } from '../lib/admin';
import { askPayments, loadPaddle, money, onDay, usePaid, usePaySettings, type Every, type Paid, type PaySettings } from '../lib/payments';
import { planOf, spaceAfter, spaceOf, TEACHER_PLANS, type Plan } from '../lib/plans';
import { Window } from './Window';
import './plan-payments.css';

// Settings → Plan and usage: choose a plan, change it, cancel it, and open Paddle's page for invoices and cards.
// MyPlan never shows this in the iPhone app.
type On = Extract<PaySettings, { on: true }>;
const RANK = TEACHER_PLANS.map((p) => p.k), rank = (k?: string | null) => (k === 'school' ? 9 : Math.max(0, RANK.indexOf(k as Plan)));
/** The plan they have without paying (functions/payments/plans.js). */
const without = (a: Account): Plan => (a.paidPlan && a.paidPlan.set === (a.plan ?? 'free') ? a.paidPlan.was : a.plan) ?? 'free';
const words = (e: unknown) => {
  const x = e as { message?: string; details?: { reason?: string } } | null;
  return x?.details?.reason && x.message ? x.message : 'We couldn’t do that just now. Check your connection and try again.';
};
const each = (e: Every | '') => (e === 'year' ? 'a year' : 'a month');

export default function PlanPayments({ uid, account, org }: { uid: string; account: Account; org: boolean }) {
  const pay = usePaySettings(), paid = usePaid(uid), isSuper = useSuper();
  const [win, setWin] = useState(false), [said, setSaid] = useState(''), [bad, setBad] = useState('');
  const [busy, setBusy] = useState(''), [waiting, setWaiting] = useState(false);
  // Asked for something: Paddle's answer comes to the server, and then here by itself.
  const heard = paid?.updatedAt ?? 0, before = useRef(0);
  useEffect(() => { if (waiting && heard !== before.current) { setWaiting(false); setBusy(''); setSaid(''); } }, [heard, waiting]);
  useEffect(() => {
    if (!waiting) return;
    const t = window.setTimeout(() => { setWaiting(false); setBusy(''); setSaid('This is taking longer than usual. Nothing is lost. Reload this page in a few minutes.'); }, 60000);
    return () => window.clearTimeout(t);
  }, [waiting]);
  // Sandbox payments aren't real, so only a super admin sees them.
  const open = pay?.on && (pay.mode === 'live' || isSuper) ? pay : null;
  // A payment link in an email from Paddle comes here with its number, and Paddle's script opens it.
  const { search } = useLocation(), go = useNavigate(), link = /[?&]_ptxn=txn_/.test(search);
  useEffect(() => {
    if (!open || !link) return;
    void loadPaddle(open, (name) => { if (name === 'checkout.closed') go({ search: '', hash: 'set-group-plan' }, { replace: true }); }).catch(() => setBad('We couldn’t open the payment page. Check your connection and reload.'));
  }, [open?.token, link]); // eslint-disable-line react-hooks/exhaustive-deps
  if (pay === undefined || paid === undefined) return null;
  const running = !!paid?.running, had = !!paid && !running;
  const sale = open && !org ? TEACHER_PLANS.filter((p) => open.plans[p.k] && rank(p.k) > rank(without(account))) : [];
  if (!running && !had && !sale.length) return null;
  const wait = (text: string) => { setSaid(text); setWaiting(true); };
  const choose = () => { before.current = heard; setBad(''); setSaid(''); setWin(true); };
  // Our window closes first: it keeps the keyboard to itself, and Paddle's has to have it.
  const checkout = async (plan: Plan, every: Every) => {
    const paddle = await loadPaddle(open!, (event) => { if (event === 'checkout.completed') wait('Thank you. Paddle is confirming your payment, and your plan changes here in a moment.'); });
    const { transaction } = await askPayments<{ transaction: string }>({ action: 'checkout', plan, every });
    setWin(false);
    window.setTimeout(() => paddle.Checkout.open({ transactionId: transaction, settings: { displayMode: 'overlay', theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light', locale: 'en', allowLogout: false } }), 0);
  };
  const run = async (action: 'cancel' | 'keep' | 'portal') => {
    if (busy) return;
    const after = without(account), space = spaceOf({ plan: after, limitGb: spaceAfter(account, after) });
    if (action === 'cancel' && !(await ask(`Cancel your plan? ${paid?.until ? `You keep ${planOf(paid.plan).label} until ${onDay(paid.until)}. Then you’re` : 'You’ll be'} on the ${planOf(after).label} plan${space < spaceOf(account) ? `, with ${space} GB of space` : ''}. Your lessons and files all stay.${space < spaceOf(account) ? ` If they use more than ${space} GB, you can’t add new ones until you delete some.` : ''} We won’t take another payment.`, { ok: 'Cancel my plan', cancel: 'Go back', danger: true }))) return;
    before.current = heard; setBad(''); setBusy(action);
    // Opened now, by the click itself: a browser stops a page that opens later.
    const page = action === 'portal' ? window.open('', '_blank') : null;
    try {
      const { url } = await askPayments<{ url?: string }>({ action });
      if (action === 'portal') { if (page && url) { page.opener = null; page.location.href = url; } else if (url) window.location.assign(url); setBusy(''); }
      else wait('One moment…');
    } catch (e) { page?.close(); setBusy(''); setBad(words(e)); }
  };
  const price = paid && paid.plan && paid.every && paid.currency === 'GBP' ? open?.plans[paid.plan]?.[paid.every] : undefined;
  return (
    <div className="set-row payplan-row">
      <span className="set-row-t">
        <b>{running ? `You pay for ${planOf(paid.plan).label}` : 'Choose a plan'}</b>
        <span className="hint">{running ? line(paid, price) : sale.length ? `From ${money(Math.min(...sale.map((p) => open!.plans[p.k]!.month)))} a month, VAT included. You can cancel any time.` : 'You don’t pay for a plan now.'}</span>
        {running && org && <span className="hint">Your organisation gives you a plan now. You can cancel this one.</span>}
        {paid?.status === 'past_due' && <span className="payplan-warn" role="status">Your last payment didn’t go through. You keep your plan while Paddle tries again. To change your card, open Payments and invoices.</span>}
        {paid?.status === 'refunded' && <span className="payplan-warn" role="status">Your last payment was given back, so this plan has stopped. Cancel it if you don’t want to pay again.</span>}
        {said && <span className="hint" role="status">{said}</span>}
        {bad && <span className="error" role="alert">{bad}</span>}
      </span>
      <span className="set-row-c payplan-acts">
        {running && !paid.ending && paid.status === 'active' && sale.length > 0 && <button type="button" className="btn small-btn" disabled={!!busy || waiting} onClick={choose}>Change plan</button>}
        {!running && sale.length > 0 && <button type="button" className="btn small-btn primary" disabled={waiting} onClick={choose}>Choose a plan</button>}
        {(running || had) && <button type="button" className="btn small-btn" disabled={!!busy} onClick={() => void run('portal')}>{busy === 'portal' ? 'Opening…' : 'Payments and invoices'}</button>}
        {running && (paid.ending
          ? <button type="button" className="btn small-btn" disabled={!!busy} onClick={() => void run('keep')}>{busy === 'keep' ? 'One moment…' : 'Keep my plan'}</button>
          : <button type="button" className="btn small-btn" disabled={!!busy} onClick={() => void run('cancel')}>{busy === 'cancel' ? 'One moment…' : 'Cancel plan'}</button>)}
      </span>
      {win && open && <ChoosePlan pay={open} sale={sale.map((p) => p.k)} paid={running ? paid : null} onClose={() => setWin(false)} onPay={checkout} onAsked={() => { setWin(false); wait('Changing your plan…'); }} />}
    </div>
  );
}
function line(p: Paid, price?: number) {
  const cost = price ? `${money(price)} ${each(p.every)}. ` : '';
  if (p.ending) return `Your plan ends on ${onDay(p.ending)}. You keep everything in it until then, and we won’t take another payment.`;
  if (p.status !== 'active' || !p.next) return cost.trim();
  // The date has just been moved a month on, free of charge.
  return `${cost}Next payment on ${onDay(p.next)}.${p.free && Math.abs(p.free - p.next) < 864e5 ? ' That includes your free month.' : ''}`;
}

function ChoosePlan({ pay, sale, paid, onClose, onPay, onAsked }: { pay: On; sale: Plan[]; paid: Paid | null; onClose: () => void; onPay: (plan: Plan, every: Every) => Promise<void>; onAsked: () => void }) {
  const [every, setEvery] = useState<Every>((paid?.every as Every) || 'month');
  const [plan, setPlan] = useState<Plan>(paid?.plan && sale.includes(paid.plan) ? paid.plan : sale[0]);
  const [busy, setBusy] = useState(false), [bad, setBad] = useState('');
  const [due, setDue] = useState<{ action: 'charge' | 'credit'; amount: number; currency: string } | null | undefined>();
  const name = planOf(plan).label, cost = money(pay.plans[plan]![every]);
  const same = !!paid && paid.plan === plan && paid.every === every;
  const pick = (f: () => void) => { f(); setBad(''); setDue(undefined); };
  const next = async () => {
    if (busy || same) return;
    setBad(''); setBusy(true);
    try {
      if (paid && due === undefined) setDue((await askPayments<{ due: typeof due }>({ action: 'change', plan, every })).due ?? null);
      else if (paid) { await askPayments({ action: 'change', plan, every, confirm: true }); onAsked(); }
      else await onPay(plan, every);
    } catch (e) { setBad(e instanceof Error && e.message === 'Paddle did not load.' ? 'We couldn’t open the payment page. Check your connection and try again. Nothing has been charged.' : words(e)); }
    finally { setBusy(false); }
  };
  const main = due !== undefined ? `Change to ${name}` : paid ? 'Next' : 'Go to payment';
  return (
    <Window title={paid ? 'Change plan' : 'Choose a plan'} size="sm" className="payplan-win" onClose={onClose} actions={<>
      {due !== undefined ? <button type="button" className="btn" disabled={busy} onClick={() => setDue(undefined)}>Back</button> : <button type="button" className="btn" disabled={busy} onClick={onClose}>Close</button>}
      <button type="button" className="btn primary" disabled={busy || same} onClick={() => void next()}>{busy ? 'One moment…' : main}</button>
    </>}>
      {pay.mode === 'sandbox' && <p className="payplan-warn">This is Paddle’s sandbox. Use a test card. No money is taken.</p>}
      {due !== undefined ? (
        <div className="payplan-due" role="status">
          <p><b>{name}, {cost} {each(every)}</b></p>
          <p>{!due || !due.amount ? 'There’s nothing to pay today.' : due.action === 'charge' ? `You pay ${money(due.amount, due.currency)} today. We’ve taken off what’s left of your plan now.` : `You have ${money(due.amount, due.currency)} left from your plan now. It goes towards your next payments.`} Then it’s {cost} {each(every)}, VAT included.</p>
        </div>
      ) : <>
        <span className="seg payplan-seg" role="radiogroup" aria-label="How often you pay">
          {(['month', 'year'] as const).map((e) => <button key={e} type="button" role="radio" aria-checked={every === e} className={every === e ? 'on' : ''} onClick={() => pick(() => setEvery(e))}>{e === 'month' ? 'Pay monthly' : 'Pay yearly'}</button>)}
        </span>
        <div className="payplan-plans" role="radiogroup" aria-label="Plan">
          {sale.map((k) => (
            <label key={k} className={'payplan-plan' + (plan === k ? ' is-on' : '')}>
              <input type="radio" name="payplan-plan" checked={plan === k} onChange={() => pick(() => setPlan(k))} />
              <span className="payplan-plan-t"><b>{planOf(k).label}</b><span>{planOf(k).about}.</span>{paid?.plan === k && paid.every === every && <span>Your plan now</span>}</span>
              <span className="payplan-price"><b>{money(pay.plans[k]![every])}</b><span>{each(every)}</span></span>
            </label>
          ))}
        </div>
        <p className="hint">{every === 'year' ? 'You pay for 12 months at once, and your 13th month is free.' : 'After 12 paid months, your 13th month is free.'} Prices include VAT.</p>
        {!paid && <p className="hint">Paddle takes the payment and sends your receipt. We never see your card. Your plan carries on until you cancel it.</p>}
      </>}
      {bad && <p className="error" role="alert">{bad}</p>}
    </Window>
  );
}
