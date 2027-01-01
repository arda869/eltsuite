import { notice } from '../schwa/store';
import { rowsWillMove } from '../lib/rowMotion';
import { classJoinLink } from '../lib/site';
import { copyText } from '../lib/copyText';
import { sentLink } from '../start/steps';
import { readNames } from '../lib/nameList';
import { HOW_LEARNERS_JOIN, LEARNER_NAME_MAX } from '../lib/joining';
import { tr } from '../lib/terms';
import { LimitError } from '../lib/limitError';
import { ask, askChoice, tell } from '../lib/ask';
import { openAsLearner, openAsUser } from '../lib/proxy';
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useClassAnswers } from '../lib/reports';
import { useWaitingInStep } from '../lib/waitingSync';
import { answersToRead, piecesToMark, type Piece } from '../lib/markWork';
import { looseName } from '../../functions/learning/learner-name.js';
import { addLearners, changeProblem, giveLearnerPin, removeLearner, resetPin, type Learner, type MovedLearner } from '../lib/learners';
import { MoveLearner, RenameLearner } from './LearnerChange';
import { LANGUAGES, saveLearnerLangs } from '../lib/langs';
import { type ClassDoc } from '../lib/classes';
import { canEdit, keepsClass } from '../lib/coteach';
import { useNavigate } from 'react-router-dom';
import { Avatar } from './avatars';
import { useLearnerAvatars } from '../lib/avatars';
import { FindBox } from './FilesBar';
import { UiIcon } from './UiIcon';
import { Window } from './Window';
import type { Item } from '../lib/classes';
import { isOnline, usePresence } from '../lib/presence';
import { ago } from '../lib/activity';
import { LearnerDetail } from './LearnerDetail';
import { MoreButton } from './MoreButton';
import { PinButton } from './PinButton';
import { PhoneSheet, RowSwipe, SheetRow } from './phone';
import { PickSheet } from './phone/PickSheet';
import { usePhone } from '../lib/useMedia';
import { byTouch } from '../lib/touch';
import type { Inside } from './PhoneClass';
import { useAuth } from '../lib/auth';
import { useMyOrg, useSuper } from '../lib/admin';
import { chatError, openChat, sendMsg, type Chat } from '../lib/chat';

const MarkWork = lazy(() => import('./MarkWork').then((m) => ({ default: m.MarkWork })));

