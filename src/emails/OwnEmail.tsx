import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { collection, doc, getDoc, limit, onSnapshot, query } from 'firebase/firestore';
import { BLANK, EVENT, EVENTS, MOST_A_DAY, MOST_STEPS, ownDef, ROUND_MINUTES, saysPlan, wordsKey, type OwnEmail, type Plan, type Step } from '../../functions/emails/own-def.js';
import { FIELDS, isGroup, type Group } from '../../functions/emails/filters.js';
import { cantPublish, type Run, type Template } from '../../functions/emails/render.js';
import { DateTimeField } from '../components/DateTimeField';
import { openMenuAt } from '../components/ContextMenu';
import { PhoneFoot, usePhone } from '../components/phone';
import { SaveState, type SaveStatus } from '../components/SaveState';
import { Select } from '../components/Select';
import { TopBar } from '../components/TopBar';
import { UiIcon } from '../components/UiIcon';
import { useSuper } from '../lib/admin';
import { ask, askText } from '../lib/ask';
import { app, db } from '../lib/firebase';
import { ago, dateStr, NotYours, Panel, plural, Sheet, Switch, useNote } from '../pages/admin/ui';
import { chipName } from './chipName';
import { own, saidBy, STATE } from './ownCalls';
import { Filters, Num, type Choices } from './Filters';
import '../pages/admin.css';
import '../pages/control.css';
import '../pages/admin-plain.css';
import './own-email.css';

// Super Admin → Emails → Your emails: one email, or a short series. Who gets it, when, and what went out. The words of each email
// are written in the email editor (EmailEditor.tsx). Everything is decided and sent by our server (functions/emails/own.js, round.js).

type Count = { teachers: number; match: number; get: number; why: Record<string, number>; some: { uid: string; name: string; facts: Record<string, unknown> }[] };
type Words = { published?: Template | null; draft?: Template | null };
const subjectOf = (t: Template | null | undefined, key: string) => (t?.subject ?? []).map((r: Run) => r.s ?? `[${chipName(ownDef(key), { c: r.c ?? '' })}]`).join('').trim();

export default function OwnEmailPage() {
  const { id = '' } = useParams(), isSuper = useSuper(), [saved, setSaved] = useState<OwnEmail | null | undefined>(undefined), [failed, setFailed] = useState(false);
  useEffect(() => (isSuper ? onSnapshot(doc(db, 'ownEmails', id), (s) => setSaved((s.data() as OwnEmail) ?? null), () => setFailed(true)) : undefined), [id, isSuper]);
  const bar = (words: string) => <div className="shell"><TopBar title="Email" path={[{ label: 'Super Admin', to: '/admin' }, { label: 'Emails', to: '/admin?tab=emails' }]} /><p className="placeholder" role="status">{words}</p></div>;
  if (isSuper === false) return <div className="shell"><TopBar /><NotYours title="Super Admin is only for the super admins of ELT Suite" text="You can run your own organisation from Organisation admin, if you’re one of its admins." /></div>;
  if (failed) return bar('We couldn’t open this email. Check your connection and open the page again.');
  if (saved === null) return bar('This email has been deleted. Open Emails in Super Admin to see the others.');
  if (!saved || !isSuper) return bar('One moment…');
  return <Page key={id} id={id} saved={saved} />;
}

