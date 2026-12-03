import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { ACTIVITY_LABELS, plainText, type ActivityConfig } from './model';
import type { ActivityState } from './state';

type Room = { id: string; name: string; config: ActivityConfig; state: ActivityState };
type Verdict = 'Open answer' | 'Correct' | 'Incorrect';
type Evidence = { prompt: string; answer: string; verdict?: Verdict };
type Observation = Evidence & { person: string; room: string; startedAt: number; at: number };

function evidence({config: c, state: s}: Room, uid: string): Evidence[] {
  const title = (id: string) => {
    const item = c.items.find(i => i.id === id);
    return item?.title || plainText(item?.content) || item?.picture?.alt || id;
  };
  const name = (id: string) => s.people.find(p => p.id === id)?.name ?? 'Classmate';
  const result: Evidence[] = [];
  const add = (prompt: string, answer: string, verdict?: Verdict) => result.push({prompt, answer, verdict});
  const order = (ids: string[]) => ids.map(title).join(' → ');
  switch (c.kind) {
    case 'board': {
      const square = s.positions[uid] ?? 0;
      add('Board position', `Square ${square + 1} · ${c.items[square]?.title || 'Start'}`);
      break;
    }
    case 'bingo':
      for (const id of s.marked[uid] ?? []) add('Marked square', title(id), s.called.includes(id) ? 'Correct' : 'Incorrect');
      if (s.claims[uid]) add('Bingo claim', `${s.claims[uid].lines} completed lines`, s.claims[uid].valid ? 'Correct' : 'Incorrect');
      break;
    case 'strips': case 'ranking': case 'dominoes':
      add(s.lines?.[uid] ? 'Your sequence' : 'Group order', order(s.lines?.[uid] ?? s.line ?? s.order),
        s.checked && s.correct !== null ? (s.correct ? 'Correct' : 'Incorrect') : undefined);
      if (c.kind === 'ranking') add('Agreement', s.agreed.includes(uid) ? 'Agreed' : 'Still discussing');
      if (s.hands?.[uid]) add('Remaining tiles', String(s.hands[uid].length));
      break;
    case 'memory':
      for (const [id, winner] of Object.entries(s.won)) if (winner === uid) {
        const item = c.items.find(i => i.id === id);
        add('Matched pair', [title(id), item?.match || item?.matchPicture?.alt].filter(Boolean).join(' · '), 'Correct');
      }
      if (s.faceUp.length === 2 && s.people[s.turn]?.id === uid) {
        const faces = s.faceUp.map(id => s.deckMap?.[id]);
        if (faces.every(Boolean)) add('Turned cards', faces.map(f => f!.side === 'a' ? title(f!.itemId) : c.items.find(i => i.id === f!.itemId)?.match || title(f!.itemId)).join(' · '), faces[0]!.itemId === faces[1]!.itemId ? 'Correct' : 'Incorrect');
      }
      break;
    case 'cue':
      for (const id of s.assignments[uid] ?? []) add('Assigned card', title(id));
      break;
    case 'survey': case 'findSomeone': case 'guessChart':
      for (const [id,value] of Object.entries(s.answers[uid] ?? {})) {
        const answer = c.kind === 'findSomeone' ? [name(value),s.details[uid]?.[id]].filter(Boolean).join(' · ') : value;
        if (value) add(title(id), answer, 'Open answer');
      }
      if (c.kind === 'guessChart') for (const [id, guess] of Object.entries(s.details[uid] ?? {})) {
        const partner = s.assignments[uid]?.[0];
        add(partner && s.answers[partner]?.[id] || 'Partner’s answer',title(guess),guess === id ? 'Correct' : 'Incorrect');
      }
      if (s.summaries?.[uid]) add('Summary', s.summaries[uid], 'Open answer');
      break;
    case 'spot':
      for (const id of s.found[uid] ?? []) add('Marked difference', c.settings.differences?.find(d => d.id === id)?.label || 'Difference found', 'Correct');
      break;
    case 'opinion':
      if (s.opinions[uid]) add(c.items[0]?.title || 'Position', [s.opinions[uid].value + '%',s.opinions[uid].reason].filter(Boolean).join(' · '), 'Open answer');
      break;
    case 'taboo':
      add('Score', String(s.scores[uid] ?? s.scores[s.people.find(p => p.id === uid)?.teamId ?? ''] ?? 0));
      if (s.people[s.turn]?.id === uid && c.items[s.cardIndex]) add('Describing', c.items[s.cardIndex].title);
      break;
    case 'speaking': add('Speaking task', c.instruction || 'Timed speaking'); break;
  }
  const last = s.lastAttempt?.[uid];
  if (last) add(last.prompt,last.answer,last.correct === undefined ? undefined : last.correct ? 'Correct' : 'Incorrect');
  return result;
}

