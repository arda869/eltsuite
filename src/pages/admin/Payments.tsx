import { useCallback, useEffect, useId, useState } from 'react';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app } from '../../lib/firebase';
import { ask } from '../../lib/ask';
import { money, onDay, type Every } from '../../lib/payments';
import { planOf, type Plan } from '../../lib/plans';
import { UiIcon } from '../../components/UiIcon';
import type { Teacher } from '../../lib/admin';
import { PageHead, Panel, Switch, useNote } from './ui';
import './payments.css';

// Super Admin → Payments: Paddle's keys and prices, a check that everything is ready, and the switch. Keys go to the
// adminPayments callable (functions/payments/admin.js), which never gives one back: only whether it is saved, its last
// four characters and when. The server keeps payments off while anything is missing, whatever this page says.
type Saved = { set: boolean; last4: string; at: number | null };
type Mode = 'sandbox' | 'live';
type State = {
  on: boolean; mode: Mode; sale: Plan[]; missing: string[]; link: string; store: 'ready' | 'unavailable' | 'unreachable';
  api: Saved; webhook: Saved & { provenAt: number | null }; token: string; prices: Partial<Record<Plan, Partial<Record<Every, string>>>>;
  plans: { plan: Plan; month: number; year: number }[];
  check: { at: number; ok: boolean; lines: { id: string; ok: boolean; words: string }[] } | null;
  look: { id: string; uid: string; what: string[] }[];
};
type Send = (data: Record<string, unknown>, done?: string) => Promise<string>;
const call = async (data: unknown) => (await httpsCallable<unknown, State>(getFunctions(app, 'us-central1'), 'adminPayments', { timeout: 70000 })(data)).data;
const wrong = (e: unknown) => {
  const x = e as { message?: string; details?: { reason?: string } } | null;
  return x?.details?.reason && x.message ? x.message : 'We couldn’t confirm that. Check your connection, then reload the page to see what was saved.';
};
const MISSING: Record<string, string> = {
  api: 'Add the API key.', webhook: 'Add the webhook’s secret key.', proof: 'Send a test message from Paddle, so we know the webhook works.', token: 'Add the client-side token.',
  sale: 'Choose at least one plan to sell.', prices: 'Add a monthly and a yearly price for each plan you sell.', check: 'Check the connection.',
};
const LOOK: Record<string, string> = {
  price: 'pays a price we don’t know. Add it to a plan, or change it in Paddle.',
  refunded: 'got their last payment back but still has a subscription. Cancel it in Paddle, or they’ll be charged again.',
  two: 'has two subscriptions. Cancel one in Paddle.',
  free: 'has a free month that couldn’t be added.',
};
const PERMISSIONS = 'Read: prices, notification settings, checkout settings. Write: customers, customer portal sessions, transactions, subscriptions.';

