import { useEffect, useState } from 'react';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app } from '../../lib/firebase';
import { ownMicro, ownText, TeacherAiWeek, type TeacherWeek } from './AiWeek';
import './ai-usage.css';

// One teacher's week of AI in the super admin's panel, and an amount of their own. The same as in AI usage and access:
// what is chosen there for each feature goes back as it was.
type Got = { limits: Record<string, number | null>; testingAccess?: string[]; version: number; isAdmin: boolean; week?: TeacherWeek };
const call = async (data: Record<string, unknown>) => (await httpsCallable<Record<string, unknown>, Got>(getFunctions(app, 'us-central1'), 'adminAiUsage')(data)).data;

export function TeacherAiAmount({ uid }: { uid: string }) {
  const [got, setGot] = useState<Got | null>(null), [own, setOwn] = useState<string | null>(null), [busy, setBusy] = useState(false), [said, setSaid] = useState<{ m: string; bad?: boolean }>({ m: '' }), [again, setAgain] = useState(0);
  const take = (g: Got) => { setGot(g); setOwn(ownText(g.week)); };
  useEffect(() => {
    let here = true;
    setGot(null); setSaid({ m: '' });
    call({ action: 'get', uid }).then((g) => here && take(g), (e) => { console.error(e); if (here) setSaid({ m: 'We couldn’t load this teacher’s AI.', bad: true }); });
    return () => { here = false; };
  }, [uid, again]);
  const dirty = !!got && own !== ownText(got.week), micro = ownMicro(own);
  const save = async () => {
    if (!got || busy || micro === undefined) return;
    setBusy(true); setSaid({ m: '' });
    try { take(await call({ action: 'save', uid, limits: got.limits, testingAccess: got.testingAccess ?? [], version: got.version, weeklyMicroUsd: micro })); setSaid({ m: 'Saved. It applies from the next thing they make.' }); }
    catch (e) { console.error(e); setSaid({ m: e instanceof Error && / /.test(e.message) ? e.message : 'We couldn’t save that. Check your connection and try again.', bad: true }); }
    setBusy(false);
  };
  return (
    <>
      {!got && !said.m && <p className="hint" role="status">One moment…</p>}
      {got?.isAdmin && <p className="hint">Super admins have no limit on AI.</p>}
      {got?.week && !got.isAdmin && <TeacherAiWeek week={got.week} own={own} disabled={busy} onOwn={(v) => { setOwn(v); setSaid({ m: '' }); }} />}
      {dirty && (
        <div className="week-acts">
          <button type="button" className="btn primary small-btn" disabled={busy || micro === undefined} onClick={() => void save()}>{busy ? 'Saving…' : 'Save the amount'}</button>
          <button type="button" className="btn small-btn" disabled={busy} onClick={() => setOwn(ownText(got.week))}>Discard changes</button>
        </div>
      )}
      {said.m && <p className="hint" role={said.bad ? 'alert' : 'status'}>{said.m} {!got && <button type="button" className="btn link small" onClick={() => setAgain(again + 1)}>Try again</button>}</p>}
    </>
  );
}
