import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app } from '../../lib/firebase';
import { ask } from '../../lib/ask';
import { UiIcon } from '../../components/UiIcon';
import { PageHead, Panel, useNote } from './ui';

// Super Admin → Stock: a key for each stock service (functions/stock/services.js).
// Keys go to the adminStockKeys callable, which checks one with a small safe search and keeps it in
// the server's key store. This page never gets a key back: only whether one is set, its last four
// characters and when it was checked. Nothing here is kept in the browser.

// store: 'ready'; 'unreachable' (the key store didn't answer just now); 'unavailable' (set-up
// hasn't finished: functions/stock/keys.js, storeProblem).
type Service = { id: string; name: string; gives: string; keyUrl: string; set: boolean; last4: string; checkedAt: number | null; store: 'ready' | 'unavailable' | 'unreachable' };
type Status = { services: Service[]; safeSearch: boolean };
type CallError = { code?: string; message?: string; details?: { reason?: string } };

// Stock search for teachers comes with the rest of SOW-025. Take this line out then.
const NOT_FOR_TEACHERS_YET = 'Stock search isn’t switched on for teachers yet. Keys you save here will be ready when it is.';
const REMOVE_QUESTION = 'Remove this key? Teachers won’t find stock from this service until a key is added again. What they’ve already used stays. You can’t undo this.';

const call = async <T,>(data: unknown): Promise<T> =>
  (await httpsCallable<unknown, T>(getFunctions(app, 'us-central1'), 'adminStockKeys', { timeout: 70000 })(data)).data;

const checkedOn = (at: number) => {
  const date = new Date(at);
  return 'Checked on ' + date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(date.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) });
};

function saveProblem(error: unknown, service: Service) {
  const { message, details } = (error ?? {}) as CallError;
  if (details?.reason === 'refused') return 'This key couldn’t search the stock library. Check it and try again.';
  if (details?.reason === 'unreachable') return `We couldn’t reach ${service.name} to check this key, so nothing was saved. Try again in a few minutes.`;
  // The server's own words for a key store that isn't ready, a change already running, a key that
  // was cut short or a save it couldn't finish. Without them we can't tell whether the server
  // saved it, so never say it didn't.
  if (details?.reason && message) return message;
  return 'We couldn’t confirm the save. Check your connection, then reload the page to see whether the key is there.';
}
function removeProblem(error: unknown) {
  const { message, details } = (error ?? {}) as CallError;
  if (details?.reason && message) return message;
  return 'We couldn’t confirm the key was removed. Check your connection, then reload the page to see whether it’s still there.';
}
// After these the server may have changed the key after all, so the row asks it again.
const unsure = (error: unknown) => {
  const reason = (error as CallError | null)?.details?.reason;
  return !reason || reason === 'store-unreachable' || reason === 'unconfirmed' || reason === 'store';
};
const storeNote = (service: Service) =>
  service.store === 'unavailable'
    ? 'Saving keys isn’t set up on the server yet. Run “Deploy to Firebase” on GitHub again to set it up. If it has just run, wait a few minutes, then reload this page.'
    : service.store === 'unreachable'
      ? 'We couldn’t reach the server’s key store just now, so this row may be out of date. Reload the page in a few minutes.'
      : '';