export function Payments({ teachers, go }: { teachers: Teacher[]; go: (p: { tab: string; t?: string }) => void }) {
  const [s, setS] = useState<State | null>(null), [failed, setFailed] = useState('');
  const [note, say] = useNote();
  const load = useCallback(async () => {
    setFailed(''); setS(null);
    try { setS(await call({ action: 'status' })); }
    catch (e) { setFailed((e as { code?: string } | null)?.code === 'functions/permission-denied' ? 'Only super admins can see payments. Sign in to your own account with a confirmed email address.' : 'We couldn’t load payments. Check your connection and try again.'); }
  }, []);
  useEffect(() => void load(), [load]);
  // '' when it worked, or what to tell the super admin.
  const send: Send = useCallback(async (data, done) => {
    try { setS(await call(data)); if (done) say(done); return ''; }
    catch (e) { void call({ action: 'status' }).then(setS, () => {}); return wrong(e); }
  }, [say]);
  return (
    <div className="hq-page hq-stock hq-pay">
      <PageHead title="Payments" lede="Teachers pay for a plan through Paddle. Paddle takes the payment, handles VAT and sends the receipt." />
      {failed ? <div className="hq-stock-failed" role="alert"><span>{failed}</span><button type="button" className="btn" onClick={() => void load()}>Try again</button></div>
        : !s ? <p className="hq-stock-wait" role="status">One moment…</p> : <>
          {s.store !== 'ready' && <p className="hq-stock-warn">{s.store === 'unavailable' ? 'Saving keys isn’t set up on the server yet. Run “Deploy to Firebase” on GitHub again to set it up. If it has just run, wait a few minutes, then reload this page.' : 'We couldn’t reach the server’s key store, so this page may be out of date. Reload it in a few minutes.'}</p>}
          <OnOff s={s} send={send} />
          <Panel title="Keys" className="hq-stock-panel hq-pay-keys">
            {s.on && <p className="hint">Turn payments off to change these. You can still change the API key.</p>}
            <KeyRow key={s.mode + 'api'} kind="api" name="API key" about="Lets our server ask Paddle for a payment page, or change a plan. Keep it secret." where={`Paddle, Developer tools, Authentication, API keys. ${PERMISSIONS}`} saved={s.api} send={send} fixed={false} noRemove={s.on} />
            <KeyRow key={s.mode + 'token'} kind="token" name="Client-side token" about="Opens Paddle’s payment window. It isn’t a secret." where="Paddle, Developer tools, Authentication, Client-side tokens." saved={{ set: !!s.token, last4: s.token.slice(-4), at: null }} send={send} fixed={s.on} />
            <WebhookLink link={s.link} />
            <KeyRow key={s.mode + 'webhook'} kind="webhook" name="Webhook’s secret key" about="Shows that a message really is from Paddle. Keep it secret." where="Paddle, Developer tools, Notifications. Edit the destination and copy its secret key." saved={s.webhook} send={send} fixed={s.on} after={s.webhook.set ? <Proof at={s.webhook.provenAt} again={() => void send({ action: 'status' })} /> : null} />
          </Panel>
          <Prices s={s} send={send} />
          <Check s={s} send={send} />
          {s.look.length > 0 && <Panel title="Worth a look">
            <ul className="hq-pay-look">{s.look.flatMap((x) => x.what.map((w) => (
              <li key={x.id + w}>
                <span><button type="button" className="btn link small" onClick={() => go({ tab: 'teachers', t: x.uid })}>{teachers.find((t) => t.uid === x.uid)?.name || 'A teacher'}</button> {LOOK[w]}</span>
                {w === 'free' && <Do label="Add the free month" run={() => send({ action: 'free', id: x.id }, 'The free month is added.')} />}
              </li>
            )))}</ul>
          </Panel>}
        </>}
      {note}
    </div>
  );
}

/** A button that says what went wrong under itself. */
function Do({ label, run, primary, busyLabel = 'One moment…' }: { label: string; run: () => Promise<string>; primary?: boolean; busyLabel?: string }) {
  const [busy, setBusy] = useState(false), [bad, setBad] = useState('');
  return <span className="hq-pay-do">
    <button type="button" className={'btn' + (primary ? ' primary' : '')} disabled={busy} onClick={() => { setBusy(true); setBad(''); void run().then((x) => { setBad(x); setBusy(false); }); }}>{busy ? busyLabel : label}</button>
    {bad && <span className="hq-stock-problem" role="alert">{bad}</span>}
  </span>;
}

function OnOff({ s, send }: { s: State; send: Send }) {
  const [busy, setBusy] = useState(false), [bad, setBad] = useState('');
  const run = async (data: Record<string, unknown>, done?: string) => { setBusy(true); setBad(''); setBad(await send(data, done)); setBusy(false); };
  const turn = async (on: boolean) => {
    if (on ? s.mode === 'live' && !(await ask('Turn payments on? Teachers can then choose a plan and pay for it with real money. Check that the Pricing and Trust pages are up to date first.', { ok: 'Turn payments on' }))
      : !(await ask('Turn payments off? Nobody can choose or change a plan until you turn payments on again. Teachers who already pay keep their plan, and Paddle goes on taking their payments.', { ok: 'Turn payments off' }))) return;
    await run({ action: 'on', on }, on ? 'Payments are on.' : 'Payments are off.');
  };
  return (
    <Panel>
      <div className="hq-set">
        <span className="hq-set-t"><b>Teachers can pay for a plan</b><span>{s.on ? (s.mode === 'live' ? 'Payments are on.' : 'The sandbox is on. Only super admins see it, in Settings, Plan and usage.') : s.missing.length ? 'Payments are off until everything below is ready.' : 'Payments are off. Everything is ready.'}</span></span>
        <span className="hq-set-c"><Switch on={s.on} disabled={busy || (!s.on && s.missing.length > 0)} onChange={(v) => void turn(v)} label="Teachers can pay for a plan" /></span>
      </div>
      <div className="hq-set hq-pay-mode">
        <span className="hq-set-t"><b>Paddle account</b><span>{s.mode === 'sandbox' ? 'Sandbox is for trying payments with test cards. No money moves.' : 'Live takes real payments.'} Each has its own keys and prices.</span></span>
        <span className="hq-set-c"><span className="seg" role="radiogroup" aria-label="Paddle account">
          {(['sandbox', 'live'] as const).map((m) => <button key={m} type="button" role="radio" aria-checked={s.mode === m} className={s.mode === m ? 'on' : ''} disabled={busy || s.on} onClick={() => s.mode !== m && void run({ action: 'mode', mode: m })}>{m === 'live' ? 'Live' : 'Sandbox'}</button>)}
        </span></span>
      </div>
      {!s.on && s.missing.length > 0 && <div className="hq-pay-missing"><b>What’s missing</b><ul>{s.missing.map((m) => <li key={m}>{MISSING[m]}</li>)}</ul></div>}
      {bad && <p className="hq-stock-problem" role="alert">{bad}</p>}
    </Panel>
  );
}

