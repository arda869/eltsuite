import { useEffect, useState } from 'react';
import { askClasses, askToolState, chooseClass, dataWarning, FREE_GB, saveCallTools, tryClassCalls, tryRelay, watchCallMonth, watchCallTools, type CallMonth, type CallTools as Tools, type ChosenClass, type ToolState } from '../../lib/callTools';
import { VIDEO_WEEK } from '../../lib/plans';
import { Setting, Switch } from './ui';

const SAID = {
  works: 'It works. Sound went through the relay and came back.',
  noKey: 'The keys aren’t in this release yet. Add them, then release again.',
  refused: 'Cloudflare refused the key. Check that the ID and the secret belong to the same key, save them again and release again.',
  down: 'We couldn’t reach the relay just now. Try again in a few minutes. Calls carry on with Daily.',
  blocked: 'The key works, but no sound came through on this network. Try again on another network.',
};

const CLASS_SAID = {
  works: 'It works. Sound went to Cloudflare as in a class call, and came back.',
  refused: 'Cloudflare refused the app. Check that its ID and its secret belong together, save them again and release again.',
  down: 'We couldn’t reach Cloudflare just now. Try again in a few minutes. Classes carry on with Daily.',
  blocked: 'The app works, but no sound came through on this network. Try again on another network.',
};
const missingText = (what: string, stays: string, names: string[]) => `${what} set up yet, so ${stays} Daily. Missing from the server’s secrets: ${names.join(' and ')}. Add ${names.length > 1 ? 'them' : 'it'}, then release again.`;

// Which tool each kind of call uses. Daily unless it is changed here; the server reads it as a call starts.
export function CallTools() {
  const [t, setT] = useState<Tools | null>(null), [month, setMonth] = useState<CallMonth>({}), [error, setError] = useState('');
  const [state, setState] = useState<ToolState | 'unknown' | null>(null), [trying, setTrying] = useState(false), [said, setSaid] = useState('');
  useEffect(() => watchCallTools(setT, () => setError('We couldn’t read this setting just now. Check your connection.')), []);
  useEffect(() => watchCallMonth(setMonth), []);
  useEffect(() => { let here = true; askToolState().then((s) => here && setState(s), () => here && setState('unknown')); return () => { here = false; }; }, []);
  const ready = state !== null && state !== 'unknown' && state.ready;
  const save = (patch: Tools) => (setError(''), void saveCallTools(patch).catch(() => setError('We couldn’t save that just now. Check your connection and try again.')));
  const row = (k: 'oneToOne' | 'together', title: string, about: string) => (
    <Setting title={title} about={about}>
      {/* Off can always be chosen; on only when the keys are there. */}
      <Switch on={t?.[k] === 'own'} disabled={!t || (!ready && t[k] !== 'own')} onChange={(v) => save({ [k]: v ? 'own' : 'daily' })} label={`${title}: use our own tool`} />
    </Setting>
  );
  const warn = dataWarning(month.bytes ?? 0);
  return (
    <>
      <p className="hint">Daily runs every call unless you turn on our own tool here. A call that’s already on keeps the tool it started with. Meetings, group chats and calls with a link stay on Daily.</p>
      {row('oneToOne', 'Calls between two people', 'Calls in a chat between two people. If a third person joins, the call moves to Daily by itself. With a learner in the call, neither person’s device sees the other’s internet address. There are no backgrounds yet.')}
      {row('together', 'Record together', 'Colleagues on a school network that blocks calls can hear each other too.')}
      <Setting title="Stop at the week’s video" about={`For teachers on Teacher with video. After ${VIDEO_WEEK} hours of group lessons in a week, their next group lesson runs without video until Monday. A lesson that’s on is never stopped, and one-to-one lessons always have video. Keep this off until the plan opens.`}>
        <Switch on={!!t?.weekLimit} disabled={!t} onChange={(v) => save({ weekLimit: v })} label="Stop at the week’s video" />
      </Setting>
      {state && !ready && (
        <span className="hint" role="status">
          {state === 'unknown' ? 'We couldn’t check our own tool just now. Every call uses Daily.' : missingText('Our own calls between two people aren’t', 'they use', state.missing)}
        </span>
      )}
      {ready && (
        <Setting title="Check the relay" about={`This month: ${month.calls ?? 0} calls, ${Math.round(month.minutes ?? 0).toLocaleString('en-GB')} minutes for everyone in them together, ${((month.bytes ?? 0) / 1e9).toFixed(1)} of ${FREE_GB.toLocaleString('en-GB')} free GB.`}>
          <button type="button" className="btn small-btn" disabled={trying} onClick={() => { setTrying(true); setSaid(''); void tryRelay().catch(() => 'down' as const).then((r) => (setSaid(SAID[r]), setTrying(false))); }}>{trying ? 'Checking…' : 'Check now'}</button>
        </Setting>
      )}
      {said && <span className="hint" role="status">{said}</span>}
      {state && state !== 'unknown' && (state.classTesting ? <Setting title="Small classes" about="Class calls on our own tool are still being tested, so every class uses Daily for now." /> : <SmallClasses state={state} />)}
      {warn && <span className="error" role="alert">{warn}</span>}
      {error && <span className="error" role="alert">{error}</span>}
    </>
  );
}

