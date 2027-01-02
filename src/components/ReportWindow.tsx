import { useEffect, useRef, useState } from 'react';
import { ask, tell } from '../lib/ask';
import { sendReport, setBlocked, whoReads, type Reason, type ReportOf } from '../lib/safety';
import { showToast, Window } from './Window';
import { UiIcon } from './UiIcon';
import { lessMotion } from '../lib/motion';
import type { MenuItem } from './ContextMenu';
import './report.css';

// Telling the people who look after a school about a message, a person, a post or a call. One window for all of them.
// The page says only what it is about: our server copies the message itself.

/** who: several people it could be about (a call in a group); the first choice is the reporter's to make. */
type Asked = { of: ReportOf; name: string; learner: boolean; block?: { key: string; name: string } | null; who?: { key: string; name: string }[] };
let show: ((a: Asked) => void) | null = null;
export const openReport = (a: Asked) => show?.(a);

const THING: Record<ReportOf['kind'], string> = { message: 'this message', person: '', post: 'this post', board: 'this post', call: 'this call' };
// For learners, who may read little: a picture and a word or two. For teachers, a line.
const REASONS: [Reason, string, string, string][] = [
  ['unkind', 'hand', 'Unkind or scary', 'It’s unkind or threatening'],
  ['rude', 'discuss', 'Rude', 'It has rude words or pictures'],
  ['private', 'lock', 'Asks about private things', 'It asks for private things'],
  ['meet', 'person', 'They want to meet me', 'It asks a learner to meet'],
  ['worried', 'info', 'I’m worried about someone', 'I’m worried about someone'],
  ['other', 'help', 'Something else', 'It’s something else'],
];
// Somebody may not be safe: where to get help stands under the choice before the report is even sent.
const SERIOUS: Reason[] = ['unkind', 'private', 'meet', 'worried'];
const first = (n: string) => n.split(' ')[0];

export function ReportHost() {
  const [a, setA] = useState<Asked | null>(null), n = useRef(0);
  useEffect(() => { show = (x) => { n.current++; setA(x); }; return () => { show = null; }; }, []);
  return a ? <ReportWindow key={n.current} a={a} onClose={() => setA(null)} /> : null;
}