export function StockKeys() {
  const [status, setStatus] = useState<Status | null>(null);
  const [failed, setFailed] = useState<'' | 'load' | 'denied'>('');
  const [note, say] = useNote();
  const load = useCallback(async () => {
    setFailed('');
    setStatus(null);
    try { setStatus(await call<Status>({ action: 'status' })); }
    catch (error) { setFailed((error as CallError | null)?.code === 'functions/permission-denied' ? 'denied' : 'load'); }
  }, []);
  // Ask again without the "One moment…" in between, so each row keeps what it is showing.
  const refresh = useCallback(async () => {
    try { setStatus(await call<Status>({ action: 'status' })); } catch { /* the row's own message stands */ }
  }, []);
  useEffect(() => void load(), [load]);
  const update = (next: Service) => setStatus((s) => s && { ...s, services: s.services.map((x) => (x.id === next.id ? { ...x, ...next } : x)) });
  return (
    <div className="hq-page hq-stock">
      <PageHead title="Stock pictures, videos, sounds and music" lede="Each service needs its own key. Teachers see stock only for the services with a key." />
      <p className="hq-stock-soon">
        <UiIcon name="info" size={16} />
        <span>{NOT_FOR_TEACHERS_YET}</span>
      </p>
      {failed === 'denied' ? (
        // The server lets in only a super admin signed in as themselves with a confirmed email.
        <div className="hq-stock-failed" role="alert">
          <span>Only super admins signed in to their own account, with a confirmed email address, can see the stock keys. Sign out, then sign in again as yourself.</span>
        </div>
      ) : failed ? (
        <div className="hq-stock-failed" role="alert">
          <span>We couldn’t load the stock keys just now. Check your connection and try again.</span>
          <button type="button" className="btn" onClick={() => void load()}>Try again</button>
        </div>
      ) : !status ? (
        <p className="hq-stock-wait" role="status">One moment…</p>
      ) : (
        <Panel className="hq-stock-panel">
          {status.services.map((service) => <ServiceRow key={service.id} service={service} onChange={update} onUnsure={refresh} say={say} />)}
          <section className="hq-stock-row" aria-labelledby="hq-stock-free">
            <div className="hq-stock-about">
              <h2 id="hq-stock-free">Sounds and music</h2>
              <p>Sound effects come from our own library and music from Make song. They need no key.</p>
            </div>
          </section>
          <p className="hq-stock-safe">
            <UiIcon name="lock" size={16} />
            <span>Safe search is on for every teacher.</span>
          </p>
        </Panel>
      )}
      {note}
    </div>
  );
}