// The classes that use our own tool for their lessons, each chosen here. The rest stay on Daily.
function SmallClasses({ state }: { state: ToolState }) {
  const [list, setList] = useState<ChosenClass[] | null>(null), [code, setCode] = useState(''), [busy, setBusy] = useState(''), [said, setSaid] = useState(''), [error, setError] = useState('');
  useEffect(() => { let here = true; askClasses().then((x) => here && setList(x), () => here && setList([])); return () => { here = false; }; }, []);
  const ready = !!state.classReady;
  const change = async (which: { class: string } | { code: string }, on: boolean) => {
    setBusy('class'); setError(''); setSaid('');
    try {
      const r = await chooseClass(which, on);
      setList(r.classes);
      if (on) setCode('');
      setSaid(r.now === 'later' ? 'Saved. Someone is in this class’s video room now, so it changes after they leave.' : on ? 'Saved. This class’s next lesson starts on our own tool.' : 'Saved. This class is back on Daily.');
    } catch (e) { setError((e as Error).message && !/internal/i.test((e as Error).message) ? (e as Error).message : 'We couldn’t save that just now. Check your connection and try again.'); }
    setBusy('');
  };
  return (
    <>
      <Setting title="Small classes" about="Lessons of the classes you choose here run on our own tool, for up to 14 learners and a teacher. Each class’s Daily room stays ready: the teacher can move everyone there from the call’s More menu. Its groups use our own tool too. Recorded lessons use Daily. There are no backgrounds yet.">
        <form style={{ display: 'flex', gap: 8 }} onSubmit={(e) => { e.preventDefault(); if (code.trim()) void change({ code: code.trim() }, true); }}>
          <input className="input" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Class code" aria-label="Class code" disabled={!ready || !!busy} style={{ width: 128 }} />
          <button type="submit" className="btn" style={{ height: 36 }} disabled={!ready || !!busy || !code.trim()}>Add the class</button>
        </form>
      </Setting>
      {list?.map((c) => (
        <Setting key={c.id} title={c.name} about={`${c.teacher ? `${c.teacher} · ` : ''}${c.learners === 1 ? '1 learner' : `${c.learners} learners`} · ${c.own ? 'On our own tool' : 'On Daily until its room is empty'}`}>
          <button type="button" className="btn small-btn" disabled={!!busy} onClick={() => void change({ class: c.id }, false)} aria-label={`Move ${c.name} back to Daily`}>Back to Daily</button>
        </Setting>
      ))}
      {list && !list.length && ready && <span className="hint">No classes yet. Type a class’s code and it’ll appear here.</span>}
      {!ready && <span className="hint" role="status">{missingText('Our own class calls aren’t', 'every class uses', state.classMissing ?? [])}</span>}
      {ready && (
        <Setting title="Check class calls" about="Sends a sound to Cloudflare as a class call does, and back to you.">
          <button type="button" className="btn small-btn" disabled={!!busy} onClick={() => { setBusy('check'); setSaid(''); void tryClassCalls().then((r) => (setSaid(CLASS_SAID[r]), setBusy(''))); }}>{busy === 'check' ? 'Checking…' : 'Check class calls'}</button>
        </Setting>
      )}
      {said && <span className="hint" role="status">{said}</span>}
      {error && <span className="error" role="alert">{error}</span>}
    </>
  );
}