function ReportWindow({ a, onClose }: { a: Asked; onClose: () => void }) {
  const [about, setAbout] = useState(a.who?.length === 1 ? a.who[0] : a.who ? null : { key: a.block?.key ?? '', name: a.name });
  const [reason, setReason] = useState<Reason | null>(null), [note, setNote] = useState(''), [alsoBlock, setAlsoBlock] = useState(false);
  const [to, setTo] = useState(''), [adult, setAdult] = useState('an adult'), [busy, setBusy] = useState(false), [error, setError] = useState(''), [sent, setSent] = useState(''), done = useRef<HTMLParagraphElement>(null);
  const of: ReportOf | null = a.who ? (about ? { ...(a.of as Extract<ReportOf, { key: string }>), key: about.key } : null) : a.of;
  const canBlock = a.who ? (about && a.block !== null ? about : null) : a.block;
  const name = about?.name ?? '', key = JSON.stringify(of);
  useEffect(() => {
    let on = true;
    setTo('');
    if (of) void whoReads(of).then((r) => { if (on) { setTo(r.to); setAdult(r.young ? 'a grown-up' : r.adults ? 'somebody' : 'an adult'); } }, () => {});
    return () => { on = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (sent) done.current?.focus(); }, [sent]);
  const send = async () => {
    if (!of || !reason || busy) return;
    setBusy(true); setError('');
    try {
      const r = await sendReport({ ...of, reason, note: note.trim() });
      if (alsoBlock && canBlock) await setBlocked({ key: canBlock.key, name: canBlock.name, on: true }).catch((e) => { console.error(e); void tell(`Your report is sent, but we couldn’t block ${canBlock.name}. Try again from the More menu.`); });
      setSent(r.to);
    } catch (e) {
      console.error(e);
      const said = (e as { code?: string; message?: string }) ?? {};
      setError(/not-found|permission-denied|resource-exhausted|invalid-argument/.test(said.code ?? '') && said.message ? said.message : 'We couldn’t send your report. Check your connection and try again. What you wrote is still here.');
      setBusy(false);
    }
  };
  const serious = a.learner && !!reason && SERIOUS.includes(reason);
  // The advice takes its place above the buttons. Where the window is too short for everything, the box comes up clear of it.
  const box = useRef<HTMLLabelElement>(null);
  useEffect(() => { if (serious) box.current?.scrollIntoView({ block: 'nearest', behavior: lessMotion() ? 'auto' : 'smooth' }); }, [serious]);
  const help = (
    <div className="rpw-help" role={sent ? undefined : 'status'}>
      <UiIcon name="info" size={18} />
      <p><b>Tell {adult} you trust now.</b> Don’t wait for an answer to your report. If you are in danger, call your local emergency number.</p>
    </div>
  );
  if (sent) return (
    <Window size="sm" className="rpw" title="Your report is sent" onClose={onClose} initial=".rpw-ok" actions={<button type="button" className="btn primary rpw-ok" onClick={onClose}>Close</button>}>
      <p ref={done} tabIndex={-1} role="status">Thank you. Your report is with {sent}.{serious ? ' They will read your report.' : ''}{alsoBlock && canBlock ? ` You also blocked ${first(canBlock.name)}.` : ''}</p>
      {serious ? help : <p>{a.learner ? `If you don’t feel safe, tell ${adult} you trust now.` : 'You’ll hear how it ended here, in Messages. If someone is in danger now, tell the person who looks after safeguarding at your school.'}</p>}
    </Window>
  );
  const what = a.of.kind === 'person' ? `Report ${name}` : `Report ${THING[a.of.kind]}`;
  return (
    <Window size="sm" className="rpw" title={what} onClose={onClose} outsideCloses={!note.trim()} initial="window"
      onSubmit={() => void send()}
      actions={<>
        <button type="button" className="btn" onClick={onClose}>Cancel</button>
        <button type="submit" className="btn primary" disabled={!reason || !of || busy}>{busy ? 'Sending…' : a.learner ? 'Send' : 'Send the report'}</button>
      </>}>
      {a.who && a.who.length > 1 && (
        <fieldset className="rpw-set">
          <legend>Who is it about?</legend>
          {a.who.map((p) => <label key={p.key} className="rpw-row"><input type="radio" name="rpw-who" checked={about?.key === p.key} onChange={() => { setAbout(p); setAlsoBlock(false); }} /> <span>{p.name}</span></label>)}
        </fieldset>
      )}
      <fieldset className="rpw-set">
        <legend>What’s wrong?</legend>
        <div className={a.learner ? 'rpw-tiles' : undefined}>{REASONS.map(([k, icon, learner, teacher]) => <label key={k} className={'rpw-row' + (a.learner ? ' rpw-tile' : '')}><input type="radio" name="rpw-why" checked={reason === k} onChange={() => setReason(k)} /> {a.learner && <UiIcon name={icon} size={22} />} <span>{a.learner ? learner : teacher}</span></label>)}</div>
      </fieldset>
      <label ref={box} className="field rpw-note">
        <span>{reason === 'worried' ? (a.learner ? 'Who are you worried about? What happened?' : 'Who are you worried about? (you don’t have to say)') : a.learner ? 'Say more, if you want' : 'Anything to add? (you don’t have to)'}</span>
        <textarea rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      {canBlock && <label className="rpw-row rpw-block"><input type="checkbox" checked={alsoBlock} onChange={(e) => setAlsoBlock(e.target.checked)} /> <span>Block {first(canBlock.name)} too</span></label>}
      <p className="hint rpw-who" role="status">{to ? `Your report goes to ${to}. ` : ''}{name ? `${first(name)} doesn’t see it.` : 'The person you report doesn’t see it.'}</p>
      {error && <p className="error" role="alert">{error}</p>}
      {/* Last, and always in sight above the buttons: the box and the rest stay where they are when a reason is chosen. */}
      {serious && <div className="rpw-foot">{help}</div>}
    </Window>
  );
}

/** Block or unblock, from any menu. */
export async function askToBlock(p: { key: string; name: string }, on: boolean, learner = false) {
  const f = first(p.name);
  if (on && !(await ask(learner ? `Block ${p.name}? ${f} can’t write to you or call you. You can’t write to ${f}. ${f} isn’t told. You can unblock ${f} in Settings.` : `Block ${p.name}? You and ${f} can’t write to each other or call each other. In groups, ${f}’s messages are folded. ${f} isn’t told. You can unblock ${f} in Settings.`, { ok: 'Block', danger: true }))) return;
  try {
    await setBlocked({ key: p.key, name: p.name, on });
    showToast(on ? `You blocked ${p.name}` : `You unblocked ${p.name}`);
  } catch (e) {
    console.error(e);
    const said = e as { code?: string; message?: string };
    void tell(/failed-precondition/.test(said.code ?? '') && said.message ? said.message : `We couldn’t ${on ? 'block' : 'unblock'} ${p.name}. Check your connection and try again.`);
  }
}
/** The rows about one person: Report, and Block or Unblock. `own`: a learner's own teacher, who can't be blocked. */
export function safetyRows(p: { key: string; name: string }, { blocked, own, learner, at }: { blocked: boolean; own: boolean; learner: boolean; at: { chatId?: string; classId?: string } }): MenuItem[] {
  return [
    ...(own ? [] : [{ label: blocked ? `Unblock ${first(p.name)}` : `Block ${first(p.name)}…`, icon: blocked ? 'unlock' : 'lock', onClick: () => void askToBlock(p, !blocked, learner) }]),
    { label: `Report ${first(p.name)}…`, icon: 'flag', onClick: () => openReport({ of: { kind: 'person', key: p.key, name: p.name, ...at }, name: p.name, learner, block: own || blocked ? null : p }) },
  ] as MenuItem[];
}
