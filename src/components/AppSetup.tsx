import { useEffect, useState } from 'react';
import { useAuth } from '../lib/auth';
import { disablePush, enablePush, isStandalone, lastPushDiagnostic, pushErrorText, pushState, type PushState } from '../lib/push';
import { byTouch } from '../lib/touch';
import { Window } from './Window';

// "ELT Suite on this device": put it on the home screen like an app, and turn on notifications.

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let deferred: InstallEvent | null = null;
if (typeof window !== 'undefined')
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as InstallEvent;
  });

const ios = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

// Notifications on this device: how they are now, and the switch, here and in Settings.
export function usePush() {
  const { user, profile } = useAuth();
  const [st, setSt] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const look = () => pushState(user?.uid).then(setSt);
  useEffect(() => void look(), [user?.uid]); // eslint-disable-line react-hooks/exhaustive-deps
  const key = profile?.role === 'learner' ? profile.learnerId : user?.uid ?? '';
  const turnOn = async () => {
    if (!user) return;
    setBusy(true);
    setErr('');
    try {
      const ok = await enablePush(user.uid, key, profile?.role ?? 'teacher', profile?.role === 'learner' ? profile.classId ?? '' : '');
      if (!ok) setErr('Notifications are off. You can allow them in the settings for this site or app.');
    } catch (e) {
      setErr(pushErrorText(e));
    } finally {
      setBusy(false);
      setSt(await pushState(user?.uid));
    }
  };
  const turnOff = async () => {
    setBusy(true);
    setErr('');
    try { await disablePush(); }
    catch { setErr('We couldn’t turn off notifications. Check your connection and try again.'); }
    finally { setBusy(false); setSt(await pushState(user?.uid)); }
  };
  return { st, busy, err, turnOn, turnOff, look };
}

export function AppSetupDialog({ onClose }: { onClose: () => void }) {
  const { st, busy, err, turnOn, turnOff } = usePush();
  const [canInstall, setCanInstall] = useState(!!deferred);
  useEffect(() => {
    const on = () => setCanInstall(true);
    window.addEventListener('beforeinstallprompt', on);
    return () => window.removeEventListener('beforeinstallprompt', on);
  }, []);
  const diagnostic = lastPushDiagnostic();
  const installed = isStandalone();
  return (
    <Window title="ELT Suite on this device" size="sm" className="app-setup" onClose={onClose} actions={<button type="button" className="btn primary" onClick={onClose}>Done</button>}>
        <p className="ask-rest">Open ELT Suite from your home screen like an app, and get notifications for messages and announcements.</p>

        <div className="as-step">
          <span className={'as-n' + (installed ? ' done' : '')}>{installed ? '✓' : '1'}</span>
          <div>
            <b>Add it to your home screen</b>
            {installed ? (
              <span className="hint">Done. You opened ELT Suite from your home screen.</span>
            ) : ios() ? (
              <span className="hint">
                In Safari, tap <span className="as-key">Share</span>, then <span className="as-key">Add to Home Screen</span>. Then open ELT Suite from its new icon and come back here.
              </span>
            ) : canInstall ? (
              <button type="button" className="btn small-btn" onClick={() => deferred?.prompt().then(() => (deferred = null, setCanInstall(false)))}>
                Install ELT Suite
              </button>
            ) : (
              <span className="hint">In your browser’s menu, choose “Install app” or “Add to Home screen”.{byTouch() ? '' : ' On a computer this step is optional.'}</span>
            )}
          </div>
        </div>

        <div className="as-step">
          <span className={'as-n' + (st === 'on' ? ' done' : '')}>{st === 'on' ? '✓' : '2'}</span>
          <div>
            <b>Notifications</b>
            {st === null ? (
              <span className="hint">Checking…</span>
            ) : st === 'install-first' ? (
              <span className="hint">On an iPhone or iPad, add ELT Suite to your home screen first, then open it from there.</span>
            ) : st === 'unsupported' ? (
              <span className="hint">This browser can’t show notifications. On an iPhone or iPad, use iOS 16.4 or later and open the app from your home screen.</span>
            ) : st === 'not-ready' ? (
              <span className="hint">Notifications are being set up and will be ready soon.</span>
            ) : st === 'denied' ? (
              <span className="hint">Notifications are blocked for ELT Suite. Allow them in this device’s settings, then come back here.</span>
            ) : st === 'on' ? (
              <span className="as-row">
                <span className="hint">On for this device: messages and announcements.</span>
                <button type="button" className="btn link small" disabled={busy} onClick={() => void turnOff()}>
                  Turn off
                </button>
              </span>
            ) : (
              <button type="button" className="btn primary small-btn" disabled={busy} onClick={() => void turnOn()}>
                {busy ? 'One moment…' : st === 'repair' || st === 'unavailable' ? 'Repair notifications' : 'Turn on notifications'}
              </button>
            )}
            {st === 'repair' && <span className="hint">Notifications are allowed, but they aren’t working on this device.</span>}
            {st === 'unavailable' && <span className="hint">We couldn’t check notifications on this device. Check your connection, then try Repair notifications.</span>}
            {(st === 'repair' || st === 'unavailable') && <button type="button" className="btn link small" disabled={busy} onClick={() => void turnOff()}>Turn off</button>}
            {err && <span className="error" role="alert">{err}</span>}
            {diagnostic && diagnostic.step !== 'saved' && <span className="hint">Setup code: {diagnostic.step} · {diagnostic.code || 'unknown'}</span>}
          </div>
        </div>
    </Window>
  );
}