function KeyRow({ kind, name, about, where, saved, send, fixed, noRemove, after }: { kind: 'api' | 'webhook' | 'token'; name: string; about: string; where: string; saved: Saved; send: Send; fixed: boolean; noRemove?: boolean; after?: React.ReactNode }) {
  const [editing, setEditing] = useState(false), [value, setValue] = useState(''), [busy, setBusy] = useState(''), [bad, setBad] = useState('');
  const id = useId(), low = name[0] === 'A' ? name : name[0].toLowerCase() + name.slice(1);
  const close = () => { setEditing(false); setValue(''); setBad(''); };
  const save = async () => {
    if (busy) return;
    if (!value.trim()) return setBad(`Paste the ${low} first.`);
    setBusy('save'); setBad('');
    const problem = await send({ action: 'key', kind, key: value }, `The ${low} is saved.`);
    setBusy('');
    if (problem) setBad(problem); else close();
  };
  const remove = async () => {
    if (busy || !(await ask(`Remove the ${low}? Payments can’t be turned on until you add another. You can’t undo this.`, { ok: 'Remove it', danger: true }))) return;
    setBusy('remove'); setBad(await send({ action: 'remove', kind }, `The ${low} is removed.`)); setBusy('');
  };
  return (
    <section className="hq-stock-row" aria-labelledby={id + 'h'} data-key={kind}>
      <div className="hq-stock-about"><h3 id={id + 'h'}>{name}</h3><p>{about}</p></div>
      <div className="hq-stock-key">
        {saved.set && !editing ? <div className="hq-stock-line">
          <span className="hq-stock-dots"><span className="hq-sr">Saved, ending in </span><span aria-hidden="true">•••• ••••</span> <code>{saved.last4}</code></span>
          <button type="button" className="btn" disabled={fixed || !!busy} aria-label={`Change the ${low}`} onClick={() => setEditing(true)}>Change</button>
          <button type="button" className="btn" disabled={fixed || noRemove || !!busy} aria-label={`Remove the ${low}`} onClick={() => void remove()}>{busy === 'remove' ? 'Removing…' : 'Remove'}</button>
        </div> : <div className="hq-stock-line">
          <label className="hq-sr" htmlFor={id + 'k'}>{name}</label>
          <span className="hq-stock-field hq-pay-field"><input id={id + 'k'} className="hq-in" type={kind === 'token' ? 'text' : 'password'} value={value} placeholder={kind === 'token' ? 'Paste the token' : 'Paste the key'} autoFocus={editing} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} maxLength={2000} data-lpignore="true" data-1p-ignore="true" aria-invalid={bad ? true : undefined} aria-describedby={id + 'w'} readOnly={busy === 'save'} onChange={(e) => { setValue(e.target.value); setBad(''); }} onKeyDown={(e) => { if (e.key === 'Enter') void save(); if (e.key === 'Escape' && saved.set && !busy) { e.stopPropagation(); close(); } }} /></span>
          <button type="button" className="btn primary" disabled={!!busy} onClick={() => void save()}>{busy === 'save' ? 'Checking…' : kind === 'api' ? 'Check and save' : 'Save'}</button>
          {saved.set && <button type="button" className="btn" disabled={!!busy} onClick={close}>Cancel</button>}
        </div>}
        {(!saved.set || editing) && <p className="hq-stock-meta" id={id + 'w'}>{where}</p>}
        {!editing && after}
        {bad && <p className="hq-stock-problem" role="alert">{bad}</p>}
      </div>
    </section>
  );
}
const Proof = ({ at, again }: { at: number | null; again: () => void }) => (at
  ? <p className="hq-stock-meta"><UiIcon name="check" size={14} />Paddle’s first message arrived on {onDay(at)}</p>
  : <div className="hq-stock-line"><p className="hq-stock-meta hq-pay-grow">Waiting for Paddle’s first message. Send one from Paddle, Developer tools, Simulations. Then look again.</p><button type="button" className="btn" onClick={again}>Look again</button></div>);