// manage: an organisation admin's view: add and remove learners and their PINs, nothing of their work.
export function LearnersTab({ c, learners, moved = [], pins, own = {}, items = [], openId = '', onOpen, manage = false, startAdding = false, portfolio = false, onPortfolio, from, onInside }: { /** On a phone: the tab a learner was opened from, and what is open over the class's tabs. */ from?: string; onInside?: (x: Inside | null) => void; c: ClassDoc; learners: Learner[]; /** Moved to another class since; their work is still here. */ moved?: MovedLearner[]; pins: Record<string, string>; own?: Record<string, string>; items?: Item[]; openId?: string; onOpen?: (id: string) => void; manage?: boolean; startAdding?: boolean; /** Learners open at their portfolio. */ portfolio?: boolean; onPortfolio?: (on: boolean) => void }) {
  const isSuper = !!useSuper();
  const { user, profile } = useAuth();
  const presence = usePresence(manage ? '' : c.id);
  // On a phone a row is a name: the PIN, the languages and a message are in its •••.
  const phone = usePhone() && !manage, [sheet, setSheet] = useState<{ what: 'pin' | 'langs'; id: string } | null>(null), of = sheet && learners.find((l) => l.id === sheet.id);
  const teaches = manage || canEdit(c, user?.uid);
  const edits = manage || keepsClass(c, user?.uid); // a colleague who can only look, and a cover teacher, see the list, not the PINs
  const [shown, setShown] = useState<Record<string, boolean>>({});
  const [adding, setAdding] = useState(startAdding);
  const [names, setNames] = useState('');
  const [busy, setBusy] = useState('');
  const [joined, setJoined] = useState<{ id: string; name: string; pin: string }[]>([]); // just added, or moved: how they sign in
  const [movedTo, setMovedTo] = useState<ClassDoc | null>(null); // the class they are in now, when they were moved
  const [changing, setChanging] = useState<{ what: 'name' | 'class'; l: Learner } | null>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [copied, setCopied] = useState(false);
  const navigate = useNavigate();
  const answers = useClassAnswers(manage ? '' : c.id);
  useWaitingInStep(c.id, answers, items, !manage && canEdit(c, user?.uid));
  const pieces = useMemo(() => (manage || !user || !canEdit(c, user.uid) ? [] : piecesToMark(answers, items, [...learners, ...moved])), [manage, user, c, answers, items, learners, moved]);
  const [marking, setMarking] = useState<Piece | null>(null), [reading, setReading] = useState<Piece[] | null>(null);
  const theirs = (x: Piece, l: Learner) => x.learner.id === l.id || !!x.group?.people.some((p) => p.id === l.id);
  const waits = (l: Learner) => pieces.filter((x) => theirs(x, l)).length;
  const { byLearner: faces } = useLearnerAvatars(manage ? '' : c.id);
  const myOrg = useMyOrg();
  // A teacher training class in an organisation: its trainees are the organisation's teachers,
  // and others by name only when the organisation allows it.
  const org = c.kind === 'training' && c.org && myOrg?.id === c.org ? myOrg : null;
  const outsideOk = !org || !!org.policy?.externalTrainees;
  const inClass = new Set(learners.map((l) => l.teacherUid).filter(Boolean));
  const pickable = org ? Object.entries(org.teachers).filter(([uid]) => uid !== user?.uid && !inClass.has(uid)) : [];
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const nPicked = Object.values(picked).filter(Boolean).length;
  const typing = useMemo(() => readNames(outsideOk ? names : ''), [names, outsideOk]), nTyped = typing.lines.length;
  const asked = useRef(''); // these words were asked about: trying again doesn't ask twice
  const addForm = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!adding) return;
    (addForm.current?.querySelector<HTMLElement>('textarea, input') ?? addForm.current?.querySelector<HTMLElement>('button'))?.focus();
    addForm.current?.scrollIntoView({ block: 'nearest' });
  }, [adding]);

  const sorted = [...learners]
    .sort((a, b) => a.displayName.localeCompare(b.displayName))
    .filter((l) => l.displayName.toLowerCase().includes(search.trim().toLowerCase()));

  const message = async (l: Learner) => {
    if (!user) return;
    try {
      const id = await openChat({ key: user.uid, name: profile?.displayName || user.displayName || 'Teacher', role: 'teacher' }, [{ key: l.id, name: l.displayName, role: 'learner', classId: c.id, authUid: l.authUid }]);
      navigate(`/people?c=${encodeURIComponent(id)}`);
    } catch (e) {
      void tell(chatError(e, `We couldn’t open your chat with ${l.displayName}. Try again.`));
    }
  };
  const opened = learners.find((l) => l.id === openId);
  const left = opened ? undefined : moved.find((l) => l.id === openId);
  if (left || opened) {
    const l = (opened ?? left)!, close = () => onOpen?.('');
    // On a phone a lesson in their results opens their answers: to mark, or to read. Without any, the lesson.
    const work = (item: Item) => {
      const mark = pieces.find((x) => theirs(x, l) && x.item.id === item.id), read = mark || !user || !canEdit(c, user.uid) ? [] : answersToRead(answers, item, l);
      return mark ? () => setMarking(mark) : read.length ? () => setReading(read) : undefined;
    };
    const phoneOnly = onInside ? { from, onInside, work } : {}, onMessage = opened ? () => void message(opened) : undefined;
    return <>
      {left ? <LearnerDetail key={left.id} c={c} learner={left} items={items} movedTo={left.toName} portfolio={portfolio} onPortfolio={onPortfolio} onBack={close} onMessage={onMessage} {...phoneOnly} />
        : <LearnerDetail key={l.id} c={c} learner={l} items={items} pin={pins[l.id]} portfolio={portfolio} onPortfolio={onPortfolio} onBack={close} onMessage={onMessage} {...phoneOnly} />}
      {marking && <Suspense fallback={null}><MarkWork c={c} pieces={pieces} answers={answers} start={marking} onClose={() => setMarking(null)} /></Suspense>}
      {reading && <Suspense fallback={null}><MarkWork c={c} pieces={reading} answers={answers} reading onClose={() => setReading(null)} /></Suspense>}
    </>;
  }

  async function add(e: FormEvent) {
    e.preventDefault();
    if (busy === 'add') return;
    const chosen = pickable.filter(([uid]) => picked[uid]);
    const from = Object.fromEntries(chosen.map(([uid, t]) => [t.name || t.email, uid]));
    const { lines, split } = typing;
    let typed = lines;
    // “Mia, Leo, Ana” in one line, or numbers before the names: one learner each, if the teacher says so.
    if (split && asked.current !== names) {
      const say = await askChoice(tr(split.length === 1 ? 'Is this 1 learner?' : `Is this ${split.length} learners?`), {
        list: split, ok: tr(split.length === 1 ? 'Yes, 1 learner' : `Yes, ${split.length} learners`), alt: lines.length === 1 ? 'Keep as one name' : 'Keep each line as one name',
        after: lines.length === 1 ? 'If this is one person, like “Smith, Anna”, keep it as one name.' : undefined,
      });
      if (say === 'cancel') return;
      typed = say === 'ok' ? split : lines;
      asked.current = typed.join('\n');
      setNames(asked.current);
    }
    const list = [...typed, ...Object.keys(from)];
    const existing = new Set(learners.map((l) => looseName(l.displayName)));
    const dupes = list.filter((n) => {
      const key = looseName(n);
      if (existing.has(key)) return true;
      existing.add(key);
      return false;
    });
    if (dupes.length) return setError(`These names are already in the class or are in your list twice: ${[...new Set(dupes)].join(', ')}. Add the first letter of the surname to tell them apart.`);
    if (!list.length) return;
    if (list.length > 40) return setError(tr('Add up to 40 learners at a time.'));
    setBusy('add');
    setError('');
    const added: { name: string; pin: string; id: string }[] = [];
    try {
      await addLearners(c, list, from, added);
      notice(['learners-added', { cls: c.id, n: list.length, had: learners.length }], { cls: c.id });
      // Each teacher added from the organisation gets their sign-in in Messages.
      if (user && chosen.length) {
        const me = { key: user.uid, name: profile?.displayName || user.displayName || 'Your trainer', role: 'teacher' as const };
        for (const a of added) {
          const uid = from[a.name];
          if (!uid) continue;
          try {
            const id = await openChat(me, [{ key: uid, name: a.name, role: 'teacher' }]);
            await sendMsg({ id } as Chat, me, { text: `I have added you to ${c.name}, my teacher training class. Sign in at ${classJoinLink(c.classCode)} with the class code ${c.classCode}, your name (${a.name}) and the PIN ${a.pin}.` });
          } catch {
            /* the PIN is still in the table */
          }
        }
      }
      setJoined(added.filter((a) => !from[a.name]));
      setNames('');
      setPicked({});
      setAdding(false);
    } catch (err) {
      console.error(err);
      // Whoever was added leaves the box, so trying again adds only the others.
      const done = new Set(added.map((a) => a.name)), left = typed.filter((n) => !done.has(n.slice(0, LEARNER_NAME_MAX)));
      asked.current = left.join('\n');
      setNames(asked.current);
      setPicked((p) => Object.fromEntries(Object.entries(p).filter(([uid]) => !added.some((a) => from[a.name] === uid))));
      setError(err instanceof LimitError ? err.message + (added.length ? ' The learners added before the limit are in the list.' : '')
        : added.length ? tr(`We added ${added.length === 1 ? added[0].name : `${added.length} learners`}, but not the ones listed here. Check your connection and try again.`) : tr('We couldn’t add these learners. Check your connection and try again.'));
    } finally {
      setBusy('');
    }
  }

  async function reset(l: Learner) {
    const first = l.displayName.split(' ')[0], mine = own[l.id];
    if (!(await ask(mine ? `Give ${l.displayName} a new PIN? The ${mine} that ${first} chose will stop working. We’ll tell ${first} that you gave them a new PIN, and they can choose their own again.` : `Give ${l.displayName} a new PIN? The old one will stop working.`))) return;
    setBusy(l.id);
    setError('');
    try {
      if (mine) await giveLearnerPin(c.id, l.id); else await resetPin(c, l, pins[l.id] ?? '');
      if (phone) setSheet({ what: 'pin', id: l.id }); else setShown((s) => ({ ...s, [l.id]: true }));
    } catch (err) {
      console.error(err);
      setError(changeProblem(err) || `We couldn’t give ${l.displayName} a new PIN. Check your connection and try again.`);
    } finally {
      setBusy('');
    }
  }

  async function remove(l: Learner) {
    if (!(await ask(`Remove ${l.displayName} from ${c.name}? Their sign-in stops working and they leave the class. You can’t undo this.`, { ok: 'Remove learner' }))) return;
    setBusy(l.id);
    try {
      rowsWillMove('.lr-row');
      await removeLearner(c, l, pins[l.id] ?? '');
    } catch (err) {
      console.error(err);
      setError(`We couldn’t remove ${l.displayName}. Try again.`);
    } finally {
      setBusy('');
    }
  }

  function printCards(list: Learner[] = sorted) { printPins(c, list.map((l) => ({ name: l.displayName, pin: pins[l.id] ?? '—' }))); }
  function printPins(c: ClassDoc, list: { name: string; pin: string }[]) {
    sentLink(c);
    const rows = list
      .map(
        (l) =>
          `<div class="pc"><div class="n">${l.name.replace(/</g, '&lt;')}</div><div class="k">Class code</div><div class="v">${c.classCode}</div><div class="k">PIN</div><div class="v">${l.pin}</div><div class="u">${classJoinLink(c.classCode).replace(/^https?:\/\//, '')}</div></div>`,
      )
      .join('');
    const w = window.open('', '_blank');
    if (!w) return;
    w.document.write(`<!doctype html><title>PIN cards · ${c.name}</title><style>
      body{font-family:Karla,system-ui,sans-serif;margin:24px;color:#33302c}
      h1{font:500 18px Georgia,serif;margin:0 0 16px}
      .g{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
      .pc{border:1px dashed #bbb;border-radius:10px;padding:14px;break-inside:avoid}
      .n{font:600 16px Georgia,serif;margin-bottom:8px}.k{font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:#868686}
      .v{font-size:18px;font-weight:600;letter-spacing:.12em;margin-bottom:6px}.u{font-size:11px;color:#737373}
    </style><h1>${c.name.replace(/</g, '&lt;')} · ELT Suite sign-in</h1><div class="g">${rows}</div><script>window.onload=()=>window.print()</script>`);
    w.document.close();
  }

  const joinedIn = movedTo ?? c;
  const link = classJoinLink(joinedIn.classCode).replace(/^https?:\/\//, '');
  const seeAs = (l: Learner) => isSuper
    ? void openAsUser({ uid: l.authUid, name: l.displayName, path: '/' }).then((m) => m && void tell(m))
    : void (openAsLearner({ classId: c.id, classCode: c.classCode, learnerId: l.id, name: l.displayName, pin: pins[l.id] ?? '' }) || tell('Your browser blocked the new tab. Allow pop-ups for this site.'));
  const menu = (l: Learner) => {
    const first = l.displayName.split(' ')[0];
    return [
      ...(phone ? [{ label: 'Message', icon: 'message', onClick: () => void message(l) }, ...(own[l.id] ? [] : [{ label: 'Show PIN', icon: 'key', swipe: 'PIN', onClick: () => setSheet({ what: 'pin', id: l.id }) }]), { label: 'Languages…', icon: 'definition', onClick: () => setSheet({ what: 'langs', id: l.id }) }, 'sep' as const] : []),
      ...(manage ? [] : [{ label: `See ELT Suite as ${first}`, icon: 'eye', hint: isSuper || pins[l.id] ? 'New tab' : `Own ${own[l.id] ?? 'PIN'}`, disabled: !isSuper && !pins[l.id], onClick: () => seeAs(l) }, 'sep' as const]),
      ...(pins[l.id] && !own[l.id] ? [{ label: 'Copy how to sign in', icon: 'copyall', onClick: () => void copyText(howToJoin(c, l.displayName, pins[l.id])).then((ok) => tell(ok ? 'Copied. Paste it into a message.' : 'We couldn’t copy that. Press Show PIN and copy it yourself.')) }, { label: 'Print their PIN card', icon: 'print', onClick: () => printCards([l]) }] : []),
      { label: busy === l.id ? 'Working…' : 'Give a new PIN…', icon: 'lock', swipe: phone ? undefined : 'New PIN', disabled: busy === l.id, onClick: () => void reset(l) },
      ...(manage ? [] : ['sep' as const,
        { label: 'Change the name…', icon: 'rename', disabled: !!l.teacherUid, hint: l.teacherUid ? 'Their own account' : undefined, onClick: () => setChanging({ what: 'name', l }) },
        { label: 'Move to another class…', icon: 'folder', disabled: !!l.teacherUid, hint: l.teacherUid ? 'Their own account' : undefined, onClick: () => setChanging({ what: 'class', l }) }]),
      'sep' as const,
      { label: tr('Remove from the class…'), icon: 'trash', swipe: 'Remove', danger: true, onClick: () => void remove(l) },
    ];
  };
  const close = () => { if (busy !== 'add') { setAdding(false); setJoined([]); setMovedTo(null); setError(''); } };

  return (
    <div className="learners">
      <div className="cw-head">
        <h2>{tr('Learners')}</h2>
        <span className="lr-tools">
          {learners.length > 6 && <FindBox label={tr('Find a learner')} value={search} onChange={setSearch} />}
          {edits && learners.length > 0 && <button type="button" className="btn" onClick={() => printCards()}><UiIcon name="print" size={16} /> Print PIN cards</button>}
          {edits && <button type="button" className="btn primary" onClick={() => setAdding(true)}><UiIcon name="plus" size={16} /> {tr('Add learners')}</button>}
        </span>
      </div>
      {error && !adding && learners.length > 0 && <span className="error" role="alert">{error}</span>}

      {learners.length === 0 ? (
        <section className="cw-topic lr-none">
          <UiIcon name="groups" size={24} />
          <p><b>{tr('No learners yet.')}</b> {edits ? tr(HOW_LEARNERS_JOIN) : 'They’ll appear here when the teacher adds them.'}</p>
        </section>
      ) : (
        <div className="cw-topic">{edits && byTouch() && <RowSwipe />}<ul className="lr-list" aria-label={tr('Learners')}>
          {sorted.map((l) => {
            const p = presence.find((x) => x.id === l.authUid);
            const on = p ? isOnline(p) : false;
            const at = p?.at?.toMillis?.() ?? 0;
            const first = l.displayName.split(' ')[0];
            return (
              <li key={l.id} className="cw-row lr-row" data-menu-row>
                <span className="lr-face"><Avatar k={faces[l.id] ?? p?.avatar} name={l.displayName} size={40} />{on && <i className="lr-on" aria-hidden="true" />}</span>
                <span className="lr-who">
                  {manage ? <span className="title">{l.displayName}</span> : <button type="button" className="title" onClick={() => onOpen?.(l.id)}>{l.displayName}</button>}
                  <span className={'lr-when' + (on ? ' on' : '')}>{on ? 'Online now' : at ? `Here ${ago(at)}` : 'Hasn’t signed in yet'}{phone && !!l.langs?.length && <span className="lr-langs"> · {l.langs.join(', ')}</span>}</span>
                </span>
                {!manage && !phone && <LangChips classId={c.id} learner={l} all={learners} edits={teaches} />}
                {waits(l) > 0 && <button type="button" className="cw-note wait" onClick={() => setMarking(pieces.find((x) => theirs(x, l)) ?? null)}>{waits(l)} to mark</button>}
                {edits && !phone && <PinButton name={l.displayName} pin={pins[l.id]} own={own[l.id]} on={!!shown[l.id]} onPress={() => setShown((x) => ({ ...x, [l.id]: !x[l.id] }))} />}
                <span className="lr-acts">
                  {!manage && !(phone && edits) && <button type="button" className="cw-more" aria-label={`Message ${first}`} data-tip={`Message ${first}`} onClick={() => void message(l)}><UiIcon name="message" size={18} /></button>}
                  {edits && <MoreButton label={`More for ${l.displayName}`} items={() => menu(l)} />}
                </span>
              </li>
            );
          })}
          {!sorted.length && <li className="cw-empty">{tr('No learner has that name.')}</li>}
        </ul></div>
      )}

      {!manage && moved.length > 0 && (
        <section className="lr-moved" aria-labelledby="lr-moved">
          <h3 id="lr-moved">Moved to another class</h3>
          <ul className="cw-topic lr-list">
            {[...moved].sort((a, b) => a.displayName.localeCompare(b.displayName)).map((l) => (
              <li key={l.id} className="cw-row lr-row">
                <span className="lr-face"><Avatar name={l.displayName} size={40} /></span>
                <span className="lr-who">
                  <button type="button" className="title" onClick={() => onOpen?.(l.id)}>{l.displayName}</button>
                  <span className="lr-when">Moved to {l.toName}. Their work is still here.</span>
                </span>
                {waits(l) > 0 && <button type="button" className="cw-note wait" onClick={() => setMarking(pieces.find((x) => theirs(x, l)) ?? null)}>{waits(l)} to mark</button>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {of && sheet?.what === 'langs' && <Languages classId={c.id} learner={of} all={learners} onClose={() => setSheet(null)} />}
      {of && sheet?.what === 'pin' && <PhoneSheet title={`${of.displayName}’s PIN`} onClose={() => setSheet(null)}>
        <p className="lr-pin-big">{pins[of.id] ?? '—'}</p>
        <p className="lr-pin-how">Class code <b>{c.classCode}</b>. They sign in at {link}.</p>
        {pins[of.id] && <SheetRow icon="copyall" label="Copy how to sign in" onClick={() => void copyText(howToJoin(c, of.displayName, pins[of.id])).then((ok) => tell(ok ? 'Copied. Paste it into a message.' : 'We couldn’t copy that. Write the PIN down instead.'))} />}
        <SheetRow icon="lock" label="Give a new PIN…" hint="The old one stops working" disabled={busy === of.id} onClick={() => void reset(of)} />
      </PhoneSheet>}
      {changing?.what === 'name' && <RenameLearner c={c} learner={changing.l} learners={learners} onClose={() => setChanging(null)} />}
      {changing?.what === 'class' && user && <MoveLearner c={c} learner={changing.l} uid={user.uid} onClose={() => setChanging(null)} onMoved={(to, name, pin) => { setMovedTo(to); setJoined([{ id: changing.l.id, name, pin }]); setCopied(false); setChanging(null); }} />}
      {marking && <Suspense fallback={null}><MarkWork c={c} pieces={pieces} answers={answers} start={marking} onClose={() => setMarking(null)} /></Suspense>}
      {edits && (adding || joined.length > 0) && (joined.length ? (
        <Window size="sm" steady title={movedTo ? `${joined[0].name} is in ${movedTo.name}` : joined.length === 1 ? `${joined[0].name} is in the class` : tr(`${joined.length} learners are in the class`)} onClose={close} className="lr-added" actions={<>
          {!movedTo && <button type="button" className="btn" onClick={() => (setJoined([]), setAdding(true))}>Add more</button>}
          <button type="button" className="btn primary" onClick={close}>Done</button>
        </>}>
          <p className="lr-how">They sign in at <b>{link}</b> with their name and {movedTo ? 'this new PIN' : 'their PIN'}.{movedTo && <> Their class code is now <b>{movedTo.classCode}</b>. The old code and PIN don’t work for them any more.</>}</p>
          <div className="inv-ways">
            <button type="button" className="btn" onClick={() => void copyText(joined.map((a) => howToJoin(joinedIn, a.name, a.pin)).join('\n\n')).then((ok) => (setCopied(ok), ok && sentLink(joinedIn)))}><UiIcon name="copyall" size={16} /> {copied ? 'Copied' : 'Copy to send'}</button>
            <button type="button" className="btn" onClick={() => printPins(joinedIn, joined)}><UiIcon name="print" size={16} /> {movedTo ? 'Print their PIN card' : 'Print PIN cards'}</button>
          </div>
          <ul className="lr-pins">{joined.map((a) => <li key={a.name}><span>{a.name}</span><b>{a.pin}</b></li>)}</ul>
        </Window>
      ) : (
        <Window size="sm" steady title={tr('Add learners')} onClose={close} className="lr-adding" note={error ? <span className="error" role="alert">{error}</span> : undefined} actions={<>
          <button type="button" className="btn" disabled={busy === 'add'} onClick={close}>Cancel</button>
          <button type="submit" form="lr-add" className="btn primary" disabled={busy === 'add' || nTyped + nPicked === 0}>{busy === 'add' ? 'Adding…' : tr(typing.split ? 'Add learners' : nTyped + nPicked === 1 ? 'Add 1 learner' : `Add ${nTyped + nPicked || ''} learners`).replace('  ', ' ')}</button>
        </>}>
          <form id="lr-add" className="lr-form" ref={addForm} onSubmit={add}>
            {org && (
              <div className="field lt-org">
                Teachers in {org.name}
                {pickable.length ? (
                  <span className="lt-pick">
                    {pickable.map(([uid, t]) => (
                      <label key={uid} className="lt-pick-o">
                        <input type="checkbox" checked={!!picked[uid]} onChange={(e) => (setError(''), setPicked((x) => ({ ...x, [uid]: e.target.checked })))} />
                        <span>{t.name || t.email}{t.title && <span className="hint"> · {t.title}</span>}</span>
                      </label>
                    ))}
                  </span>
                ) : <span className="hint">Every teacher in {org.name} is in this class.</span>}
                <span className="hint">Each one gets the class code and their PIN in Messages.</span>
              </div>
            )}
            {outsideOk && (
              <label className="field">
                {org ? `Teachers from outside ${org.name}, one name on each line` : 'Type or paste their names, one on each line'}
                <textarea rows={org ? 3 : 8} value={names} onChange={(e) => (setError(''), setNames(e.target.value))} placeholder={'Sofia Rossi\nTariq Aziz'} />
              </label>
            )}
            <span className="hint">{tr('Each learner gets a PIN. They don’t need an email address.')}</span>
          </form>
        </Window>
      ))}
    </div>
  );
}

// What to send one learner so they can get in.
const howToJoin = (c: ClassDoc, name: string, pin: string) => `Hello ${name}. This is how you get into ${c.name}:\n1. Open ${classJoinLink(c.classCode)}\n2. Choose your name: ${name}\n3. Type your PIN: ${pin}`;

// On a phone they are ticked in a sheet, the class's own languages first.
function Languages({ classId, learner, all, onClose }: { classId: string; learner: Learner; all: Learner[]; onClose: () => void }) {
  const langs = learner.langs ?? [], used = [...new Set(all.flatMap((l) => l.langs ?? []))];
  const save = (next: string[]) => void saveLearnerLangs(classId, learner.id, next, all).catch(() => tell('We couldn’t save the languages. Try again.'));
  const flip = (v: string) => save(langs.includes(v) ? langs.filter((x) => x !== v) : [...langs, v]);
  return <PickSheet title={`Languages ${learner.displayName.split(' ')[0]} speaks`} many find options={[...new Set([...used, ...LANGUAGES])].map((v) => ({ v, label: v }))} chosen={langs} onPick={flip} onClose={onClose}
    onOther={(t) => { const v = t.replace(/^./, (x) => x.toUpperCase()); if (!langs.includes(v)) save([...langs, v]); }} foot={tr('Dictionary entries in this class can have a translation in each language. Learners see their own.')} />;
}

// The languages a learner speaks, as chips. Used for translations in dictionary entries.
function LangChips({ classId, learner, all, edits }: { classId: string; learner: Learner; all: Learner[]; edits: boolean }) {
  const langs = learner.langs ?? [];
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  const used = [...new Set(all.flatMap((l) => l.langs ?? []))];
  const save = (next: string[]) => void saveLearnerLangs(classId, learner.id, next, all).catch(() => tell('We couldn’t save the languages. Try again.'));
  const add = (v: string) => {
    const t = v.trim().replace(/^./, (c) => c.toUpperCase());
    if (t && !langs.includes(t)) save([...langs, t]);
    setQ('');
  };
  const options = [...used.filter((u) => !LANGUAGES.includes(u)), ...LANGUAGES].filter((x) => !langs.includes(x) && x.toLowerCase().startsWith(q.trim().toLowerCase()));
  const top = [...used.filter((u) => !langs.includes(u)), ...options.filter((o) => !used.includes(o))].filter((x) => x.toLowerCase().startsWith(q.trim().toLowerCase())).slice(0, 8);
  return (
    <span className="lang-chips" ref={ref}>
      {langs.map((x) => (
        <span key={x} className="lang-chip">
          {x}
          {edits && <button type="button" aria-label={`Remove ${x}`} onClick={() => save(langs.filter((y) => y !== x))}>
            <UiIcon name="close" size={12} />
          </button>}
        </span>
      ))}
      {edits && <button type="button" className={'lang-add' + (langs.length ? '' : ' none')} onClick={() => setOpen((o) => !o)} aria-label={`Add a language for ${learner.displayName}`} title="Add a language they speak">
        {langs.length ? <UiIcon name="plus" size={14} /> : 'Add a language'}
      </button>}
      {open && (
        <span className="lang-pop">
          <input autoFocus value={q} placeholder="Language" onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => (e.key === 'Enter' && (e.preventDefault(), add(top[0] ?? q)), e.key === 'Escape' && setOpen(false))} aria-label="Language" />
          <span className="lang-opts">
            {top.map((o) => (
              <button key={o} type="button" className={used.includes(o) ? 'in-class' : ''} onClick={() => add(o)}>
                {o}
              </button>
            ))}
          </span>
          <span className="hint">{tr('Dictionary entries in this class can have a translation in each language. Learners see their own.')}</span>
        </span>
      )}
    </span>
  );
}
