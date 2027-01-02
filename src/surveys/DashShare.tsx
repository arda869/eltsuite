import './making.css';
import { useMemo, useState } from 'react';
import { roundName } from '../../functions/surveys/board.js';
import { surveyPolicy } from '../../functions/surveys/model.js';
import { AccessRow, AddPeople, GeneralAccess, ShareShell } from '../components/ShareShell';
import { PersonFace } from '../components/avatars';
import { NSelect } from '../components/Select';
import { useAppOn, useMyOrg } from '../lib/admin';
import { ask } from '../lib/ask';
import type { Person } from '../lib/chat';
import { useDirectory } from '../lib/directory';
import { placeCard, sendEach } from '../lib/sendMaterial';
import { dashboardLink, desk, whyNot, type SurveyState } from './store';

// Who sees a survey's dashboard, to read only: colleagues, or anyone with its link where the organisation allows it. What
// people wrote stays out until the maker shows it. Nobody sees who answered, or anything about fewer than five people.

const LOST = 'We couldn’t change that. Check your connection and try again.';
export function DashShare({ id, title, state, uid, onAsk, onClose }: { id: string; title: string; state: SurveyState | null; uid: string; /** To ask people to answer, not to show them the results. */ onAsk: () => void; onClose: () => void }) {
  const dir = useDirectory(), org = useMyOrg(), messages = useAppOn()('messages'), closed = !!org && surveyPolicy(org) !== 'anyone';
  const [picked, setPicked] = useState<string[]>([]), [note, setNote] = useState(''), [tell, setTell] = useState(true), [busy, setBusy] = useState(false), [said, setSaid] = useState(''), [wrong, setWrong] = useState('');
  const board = state?.board ?? { link: null, people: {}, words: false }, url = board.link ? dashboardLink(board.link.token) : '';
  const mates = useMemo(() => { const m = new Map<string, Person>(); for (const g of dir?.groups ?? []) for (const p of g.people) if (p.role === 'teacher' && p.key !== uid && (!closed || org?.teachers?.[p.key])) m.set(p.key, p); return [...m.values()]; }, [dir, uid, closed, org]);
  const options = mates.filter((p) => !board.people[p.key]).map((p) => ({ key: p.key, name: p.name, sub: 'Colleague', face: <PersonFace id={p.key} name={p.name} size={36} /> }));
  const run = async (work: () => Promise<unknown>) => { setBusy(true); setWrong(''); setSaid(''); try { await work(); return true; } catch (e) { setWrong(whyNot(e, LOST)); return false; } finally { setBusy(false); } };
  const share = async () => {
    const who = mates.filter((p) => picked.includes(p.key));
    if (!(await run(() => desk(id, 'board', { people: [...Object.keys(board.people), ...picked] })))) return;
    setPicked([]); setNote('');
    let missed = 0;
    if (tell && messages && dir) { setBusy(true); const t = await sendEach(dir.me, who, () => placeCard({ kind: 'survey', title, to: `/surveys/${id}/dashboard` }, dir.me, note.trim() || `The results of the survey: ${title}`, note)).catch(() => ({ sent: [], notAllowed: [], failed: who })); missed = t.failed.length + t.notAllowed.length; setBusy(false); }
    setSaid(`Shared with ${who.map((p) => p.name).join(', ')}.${missed ? ` ${missed === 1 ? 'One person hasn’t' : `${missed} people haven’t`} been told in Messages.` : ''}`);
  };
  const link = async (on: boolean) => {
    if (!on && !(await ask('Turn off this link? It stops working straight away. If you turn it on again, you’ll get a new link. You can’t undo this.', { ok: 'Turn off the link', danger: true }))) return;
    void run(() => desk(id, 'board', { link: on }));
  };
  const stop = async (k: string, name: string) => { if (await ask(`Stop sharing the dashboard with ${name}? They can’t open it any more.`, { ok: 'Stop sharing' })) void run(() => desk(id, 'board', { people: Object.keys(board.people).filter((x) => x !== k) })); };
  if (!state?.rounds.length) return <ShareShell name={`${title}, dashboard`} onClose={onClose} actions={<><button type="button" className="btn s2-cancel" onClick={onClose}>Cancel</button><button type="button" className="btn primary" onClick={() => { onClose(); onAsk(); }}>Send the survey</button></>}><p className="s2-msg">Nobody has been asked yet, so there is nothing to show. Send the survey first.</p></ShareShell>;
  // Nobody else is shown anything about fewer than five people, so it is said before they open an empty page.
  const seen = state.rounds.find((r) => r.n === board.round) ?? state.rounds.at(-1)!, few = state.anonymous ? seen.few ? 'Fewer than five people answered, so there are no results to show.' : seen.hidden ? 'The survey is anonymous. Others see the results when you close it, if five people or more have answered.' : '' : seen.count < 5 ? `${seen.count === 0 ? 'Nobody has' : seen.count === 1 ? 'Only one person has' : `Only ${seen.count} people have`} answered so far. Others see the results when five people or more have answered.` : '';
  return (
    <ShareShell name={`${title}, dashboard`} onClose={onClose} link={url || undefined} actions={picked.length ? <><button type="button" className="btn s2-cancel" disabled={busy} onClick={() => setPicked([])}>Cancel</button><button type="button" className="btn primary" disabled={busy} onClick={() => void share()}>{busy ? 'Sharing…' : 'Share the dashboard'}</button></> : undefined}>
      <AddPeople placeholder="Show it to colleagues" options={options} loading={!!dir?.loading} picked={picked.map((k) => options.find((o) => o.key === k)!).filter(Boolean)} onPick={(o) => { setPicked((l) => [...l, o.key]); setSaid(''); }} onUnpick={(k) => setPicked((l) => l.filter((x) => x !== k))} />
      {wrong && <p className="s2-msg err" role="alert">{wrong}</p>}
      <p className="s2-msg" role="status">{said}</p>
      {picked.length > 0 ? (
        <div className="s2-send"><p>They see the dashboard as you left it, and can’t change it.</p>{messages && <><label className="el-check"><input type="checkbox" checked={tell} onChange={(e) => setTell(e.target.checked)} /><span>Tell them in Messages</span></label>{tell && <textarea className="s2-note" rows={3} aria-label="Message" placeholder="Add a message, if you like" value={note} onChange={(e) => setNote(e.target.value)} />}</>}</div>
      ) : (
        <>
          {Object.keys(board.people).length > 0 && <section><h3 className="wn-label">Who can see it</h3>{Object.entries(board.people).map(([k, n]) => <AccessRow key={k} face={<PersonFace id={k} name={n} size={36} />} name={n} sub="Can view" right={<button type="button" className="btn small-btn" disabled={busy} onClick={() => void stop(k, n)}>Stop sharing</button>} />)}</section>}
          <GeneralAccess open={!!url} about={url ? 'Anyone with the link can see the dashboard, without an account.' : closed ? 'Your organisation doesn’t allow links for people outside it.' : 'Turn on a link to show it to anyone, without an account.'}>
            <NSelect className="s2-sel" aria-label="Who can open it with the link" value={url ? 'on' : 'off'} disabled={busy || (!url && closed)} onChange={(e) => void link(e.target.value === 'on')}><option value="off">{Object.keys(board.people).length ? 'Only the people above' : 'Nobody: the link is off'}</option><option value="on">Anyone with the link</option></NSelect>
          </GeneralAccess>
          <section className="svsh-when"><h3 className="wn-label">What they see</h3>
            {few && <p>{few}</p>}
            {state.rounds.length > 1 && !!board.round && <div className="svsh-row"><span>The round</span><NSelect aria-label="The round they see" value={String(board.round)} disabled={busy} onChange={(e) => { const round = Number(e.target.value); void run(() => desk(id, 'board', { round })); }}>{[...state.rounds].reverse().map((r) => <option key={r.n} value={String(r.n)}>{roundName(r)}</option>)}</NSelect></div>}
            <label className="el-check"><input type="checkbox" checked={board.words} disabled={busy} onChange={(e) => { const words = e.target.checked; void run(() => desk(id, 'board', { words })); }} /><span>Show what people wrote</span></label>
            <p className="hint">{state.rounds.length > 1 && board.round ? `They see round ${board.round}. If you ask again, choose the new round here. ` : ''}They see the charts on your dashboard, with the filters and comparison you chose. They never see who answered, or results for fewer than five people.</p></section>
        </>
      )}
    </ShareShell>
  );
}
