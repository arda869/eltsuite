import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { isProxyTab } from '../lib/proxy';
import { UiIcon } from '../components/UiIcon';
import { Chevron } from '../components/Chevron';
import { Switch } from '../pages/admin/ui';
import { ask } from '../lib/ask';
import { canDeliver, defaults, FEATURES, recommendations } from './catalog';
import { changeDiscovery, offerDiscovery, useDiscovery, useDiscoveryAccess } from './store';
import './discovery.css';

// Feature tips are a tab of Help: a plain list of what ELT Suite can do, each with its three steps. With
// tips on (one switch, in Settings), a dot on Help says when there is something you haven't tried.

const quietPlace = (path: string) => /^\/(call|studio|learn)(\/|$)/.test(path) || /^\/class\/[^/]+\/lesson\//.test(path);

/** Chooses a tip now and then, on any page but a lesson or a call. It shows nothing itself. */
export function FeatureDiscovery() {
  const { user, profile } = useAuth();
  if (!user || profile?.role !== 'teacher' || isProxyTab()) return null;
  return <Offers key={user.uid} uid={user.uid} goal={profile.teacherGoal ?? ''} />;
}
function Offers({ uid, goal }: { uid: string; goal: string }) {
  const { state } = useDiscovery(uid);
  const allowed = useDiscoveryAccess(uid), allowedKey = allowed.join(',');
  const { pathname } = useLocation();
  const [tick, setTick] = useState(0);
  useEffect(() => { const t = window.setInterval(() => setTick((n) => n + 1), 60_000); return () => clearInterval(t); }, []);
  useEffect(() => {
    if (!state || !canDeliver(state, Date.now(), new Date().getHours()) || quietPlace(pathname) || !allowed.length || document.visibilityState !== 'visible') return;
    // A transaction, so there is only one unread tip across tabs and devices.
    void offerDiscovery(uid, allowed, pathname, goal).catch(() => {});
  }, [uid, state, allowedKey, pathname, goal, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

/** The list, in the Help pane. */
export function FeatureTips({ onLeave }: { onLeave: () => void }) {
  const { user, profile } = useAuth();
  const uid = user?.uid ?? '';
  const { state, error } = useDiscovery(uid);
  const allowed = useDiscoveryAccess(uid);
  const { pathname } = useLocation();
  // The order stays while the list is open: the tip that was waiting, then what you haven't used, then the rest.
  const [order, setOrder] = useState<string[] | null>(null);
  useEffect(() => {
    if (order || !state || !allowed.length) return;
    const fresh = recommendations(state, allowed, pathname, profile?.teacherGoal ?? '').map((r) => r.feature.id as string);
    const tip = state.settings.tracking && state.delivery.feature && !state.delivery.read ? [state.delivery.feature as string] : [];
    setOrder([...new Set([...tip, ...fresh, ...allowed])]);
    if (!state.delivery.read) void changeDiscovery(uid, (s) => ({ ...s, delivery: { ...s.delivery, read: true } })).catch(() => {});
  }, [state, allowed, order, pathname, profile?.teacherGoal, uid]);
  if (error) return <p role="alert">{error}</p>;
  if (!state || !order) return <p role="status">One moment…</p>;
  const list = order.map((id) => FEATURES.find((f) => f.id === id)).filter((f): f is (typeof FEATURES)[number] => !!f && allowed.includes(f.id));
  return (
    <div className="tips" data-private>
      {list.map((f, i) => (
        <details key={f.id} name="tips" open={i === 0 || undefined}>
          <summary><span className="tips-i"><UiIcon name={f.icon} size={20} /></span><span className="tips-t"><b>{f.name}</b><small>{f.benefit}</small></span>{state.settings.tracking && !state.usage[f.id]?.count && <em>Not tried yet</em>}<Chevron /></summary>
          <ol>{f.steps.map((step) => <li key={step}>{step}</li>)}</ol>
          <Link className="help-feature" to={f.path} onClick={() => { if (state.settings.tracking) void changeDiscovery(uid, (s) => ({ ...s, feedback: { ...s.feedback, [f.id]: { ...s.feedback[f.id], openedAt: Date.now() } } })).catch(() => {}); onLeave(); }}>{OPEN[f.path] ?? 'Open it'}<UiIcon name="next" size={14} /></Link>
        </details>
      ))}
    </div>
  );
}
const OPEN: Record<string, string> = { '/classes': 'Open Classes', '/timetable': 'Open Calendar', '/collab': 'Open Collab', '/my-files': 'Open My Files' };

/** The one setting, in Settings: tips on or off. */
export function TipsSetting({ uid }: { uid: string }) {
  const { state } = useDiscovery(uid);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const on = !!(state?.settings.tracking && state.settings.enabled && state.settings.pausedUntil <= Date.now());
  async function save(fn: Parameters<typeof changeDiscovery>[1]) {
    setBusy(true); setError('');
    try { await changeDiscovery(uid, fn); } catch { setError('We couldn’t save that. Check your connection and try again.'); } finally { setBusy(false); }
  }
  return (
    <>
      <span className="tips-set">
        {state && Object.keys(state.usage).length > 0 && <button type="button" className="btn small-btn" disabled={busy} onClick={() => void ask('Delete what we’ve counted? Tips are turned off too. You can’t undo this.', { ok: 'Delete the counts' }).then((ok) => { if (ok) void save(() => defaults()); })}>Delete the counts</button>}
        <Switch on={on} disabled={busy || !state} onChange={(v) => void save((s) => ({ ...s, settings: { ...s.settings, tracking: v, enabled: v, pausedUntil: 0 } }))} label="Tips about features" />
      </span>
      {error && <p role="alert" className="hint">{error}</p>}
    </>
  );
}