function Page({ id, saved }: { id: string; saved: OwnEmail }) {
  const [plan, setPlan] = useState<Plan>(saved.plan), [name, setName] = useState(saved.name), [status, setStatus] = useState<SaveStatus>('saved'), [trouble, setTrouble] = useState(''), [stale, setStale] = useState(false);
  const [choices, setChoices] = useState<Choices | null>(null), [words, setWords] = useState<Record<string, Words>>({}), [count, setCount] = useState<Count | null>(null), [busy, setBusy] = useState(''), [starting, setStarting] = useState(false), [waits, setWaits] = useState<Record<string, boolean>>({});
  const [toast, tell] = useNote(), phone = usePhone(), navigate = useNavigate();
  const names = Object.fromEntries((choices?.orgs ?? []).map((o) => [o.id, o.name])), closed = saved.state === 'on' || saved.state === 'paused';
  useEffect(() => { void own<Choices>({ do: 'choices' }).then(setChoices, () => {}); }, []);
  const ids = plan.steps.map((s) => s.id).join();
  useEffect(() => { const offs = ids.split(',').map((s) => onSnapshot(doc(db, 'emailTemplates', wordsKey(id, s)), (d) => setWords((w) => ({ ...w, [s]: (d.data() as Words) ?? {} })), () => {})); return () => offs.forEach((f) => f()); }, [id, ids]);

  // ---- saving, one write at a time, as in the email editor
  const latest = useRef({ name, plan }), kept = useRef(JSON.stringify({ name: saved.name, plan: saved.plan })), rev = useRef(saved.rev), line = useRef<Promise<unknown>>(Promise.resolve()), sending = useRef(0);
  latest.current = { name, plan };
  const keep = useCallback(() => {
    sending.current++;
    const go = line.current.then(async () => {
      const now = latest.current, mine = JSON.stringify(now);
      if (mine === kept.current) return true;
      try { rev.current = (await own<{ rev: number }>({ do: 'save', id, rev: rev.current, ...now })).rev; kept.current = mine; setTrouble(''); setStatus(JSON.stringify(latest.current) === mine ? 'saved' : 'pending'); return true; }
      catch (e) { setStale((e as { code?: string }).code === 'functions/aborted'); setTrouble(saidBy(e, 'We couldn’t save your changes. Check your connection. Your work is still here.')); setStatus('problem'); return false; }
    }).finally(() => { sending.current--; });
    line.current = go; return go;
  }, [id]);
  useEffect(() => { if (JSON.stringify({ name, plan }) === kept.current) return; setStatus('pending'); const w = window.setTimeout(() => void keep(), 900); return () => clearTimeout(w); }, [name, plan, keep]);
  const newest = () => { rev.current = saved.rev; kept.current = JSON.stringify({ name: saved.name, plan: saved.plan }); setName(saved.name); setPlan(saved.plan); setStale(false); setTrouble(''); setStatus('saved'); };
  useEffect(() => { if (!sending.current && saved.rev > rev.current && JSON.stringify(latest.current) === kept.current) newest(); }, [saved]); // eslint-disable-line react-hooks/exhaustive-deps
  const change = (p: Partial<Plan>) => { setPlan((x) => ({ ...x, ...p })); if (p.who) setCount(null); };
  const step = (i: number, s: Partial<Step>) => change({ steps: plan.steps.map((x, n) => (n === i ? { ...x, ...s } : x)) });

  // ---- doing
  const act = async (what: string, data: object, done: string, other: string) => { setBusy(what); try { await line.current; const r = await own<{ rev?: number }>({ do: what, id, ...data }); if (r.rev) rev.current = r.rev; if (done) tell(done); return true; } catch (e) { tell(saidBy(e, other)); return false; } finally { setBusy(''); } };
  const look = async () => { setBusy('count'); try { await keep(); const c = await own<Count>({ do: 'count', id, plan: latest.current.plan }); setCount(c); return c; } catch (e) { tell(saidBy(e, 'We couldn’t count them. Check your connection and try again.')); return null; } finally { setBusy(''); } };
  const event = plan.when.k === 'event', unready = plan.steps.map((s, i) => { const w = words[s.id]; return !w ? '' : !w.published ? `Write and publish the words of ${plan.steps.length > 1 ? `email ${i + 1}` : 'the email'} first.` : cantPublish(ownDef(''), w.published); }).find(Boolean) || (plan.when.k === 'at' && !plan.when.at ? 'Choose a day and a time first.' : '');
  const begin = async () => { if (unready) return tell(unready); if (!(await keep())) return; if (await look()) setStarting(true); };
  const start = async () => { if (await act('start', { rev: rev.current, expect: count!.get }, event ? 'It’s on. Teachers get it from now on.' : `It’s on. The first emails go within ${ROUND_MINUTES} minutes.`, 'We couldn’t start it. Check your connection and try again.')) setStarting(false); else { setStarting(false); setCount(null); } };
  const stop = async () => { if (await ask(`Stop “${saved.name}”? Nobody gets any more of it, and teachers in the middle of the series don’t get the rest. What was sent stays sent. You can start it again, and nobody gets the same email twice.`, { ok: 'Stop it' })) void act('stop', {}, 'Stopped. Nothing more goes out.', 'We couldn’t stop it. Check your connection and try again.'); };
  const remove = async () => { if (await ask(`Delete “${saved.name}”? Its words go too, and the record of who got it. You can’t undo this.`, { ok: 'Delete', danger: true }) && await act('delete', {}, '', 'We couldn’t delete it. Check your connection and try again.')) navigate('/admin?tab=emails'); };
  const test = async (s: Step) => {
    const w = words[s.id];
    setBusy('test'); try { const r = await httpsCallable<object, { sentTo: string }>(getFunctions(app, 'us-central1'), 'emailStudio')({ do: 'test', key: wordsKey(id, s.id), template: w?.draft ?? w?.published ?? BLANK, example: 0 }); tell(`Sent to ${r.data.sentTo}, with the details of an example.`); } catch (e) { tell(saidBy(e, 'We couldn’t send the test. Check your connection and try again.')); } finally { setBusy(''); }
  };

  const titles = Object.fromEntries(plan.steps.map((s) => [s.id, subjectOf(words[s.id]?.draft ?? words[s.id]?.published, wordsKey(id, s.id))])), lines = saysPlan(plan, { names, titles });
  const more = (el: HTMLElement) => openMenuAt(el, [{ label: 'Rename', icon: 'rename', onClick: () => void askText('What is this email called? Only super admins see this name.', name, { ok: 'Save' }).then((v) => v?.trim() && setName(v.trim().slice(0, 80))) }, ...(closed ? [{ label: 'Stop…', icon: 'close', onClick: () => void stop() }] : []), ...(closed ? [] : [{ label: 'Delete', icon: 'trash', danger: true, onClick: () => void remove() }])]);
  const main = saved.state === 'on' ? <button type="button" className="btn primary" disabled={!!busy} onClick={() => void act('pause', {}, 'Paused. Nothing goes out until you press Continue.', 'We couldn’t pause it. Check your connection and try again.')}>Pause</button>
    : saved.state === 'paused' ? <button type="button" className="btn primary" disabled={!!busy} onClick={() => void act('resume', {}, 'It’s on again.', 'We couldn’t continue it. Check your connection and try again.')}>Continue</button>
    : <button type="button" className="btn primary" disabled={!!busy} onClick={() => void begin()}>{busy === 'count' ? 'Counting…' : saved.run ? 'Start again…' : 'Start…'}</button>;
  const stopButton = closed && <button type="button" className="btn" disabled={!!busy} onClick={() => void stop()}>Stop…</button>;
  return (
    <div className="shell oe-shell">
      <TopBar file heading short={phone} title={name} path={[{ label: 'Super Admin', to: '/admin' }, { label: 'Emails', to: '/admin?tab=emails' }]}
        end={<span className="oe-acts"><span className={'oe-state is-' + saved.state}>{STATE[saved.state]}</span><button type="button" className="btn oe-dots" aria-label="More" aria-haspopup="menu" onClick={(e) => more(e.currentTarget)}><UiIcon name="more" size={18} /></button>{!phone && stopButton}{!phone && main}</span>} />
      <main className="hq-page oe-page">
        <SaveState status={status} className="oe-trouble">{trouble}{stale ? <button type="button" className="btn small-btn" onClick={newest}>See the newest version</button> : <button type="button" className="btn small-btn" onClick={() => void keep()}>Try again</button>}</SaveState>
        {saved.problem && <p className="error" role="alert">{saved.problem}</p>}
        <section className="oe-says" aria-label="What happens"><ol>{lines.map((l, i) => <li key={i}>{l}.</li>)}</ol>{closed && <p>{saved.state === 'on' ? 'Stop this email to change who gets it or when. You can change its words at any time.' : 'Paused: nothing goes out. Continue carries on where it was.'}</p>}</section>
        {saved.run > 0 && <Results id={id} saved={saved} plan={plan} titles={titles} />}
        {!closed && <>
          <Panel title="When it starts">
            <div className="oe-when" role="radiogroup" aria-label="When it starts">{([['now', 'Once, when I start it'], ['at', 'Once, at a day and a time'], ['event', 'When something happens']] as const).map(([k, l]) => <label key={k}><input type="radio" name="when" checked={plan.when.k === k} onChange={() => change({ when: k === 'event' ? { k, e: 'joined' } : k === 'at' ? { k, at: 0 } : { k } })} /> {l}</label>)}</div>
            {plan.when.k === 'at' && <DateTimeField label="Day and time" value={localOf(plan.when.at)} onChange={(v) => change({ when: { k: 'at', at: v ? new Date(v).getTime() : 0 } })} />}
            {event && <div className="oe-row"><Select className="oe-event" label="What happens" value={plan.when.e ?? 'joined'} options={EVENTS.map((e) => ({ v: e.k, label: e.label }))} search={false} onChange={(e) => change({ when: { k: 'event', e, ...(EVENT[e].days ? { n: plan.when.n ?? 7 } : {}) } })} />{EVENT[plan.when.e ?? 'joined'].days && <><Num label="How many days" value={plan.when.n ?? 7} least={1} most={365} set={(n) => change({ when: { ...plan.when, n } })} /><span className="oe-w">days</span></>}</div>}
            {event && <p className="oe-hint">Only teachers it happens to after you start. Our server looks every {ROUND_MINUTES} minutes.</p>}
          </Panel>
          <Panel title="Who gets it" action={<button type="button" className="btn small-btn" disabled={!!busy} onClick={() => void look()}>{busy === 'count' ? 'Counting…' : 'See who matches now'}</button>}>
            <Filters g={plan.who} set={(who) => change({ who })} choices={choices} />
            {count && <Matches c={count} who={plan.who} />}
          </Panel>
        </>}
        <Panel title={plan.steps.length > 1 ? 'The emails' : 'The email'}>
          <ol className="oe-steps">{plan.steps.map((s, i) => (
            <li key={s.id} className="oe-step">
              {!closed && (i > 0 || s.n > 0 || waits[s.id] ? <div className="oe-row oe-wait"><span className="oe-w">Wait</span><Num label={`Email ${i + 1}: how long to wait`} value={s.n} most={365} set={(n) => step(i, { n })} /><Select className="oe-u" listWidth={120} label={`Email ${i + 1}: hours, days or weeks`} value={s.u} options={[{ v: 'hour', label: 'hours' }, { v: 'day', label: 'days' }, { v: 'week', label: 'weeks' }]} onChange={(u) => step(i, { u })} /><span className="oe-w">{i ? 'after the email before' : 'first'}</span></div> : <button type="button" className="btn link small oe-add-wait" onClick={() => { setWaits({ ...waits, [s.id]: true }); step(i, { n: 1 }); }}>Wait before it goes</button>)}
              <div className="oe-mail"><span className="oe-n" aria-hidden="true">{i + 1}</span><span className="oe-mail-t"><b>{titles[s.id] || 'No subject yet'}</b><span>{words[s.id]?.draft ? (words[s.id]?.published ? 'Changes not published' : 'Words not published') : words[s.id]?.published ? 'Words published' : ''}</span></span>
                <span className="oe-mail-a"><button type="button" className="btn small-btn" disabled={!!busy || !titles[s.id]} onClick={() => void test(s)}>Send me a test</button><Link className="btn small-btn" to={`/admin/email/${wordsKey(id, s.id)}`} onClick={() => void keep()}>Write the words</Link>{!closed && plan.steps.length > 1 && <button type="button" className="icon-btn oe-x" aria-label={`Remove email ${i + 1}`} data-tip="Remove this email" onClick={() => void ask(`Remove email ${i + 1} from the series? Its words go too. You can’t undo this.`, { ok: 'Remove', danger: true }).then((y) => y && change({ steps: plan.steps.filter((x) => x.id !== s.id) }))}><UiIcon name="trash" size={16} /></button>}</span></div>
              {!closed && (i > 0 || s.n > 0) && plan.who.of.length > 0 && <div className="oe-row"><Switch label={`Email ${i + 1}: only if they still match “Who gets it”`} on={s.still} onChange={(still) => step(i, { still })} /><span>Only if they still match “Who gets it”. If not, the series stops for them.</span></div>}
              {!closed && (s.only ? <div className="oe-only"><span className="oe-only-t">Only for this email. If it isn’t true, they don’t get this email and the series goes on.</span><Filters g={s.only} choices={choices} at={`for email ${i + 1}`} set={(only) => step(i, { only: only.of.length ? only : undefined })} /></div> : <button type="button" className="btn link small oe-more" onClick={() => step(i, { only: { q: 'all', of: [{ f: 'classes', op: 'is', n: 0 }] } })}>Add a filter for this email only</button>)}
            </li>
          ))}</ol>
          {!closed && plan.steps.length < MOST_STEPS && <button type="button" className="btn small-btn oe-add" onClick={() => change({ steps: [...plan.steps, { id: 's' + Math.random().toString(36).slice(2, 9), n: 3, u: 'day', still: true }] })}>Add another email to the series</button>}
        </Panel>
        <p className="oe-hint oe-foot">{`These emails go only to teachers who have “ELT Suite news and tips” on${choices ? `: ${choices.news} of ${choices.teachers} now` : ''}. A teacher gets one of them a day at most, and up to ${MOST_A_DAY} go out in a day. Learners never get them.`}</p>
      </main>
      {phone && <PhoneFoot label="Email">{stopButton}{main}</PhoneFoot>}
      {starting && count && !event && plan.when.k === 'now' && !count.get && <Sheet title="Nobody can get this email yet" onClose={() => setStarting(false)}>
        <Matches c={count} who={plan.who} />
        <div className="oe-end"><button type="button" className="btn primary" onClick={() => setStarting(false)}>Close</button></div>
      </Sheet>}
      {starting && count && (event || plan.when.k === 'at' || count.get > 0) && <Sheet title={event ? 'Start this email?' : `Send to ${plural(count.get, 'teacher')}?`} onClose={() => setStarting(false)}>
        <p>{event ? `Nobody gets it now. From now on, it starts ${lines[0][0].toLowerCase() + lines[0].slice(1)}.` : `${plural(count.get, 'teacher gets', 'teachers get')} ${plan.steps.length > 1 ? 'the first email of this series' : `“${titles[plan.steps[0].id]}”`} ${plan.when.k === 'at' ? `on ${new Date(plan.when.at!).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}` : plan.steps[0].n ? 'after the wait' : `within ${ROUND_MINUTES} minutes`}.${count.get > MOST_A_DAY ? ` ${MOST_A_DAY} go out in a day, so it takes ${Math.ceil(count.get / MOST_A_DAY)} days.` : ''}`}</p>
        {!event && <Matches c={count} who={plan.who} />}
        <p>{event ? 'Emails that have gone can’t be taken back. You can pause or stop it at any time.' : 'You can’t undo this: an email that has gone can’t be taken back. You can stop the ones that haven’t gone yet.'}</p>
        <div className="oe-end"><button type="button" className="btn" onClick={() => setStarting(false)}>Cancel</button><button type="button" className="btn primary" disabled={!!busy} onClick={() => void start()}>{event ? 'Start' : plan.when.k === 'at' ? `Send to ${plural(count.get, 'teacher')} then` : `Send to ${plural(count.get, 'teacher')}`}</button></div>
      </Sheet>}
      {toast}
    </div>
  );
}
const localOf = (t?: number) => { if (!t) return ''; const d = new Date(t); return new Date(t - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };

const LEFT: [string, string][] = [['news', 'have news and tips off'], ['unconfirmed', 'haven’t confirmed their email address'], ['paused', 'have an account that is paused or being deleted'], ['gone', 'have no sign-in any more'], ['had', 'have had this email already']];
/** What we hold about a teacher that the filters look at, in a few words: why they are in it. */
function because(who: Group, f: Record<string, unknown>) {
  const used = (g: Group): string[] => g.of.flatMap((x) => (isGroup(x) ? used(x) : [x.f])), say: Record<string, (v: never) => string> = {
    joined: (v: number) => `joined ${dateStr(v)}`, active: (v: number) => `last here ${ago(v)}`, classes: (v: number) => plural(v, 'class', 'classes'), learners: (v: number) => plural(v, 'learner'), lessons: (v: number) => plural(v, 'lesson'), taught: (v: boolean) => (v ? 'has taught live' : 'hasn’t taught live'), tz: (v: string) => v.replace(/_/g, ' '), plan: (v: string) => `${v === 'free' ? 'Free' : v} plan`, org: () => 'in an organisation', made: () => '',
  };
  const keys = [...new Set(['joined', ...used(who)])];
  return FIELDS.filter((x) => keys.includes(x.k) && f[x.k] !== undefined && f[x.k] !== null).map((x) => say[x.k](f[x.k] as never)).filter(Boolean).join(' · ');
}
function Matches({ c, who }: { c: Count; who: Group }) {
  const left = LEFT.filter(([k]) => c.why[k]);
  return (
    <div className="oe-match" role="status">
      <p><b>{c.match ? plural(c.match, 'teacher matches', 'teachers match') : 'No teacher matches'} now.{' '}{!c.match ? '' : !c.get ? (c.match === 1 ? 'They can’t get the email.' : 'None of them can get the email.') : c.get === c.match ? (c.get === 1 ? 'They can get the email.' : 'All of them can get the email.') : `${c.get} of them can get the email.`}</b></p>
      {left.length > 0 && <p>{`${c.get ? 'The others' : 'Why'}: ${left.map(([k, w]) => `${c.why[k]} ${c.why[k] === 1 ? w.replace(/^have/, 'has').replace(/^haven’t/, 'hasn’t') : w}`).join(', ')}.`}</p>}
      {c.some.length > 0 && <ul>{c.some.map((t) => <li key={t.uid}><b>{t.name}</b><span>{because(who, t.facts)}</span></li>)}</ul>}
      {c.get > c.some.length && c.some.length > 0 && <p>{`And ${c.get - c.some.length} more.`}</p>}
    </div>
  );
}

const END: Record<string, string> = { gone: 'has no account now', paused: 'account paused or being deleted', unconfirmed: 'email address not confirmed', news: 'news and tips are off', who: 'no longer matches “Who gets it”', only: 'its own filters weren’t true', words: 'something the email needs was missing' };
type Row = { uid: string; next?: number; end?: string; stopped?: number; log?: { s: string; at: number; how: 'sent' | 'skipped' | 'failed'; why?: string }[] };
/** What went out. We don't track who opened an email. */
function Results({ id, saved, plan, titles }: { id: string; saved: OwnEmail; plan: Plan; titles: Record<string, string> }) {
  const [rows, setRows] = useState<Row[] | null>(null), [people, setPeople] = useState<Record<string, string>>({}), [all, setAll] = useState(false), n = saved.counts;
  useEffect(() => onSnapshot(query(collection(db, 'ownEmails', id, 'people'), limit(100)), (s) => setRows(s.docs.map((d) => d.data() as Row).sort((a, b) => (b.log?.at(-1)?.at ?? 0) - (a.log?.at(-1)?.at ?? 0))), () => setRows([])), [id]);
  const shown = (rows ?? []).slice(0, all ? 100 : 6), uids = shown.map((r) => r.uid).join();
  useEffect(() => { for (const u of uids.split(',')) if (u && !people[u]) void getDoc(doc(db, 'users', u)).then((d) => setPeople((p) => ({ ...p, [u]: String(d.data()?.displayName || d.data()?.email || 'A teacher') })), () => {}); }, [uids]); // eslint-disable-line react-hooks/exhaustive-deps
  const which = (s: string) => (plan.steps.length > 1 ? `“${titles[s] || 'An email that was removed'}” ` : '');
  return (
    <Panel title="What has gone out">
      <dl className="oe-figs">{([['Sent', n.sent], ['Left out', n.skipped], ['Not delivered', n.failed], ['Stopped news and tips', n.stopped]] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {rows && !rows.length && <p className="oe-hint">{saved.state === 'on' ? 'Nothing yet. Teachers show here as they come in.' : 'Nobody came in.'}</p>}
      <ul className="oe-people">{shown.map((r) => <li key={r.uid}><b>{people[r.uid] ?? '…'}</b><span>{[...(r.log ?? []).map((l) => (l.how === 'sent' ? `${which(l.s)}sent ${ago(l.at)}` : l.how === 'failed' ? `${which(l.s)}not delivered` : `${which(l.s)}left out: ${END[l.why ?? ''] ?? ''}`)), ...(r.next ? [saved.state === 'on' ? `next: ${r.next <= Date.now() ? `within ${ROUND_MINUTES} minutes` : new Date(r.next).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}` : 'waiting'] : []), ...(r.stopped ? ['then stopped news and tips'] : [])].join(' · ')}</span></li>)}</ul>
      {!all && (rows?.length ?? 0) > 6 && <button type="button" className="btn small-btn" onClick={() => setAll(true)}>{(rows?.length ?? 0) >= 100 ? 'Show 100' : `Show all ${rows!.length}`}</button>}
      <p className="oe-hint">“Not delivered” is an email that was refused at once. If one comes back later, only our email provider knows. We don’t track who opens an email.</p>
    </Panel>
  );
}