function ServiceRow({ service, onChange, onUnsure, say }: { service: Service; onChange: (s: Service) => void; onUnsure: () => void; say: (s: string) => void }) {
  const [editing, setEditing] = useState(!service.set);
  const [value, setValue] = useState('');
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState<'' | 'save' | 'remove'>('');
  const [problem, setProblem] = useState('');
  const [focusNext, setFocusNext] = useState<'' | 'field' | 'change'>('');
  const field = useRef<HTMLInputElement>(null);
  const change = useRef<HTMLButtonElement>(null);
  const id = useId();
  // While a change runs the buttons stay focusable (aria-disabled, not disabled), so focus isn't lost.
  const held = busy ? true : undefined;
  const open = editing || !service.set;
  // A key that turns up when the page asks again (see onUnsure) shows as saved.
  const wasSet = useRef(service.set);
  useEffect(() => {
    if (service.set && !wasSet.current && !busy) { setEditing(false); setValue(''); setShown(false); }
    wasSet.current = service.set;
  }, [service.set, busy]);
  useEffect(() => {
    if (focusNext === 'field' && field.current) field.current.focus();
    else if (focusNext === 'change' && change.current) change.current.focus();
    else return;
    setFocusNext('');
  }, [focusNext, open]);
  const close = () => { setEditing(false); setValue(''); setShown(false); setProblem(''); setFocusNext('change'); };
  const save = async () => {
    if (busy) return;
    if (!value.trim()) { setProblem('Paste the key first.'); field.current?.focus(); return; }
    setBusy('save');
    setProblem('');
    try {
      const { service: next } = await call<{ service: Service }>({ action: 'save', service: service.id, key: value });
      setValue('');
      setShown(false);
      setEditing(false);
      onChange(next);
      setFocusNext('change');
      say(`The ${service.name} key works and is saved.`);
    } catch (error) {
      setProblem(saveProblem(error, service));
      // The field is back in use once busy clears, in the same render as this.
      setFocusNext('field');
      if (unsure(error)) onUnsure();
    } finally {
      setBusy('');
    }
  };
  const remove = async () => {
    if (busy || !(await ask(REMOVE_QUESTION, { ok: 'Remove key', danger: true }))) return;
    setBusy('remove');
    setProblem('');
    try {
      const { service: next } = await call<{ service: Service }>({ action: 'remove', service: service.id });
      onChange(next);
      setEditing(true);
      setFocusNext('field');
      say(`The ${service.name} key is removed.`);
    } catch (error) {
      setProblem(removeProblem(error));
      if (unsure(error)) onUnsure();
    } finally {
      setBusy('');
    }
  };
  return (
    <section className="hq-stock-row" aria-labelledby={id + 'h'} data-service={service.id}>
      <div className="hq-stock-about">
        <h2 id={id + 'h'}>{service.name}</h2>
        <p>{service.gives}</p>
        <a href={service.keyUrl} target="_blank" rel="noreferrer noopener">
          Get a key from {service.name}<span className="hq-sr"> (opens in a new tab)</span>
        </a>
      </div>
      <div className="hq-stock-key">
        {service.set && !editing ? (
          <>
            <div className="hq-stock-line">
              <span className="hq-stock-dots">
                {service.last4 ? (
                  <>
                    <span className="hq-sr">Saved key ending in </span>
                    <span aria-hidden="true">•••• ••••</span> <code>{service.last4}</code>
                  </>
                ) : (
                  'A key is saved'
                )}
              </span>
              <button ref={change} type="button" className="btn" aria-disabled={held} aria-label={`Change the ${service.name} key`} onClick={() => { if (busy) return; setEditing(true); setFocusNext('field'); }}>
                Change
              </button>
              <button type="button" className="btn" aria-disabled={held} aria-label={`Remove the ${service.name} key`} onClick={() => void remove()}>
                {busy === 'remove' ? 'Removing…' : 'Remove'}
              </button>
            </div>
            <p className="hq-stock-meta">
              {service.checkedAt ? <><UiIcon name="check" size={14} />{checkedOn(service.checkedAt)}</> : 'Not checked here yet. Choose Change and paste it again to check it.'}
            </p>
          </>
        ) : (
          <>
            <div className="hq-stock-line">
              <label className="hq-sr" htmlFor={id + 'k'}>{service.name} key</label>
              <span className="hq-stock-field">
                <input
                  ref={field}
                  id={id + 'k'}
                  className="hq-in"
                  type={shown ? 'text' : 'password'}
                  value={value}
                  placeholder="Paste the key"
                  autoComplete="off"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={2000}
                  data-lpignore="true"
                  data-1p-ignore="true"
                  aria-invalid={problem ? true : undefined}
                  aria-describedby={problem ? id + 'p' : undefined}
                  readOnly={busy === 'save'}
                  aria-busy={busy === 'save' || undefined}
                  onChange={(e) => { setValue(e.target.value); if (problem) setProblem(''); }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') { e.preventDefault(); void save(); }
                    if (e.key === 'Escape' && service.set && !busy) { e.preventDefault(); close(); }
                  }}
                />
                <button type="button" className="hq-stock-show" onClick={() => setShown((v) => !v)}>
                  {shown ? 'Hide' : 'Show'}<span className="hq-sr"> the {service.name} key</span>
                </button>
              </span>
              <button type="button" className="btn primary" aria-disabled={held} onClick={() => void save()}>
                {busy === 'save' ? 'Checking…' : 'Check and save'}
              </button>
              {service.set && (
                <button type="button" className="btn" aria-disabled={held} onClick={() => { if (!busy) close(); }}>Cancel</button>
              )}
            </div>
            {!service.set && !problem && <p className="hq-stock-meta">No key yet</p>}
          </>
        )}
        {problem && <p className="hq-stock-problem" id={id + 'p'} role="alert">{problem}</p>}
        {/* One message at a time: a problem from the last change says it all. */}
        {!problem && storeNote(service) && <p className="hq-stock-warn">{storeNote(service)}</p>}
      </div>
    </section>
  );
}
