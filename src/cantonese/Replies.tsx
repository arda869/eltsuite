import { useEffect, useMemo, useRef, useState } from 'react';
import { replyCard } from '../../functions/cantonese/levels.js';
import { bareText, meaningsOf, tidyJyutping } from '../../functions/cantonese/jyutping.js';
import { UiIcon } from '../components/UiIcon';
import { ask } from '../lib/ask';
import { change, replyWords, secondOf, sorry, suggest, wantsReplies, type Back, type Phrase, type Reply, type Settings } from './data';
import { EditWords } from './EditWords';
import { useStudies } from './log';
import { LevelMark, Marked } from './parts';
import { soundOf } from './rowSounds';
import { NOT_PLAYED, usePlayer } from './sound';

// What people say back to a phrase: suggested by AI the first time the phrase is opened or practised, and then the owner's to
// correct, delete or add to. What the owner wrote or changed is never written over (functions/cantonese/replies-core.js).

/** What the learner could say then, ready to be said: a phrase of their own if it is one, or the short turn. */
export function backOf(r: Reply, phrases: Phrase[]): { own: Phrase | null; text: string; jyutping: string; english: string } | null {
  const b = r.back, own = b && phrases.find((x) => ('phrase' in b ? x.id === b.phrase : bareText(x.text) === bareText(b.text)) && !!x.jyutping);
  return own ? { own, text: own.text, jyutping: own.jyutping, english: own.english } : b && !('phrase' in b) ? { own: null, ...b } : null;
}

type Props = { uid: string; p: Phrase; phrases: Phrase[]; settings: Settings };
export function Replies({ uid, p, phrases, settings }: Props) {
  const { hear } = useStudies(), [problem, setProblem] = useState(''), [busy, setBusy] = useState(false), [edit, setEdit] = useState<string | null>(null), asked = useRef('');
  const list = p.replies ?? [], wants = wantsReplies(p);
  const go = (again = false) => { setProblem(''); setBusy(true); suggest({ phrases: [p.id], ...(again ? { again: true as const } : {}) }).catch((e) => { console.error(e); setProblem(sorry(e, 'We couldn’t suggest replies just now. Check your connection and try again.')); }).finally(() => setBusy(false)); };
  useEffect(() => { if (wants && asked.current !== p.text) { asked.current = p.text; go(); } }, [wants, p.text]); // eslint-disable-line react-hooks/exhaustive-deps
  const keep = (replies: Reply[], more: Partial<Phrase> = {}) => change(uid, p.id, { replies, ...more });
  const gone = async (r: Reply) => { if (await ask(`Delete the reply “${r.jyutping}”? You can’t undo this.`, { ok: 'Delete reply' })) { setEdit(null); keep(list.filter((x) => x.id !== r.id), { repliesGone: [...new Set([...(p.repliesGone ?? []), bareText(r.text)])].slice(-30) }).catch((e) => { console.error(e); setProblem('We couldn’t save that just now. Check your connection and try again.'); }); } };
  return (
    <section className="cy-replies" aria-label="What people say back">
      <h2>What people say back</h2>
      {list.length > 0 && <ul>{list.map((r) => (edit === r.id
        ? <li key={r.id}><EditReply r={r} p={p} phrases={phrases} onDone={() => setEdit(null)} onDelete={() => void gone(r)} onSave={(to) => keep(list.map((x) => (x.id === r.id ? to : x)))} /></li>
        : <li key={r.id}><OneReply uid={uid} p={p} r={r} phrases={phrases} settings={settings} /><button type="button" className="cy-link is-icon" aria-label={`Edit the reply “${r.jyutping}”`} onClick={() => setEdit(r.id)}><UiIcon name="edit" size={18} /></button><div className="cy-replyabout"><span>{r.by === 'ai' ? 'From AI' : 'Yours'}</span>{hear.progress[replyCard(p.id, r.id)]?.seen ? <LevelMark of={hear.progress[replyCard(p.id, r.id)]} when /> : null}</div></li>))}</ul>}
      {edit === '' ? <EditReply r={null} p={p} phrases={phrases} onDone={() => setEdit(null)} onSave={(to) => keep([...list, to])} /> : (
        <>
          {problem ? <p className="cy-says is-off is-left" role="alert">{problem} <button type="button" className="cy-link" onClick={() => go(!wants)}>Try again</button></p>
            : busy ? <p className="cy-quiet" role="status">Looking for what people say back…</p>
              : !list.length && !wants ? <p className="cy-quiet">People don’t usually say anything back to this.</p> : null}
          <div className="cy-replydo"><button type="button" className="cy-link" onClick={() => setEdit('')}><UiIcon name="plus" size={18} />Write a reply</button>{!busy && !problem && !wants && list.length < 2 && <button type="button" className="cy-link" onClick={() => go(true)}><UiIcon name="tryAgain" size={18} />Suggest again</button>}</div>
        </>
      )}
    </section>
  );
}

