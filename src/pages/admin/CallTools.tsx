import { useEffect, useState } from 'react';
import { askToolState, dataWarning, FREE_GB, saveCallTools, tryRelay, watchCallMonth, watchCallTools, type CallMonth, type CallTools as Tools, type ToolState } from '../../lib/callTools';
import { Setting, Switch } from './ui';

const SAID = {
  works: 'It works. Sound went through the relay and came back.',
  noKey: 'The keys aren’t in this release yet. Add them, then release again.',
  refused: 'Cloudflare refused the key. Check that the ID and the secret belong to the same key, save them again and release again.',
  down: 'We couldn’t reach the relay just now. Try again in a few minutes. Calls carry on with Daily.',
  blocked: 'The key works, but no sound came through on this network. Try again on another network.',
};

// Which tool each kind of call uses. Daily unless it is changed here; the server reads it as a call starts.
export function CallTools() {
  const [t, setT] = useState<Tools | null>(null), [month, setMonth] = useState<CallMonth>({}), [error, setError] = useState('');
  const [state, setState] = useState<ToolState | 'unknown' | null>(null), [trying, setTrying] = useState(false), [said, setSaid] = useState('');
  useEffect(() => watchCallTools(setT, () => setError('We couldn’t read this setting just now. Check your connection.')), []);
  useEffect(() => watchCallMonth(setMonth), []);
  useEffect(() => { let here = true; askToolState().then((s) => here && setState(s), () => here && setState('unknown')); return () => { here = false; }; }, []);
  const ready = state !== null && state !== 'unknown' && state.ready;
  const save = (patch: Tools) => (setError(''), void saveCallTools(patch).catch(() => setError('We couldn’t save that just now. Check your connection and try again.')));
  const row = (k: keyof Tools, title: string, about: string) => (
    <Setting title={title} about={about}>
      {/* Off can always be chosen; on only when the keys are there. */}
      <Switch on={t?.[k] === 'own'} disabled={!t || (!ready && t[k] !== 'own')} onChange={(v) => save({ [k]: v ? 'own' : 'daily' })} label={`${title}: use our own tool`} />
    </Setting>
  );
  const warn = dataWarning(month.bytes ?? 0);
  return (
    <>
      <p className="hint">Daily runs every call unless you turn on our own tool here. A call that’s already on keeps the tool it started with. Classes, groups, meetings and calls with a link stay on Daily.</p>
      {row('oneToOne', 'Calls between two people', 'Calls in a chat between two people. If a third person joins, the call moves to Daily by itself. With a learner in the call, neither person’s device sees the other’s internet address. There are no backgrounds yet.')}
      {row('together', 'Record together', 'Colleagues on a school network that blocks calls can hear each other too.')}
      {state && !ready && (
        <span className="hint" role="status">
          {state === 'unknown' ? 'We couldn’t check our own tool just now. Every call uses Daily.' : `Our own tool isn’t set up yet, so every call uses Daily. Missing from the server’s secrets: ${state.missing.join(' and ')}. Add ${state.missing.length > 1 ? 'them' : 'it'}, then release again.`}
        </span>
      )}
      {ready && (
        <Setting title="Check the relay" about={`This month: ${month.calls ?? 0} calls, ${Math.round(month.minutes ?? 0).toLocaleString('en-GB')} minutes for everyone in them together, ${((month.bytes ?? 0) / 1e9).toFixed(1)} of ${FREE_GB.toLocaleString('en-GB')} free GB.`}>
          <button type="button" className="btn small-btn" disabled={trying} onClick={() => { setTrying(true); setSaid(''); void tryRelay().catch(() => 'down' as const).then((r) => (setSaid(SAID[r]), setTrying(false))); }}>{trying ? 'Checking…' : 'Check now'}</button>
        </Setting>
      )}
      {said && <span className="hint" role="status">{said}</span>}
      {warn && <span className="error" role="alert">{warn}</span>}
      {error && <span className="error" role="alert">{error}</span>}
    </>
  );
}