function WebhookLink({ link }: { link: string }) {
  const [copied, setCopied] = useState(false), id = useId();
  return (
    <section className="hq-stock-row" aria-labelledby={id}>
      <div className="hq-stock-about"><h3 id={id}>Webhook link</h3><p>Where Paddle tells us about payments. Teachers’ plans change only through this.</p></div>
      <div className="hq-stock-key">
        <div className="hq-stock-line">
          <span className="hq-stock-field hq-pay-field"><input className="hq-in" aria-label="Webhook link" readOnly value={link} onFocus={(e) => e.currentTarget.select()} /></span>
          <button type="button" className="btn" onClick={() => void navigator.clipboard?.writeText(link).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 2500); }, () => {})}>{copied ? 'Copied' : 'Copy the link'}</button>
        </div>
        <p className="hq-stock-meta">In Paddle, add a destination in Notifications with this link. Choose every subscription event, transaction.completed, adjustment.created and adjustment.updated, for both real events and simulations.</p>
      </div>
    </section>
  );
}

function Prices({ s, send }: { s: State; send: Send }) {
  return (
    <Panel title="Prices">
      <p className="hint">Make these prices in Paddle, in pounds, with tax included. Then paste each price’s ID here. Teachers see the amounts on our Pricing page.</p>
      {s.plans.map((p) => {
        const on = s.sale.includes(p.plan), name = planOf(p.plan).label;
        return (
          <section key={s.mode + p.plan} className="hq-pay-plan" aria-label={name}>
            <div className="hq-set"><span className="hq-set-t"><b>{name}</b><span>{on ? 'Teachers can choose this plan when payments are on.' : 'Not for sale.'}</span></span><span className="hq-set-c"><Switch on={on} disabled={s.on} label={`Sell ${name}`} onChange={(v) => void send({ action: 'sale', plan: p.plan, on: v })} /></span></div>
            {on && <div className="hq-pay-two">{(['month', 'year'] as const).map((e) => <PriceId key={e} name={name} label={`${money(p[e])} every ${e}`} value={s.prices[p.plan]?.[e] ?? ''} fixed={s.on} save={(price) => send({ action: 'price', plan: p.plan, every: e, price })} />)}</div>}
          </section>
        );
      })}
    </Panel>
  );
}
function PriceId({ name, label, value, fixed, save }: { name: string; label: string; value: string; fixed: boolean; save: (v: string) => Promise<string> }) {
  const [v, setV] = useState(value), [said, setSaid] = useState(''), [bad, setBad] = useState(''), id = useId();
  useEffect(() => setV(value), [value]);
  const keep = async () => {
    if (v.trim() === value) return;
    setBad(''); setSaid('Saving…');
    const problem = await save(v);
    setBad(problem); setSaid(problem ? '' : 'Saved');
  };
  return <div className="hq-pay-price">
    <label htmlFor={id}>{label}<span className="hq-sr">, {name}</span></label>
    <input id={id} className="hq-in" value={v} placeholder="pri_…" disabled={fixed} spellCheck={false} autoComplete="off" autoCapitalize="off" aria-invalid={bad ? true : undefined} aria-describedby={id + 's'} onChange={(e) => { setV(e.target.value); setSaid(''); setBad(''); }} onBlur={() => void keep()} onKeyDown={(e) => { if (e.key === 'Enter') void keep(); }} />
    <span id={id + 's'} className={bad ? 'hq-stock-problem' : 'hq-stock-meta'} role={bad ? 'alert' : 'status'}>{bad || said}</span>
  </div>;
}

function Check({ s, send }: { s: State; send: Send }) {
  const ready = !s.missing.some((m) => m !== 'check' && m !== 'proof');
  return (
    <Panel title="Check the connection" action={ready ? <Do label="Check now" busyLabel="Checking…" run={() => send({ action: 'check' })} /> : undefined}>
      {s.check ? <>
        <ul className="hq-pay-lines">{s.check.lines.map((l) => <li key={l.id} className={l.ok ? undefined : 'is-bad'}><UiIcon name={l.ok ? 'check' : 'flag'} size={16} /><span><span className="hq-sr">{l.ok ? 'Ready: ' : 'To put right: '}</span>{l.words}</span></li>)}</ul>
        <p className="hq-stock-meta">Checked on {onDay(s.check.at)}</p>
      </> : <p className="hint">{ready ? 'This asks Paddle about each price, the webhook and the payment link. It changes nothing and takes no money.' : 'Add the keys and prices first.'}</p>}
    </Panel>
  );
}