let quiet: (() => void) | null = null;
function OneReply({ uid, p, r, phrases, settings }: Props & { r: Reply }) {
  const player = usePlayer(), [waiting, setWaiting] = useState(false), [problem, setProblem] = useState(''), run = useRef(0), on = waiting || !!player.playing, back = backOf(r, phrases);
  const press = async () => {
    const mine = ++run.current;
    if (on) { player.stop(); setWaiting(false); return; }
    quiet?.(); quiet = () => { run.current++; player.stop(); setWaiting(false); };
    setProblem(''); setWaiting(true);
    try { const sound = await soundOf(uid, replyWords(p, r), secondOf(settings)); if (run.current === mine) player.play([{ who: 'voice', sound, from: 0, to: sound.secs }]); }
    catch (e) { if (run.current === mine) setProblem(sorry(e, 'We couldn’t play that just now. Check your connection and try again.')); }
    if (run.current === mine) setWaiting(false);
  };
  return (
    <>
      <button type="button" className={'cy-play' + (waiting ? ' is-waiting' : on ? ' on' : '')} aria-label={`${on ? 'Stop' : 'Play'} the reply “${r.jyutping}”`} onClick={() => void press()}><UiIcon name={on && !waiting ? 'pause' : 'play'} size={20} /></button>
      <div className="cy-replywords">
        <span className="cy-itext"><Marked jyutping={r.jyutping} /><small lang="yue-Hant-HK">{r.text}</small></span>
        <span>{r.english}</span>
        {r.when && <small>{r.when}</small>}
        {back && <small>You could then say <b>{back.jyutping}</b> ({meaningsOf(back.english).first}).</small>}
        {(problem || player.failed) && <small role="alert">{problem || NOT_PLAYED}</small>}
      </div>
    </>
  );
}

const newId = () => 'h' + crypto.randomUUID().replace(/-/g, '').slice(0, 10);
function EditReply({ r, p, phrases, onDone, onDelete, onSave }: { r: Reply | null; p: Phrase; phrases: Phrase[]; onDone: () => void; onDelete?: () => void; onSave: (r: Reply) => Promise<void> }) {
  const [when, setWhen] = useState(r?.when ?? ''), now = r ? backOf(r, phrases) : null, [back, setBack] = useState(now?.own ? now.own.id : now ? 'short' : '');
  const own = useMemo(() => phrases.filter((x) => x.id !== p.id && x.jyutping && x.english).map((x) => ({ id: x.id, name: `${meaningsOf(x.english).first} (${x.jyutping})` })).sort((a, b) => a.name.localeCompare(b.name)), [phrases, p.id]);
  return (
    <EditWords start={{ text: r?.text ?? '', jyutping: r?.jyutping ?? '', english: r?.english ?? '' }} whole onDone={onDone}
      more={onDelete && <button type="button" className="cy-link is-off" onClick={onDelete}><UiIcon name="trash" size={18} />Delete</button>}
      onSave={(to) => onSave({ id: r?.id ?? newId(), text: to.text.trim(), jyutping: tidyJyutping(to.jyutping), english: to.english.trim(), when: when.replace(/\s+/g, ' ').trim().slice(0, 160), by: 'hand', back: !back ? null : back === 'short' ? (r!.back as Back) : { phrase: back } })}>
      <label><span>When people say it</span><input value={when} maxLength={160} onChange={(e) => setWhen(e.target.value)} /></label>
      <label><span>What you could say then</span><select value={back} onChange={(e) => setBack(e.target.value)}><option value="">Nothing. It can end there.</option>{now && !now.own && <option value="short">{meaningsOf(now.english).first} ({now.jyutping})</option>}{own.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
    </EditWords>
  );
}