export function ActivityProgress({classId, taskId, activityId, allowed}: {classId: string; taskId: string; activityId: string; allowed?: string[]}) {
  const [rooms,setRooms] = useState<Room[]>([]);
  const [notes,setNotes] = useState<Observation[]>([]);
  const [error,setError] = useState('');
  const [selected,setSelected] = useState('');
  const [person,setPerson] = useState('');
  const runId = taskId + '_' + activityId;
  useEffect(() => {
    const run = doc(db,'classes',classId,'activities',runId);
    const failed = () => setError('Activity results could not be loaded.');
    const stopRooms = onSnapshot(collection(run,'rooms'), snap => setRooms(snap.docs.map(d => ({...d.data(),id:d.id} as Room))),failed);
    const stopNotes = onSnapshot(collection(run,'observations'), snap => setNotes(snap.docs.map(d => d.data() as Observation)),failed);
    return () => { stopRooms(); stopNotes(); };
  },[classId,runId]);
  const visible = rooms.filter(r => r.state.people.some(p => !allowed || allowed.includes(p.id)));
  const room = visible.find(r => r.id === selected) ?? visible[0];
  const people = room?.state.people.filter(p => !allowed || allowed.includes(p.id)) ?? [];
  const learner = people.find(p => p.id === person) ?? people[0];
  if (!room || !learner) return <p className="hint">{error || 'Start the activity to see learner progress here.'}</p>;
  const startedAt = room.state.runStartedAt ?? room.state.startedAt;
  const rows = evidence(room,learner.id);
  const recorded = notes.filter(n => n.room === room.id && n.startedAt === startedAt && n.person === learner.id).sort((a,b) => a.at-b.at);
  return <section className="ca-progress" aria-label="Activity progress">
    <h3>{ACTIVITY_LABELS[room.config.kind]}</h3>
    {visible.length > 1 && <label>Group<select value={room.id} onChange={e=>setSelected(e.target.value)}>{visible.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>}
    <label>Learner<select value={learner.id} onChange={e=>setPerson(e.target.value)}>{people.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
    {error && <p role="alert">{error}</p>}
    <ul>{[...rows,...recorded].map((row,i)=><li key={i}><small>{row.prompt}</small><span>{row.answer}</span>{row.verdict && <b data-verdict={row.verdict}>{row.verdict}</b>}</li>)}</ul>
    {!rows.length && !recorded.length && <p className="hint">No response yet.</p>}
    {startedAt != null && <SpokenAnswer key={[room.id,startedAt,learner.id].join(':')} save={async (id, entry) => {
      await setDoc(doc(db,'classes',classId,'activities',runId,'observations',id), {...entry,room:room.id,person:learner.id,startedAt});
    }} />}
  </section>;
}

function SpokenAnswer({save}: {save: (id:string, entry: Evidence & {at:number})=>Promise<void>}) {
  const [open,setOpen]=useState(false), [answer,setAnswer]=useState(''), [prompt,setPrompt]=useState('');
  const [verdict,setVerdict]=useState<Verdict>('Open answer'), [busy,setBusy]=useState(false), [error,setError]=useState('');
  const [id,setId]=useState(()=>crypto.randomUUID());
  if (!open) return <button type="button" className="btn small-btn" onClick={()=>setOpen(true)}>Record a spoken answer</button>;
  return <form onSubmit={async e=>{
    e.preventDefault(); if (busy || !answer.trim()) return;
    setBusy(true); setError('');
    try { await save(id,{prompt:prompt.trim() || 'Spoken answer',answer:answer.trim(),verdict,at:Date.now()}); setId(crypto.randomUUID()); setOpen(false); setAnswer(''); setPrompt(''); setVerdict('Open answer'); }
    catch {setError('Could not save this answer. Try again.');}
    finally {setBusy(false);}
  }}><label>Prompt (optional)<input maxLength={200} value={prompt} onChange={e=>setPrompt(e.target.value)}/></label>
    <label>Spoken answer<textarea required maxLength={1000} value={answer} onChange={e=>setAnswer(e.target.value)}/></label>
    <label>Assessment<select value={verdict} onChange={e=>setVerdict(e.target.value as Verdict)}>{['Open answer','Correct','Incorrect'].map(v=><option key={v}>{v}</option>)}</select></label>
    {error && <p role="alert">{error}</p>}<button className="btn primary" disabled={busy || !answer.trim()}>Save answer</button> <button type="button" className="btn" disabled={busy} onClick={()=>setOpen(false)}>Cancel</button></form>;
}
