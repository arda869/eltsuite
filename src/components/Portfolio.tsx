import { MARKING_AGAIN } from '../lib/markingAgain';
import { plural } from '../lib/count';
import './portfolio.css';
import { Link } from 'react-router-dom';
import { Window } from './Window';
import { MoreButton } from './MoreButton';
import {PortfolioInvestigation} from '../linguistics/PortfolioInvestigation';
import { useEffect, useState } from 'react';
import { collection, deleteDoc, doc, onSnapshot, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { classDates, type ClassDoc, type Item } from '../lib/classes';
import type { Learner } from '../lib/learners';
import { itemResult, nowPct, useMyAnswers, type useClassAnswers } from '../lib/reports';
import { currentOrg, levelsFor } from '../lib/admin';
import { UiIcon } from './UiIcon';
import { ask, closeUnlessTyped } from '../lib/ask';
import { PdfPreview } from './PdfPreview';
import { pdfName } from '../lib/pdfMake';

// A portfolio for each learner, on their page in the class: their results over the course, the work they handed
// in, pieces the teacher keeps for them with the skill they show, a level for each skill, and the
// teacher's summary. As a PDF for learners, parents or the organisation.

export const SKILLS = ['Speaking', 'Listening', 'Reading', 'Writing', 'Grammar', 'Vocabulary', 'Pronunciation'];
type Piece = { id: string; kind: 'piece'; learnerId: string; title: string; note: string; skill: string; at: number; by: string; itemId?: string };
type Profile = { kind: 'profile'; learnerId: string; summary?: string; skills?: Record<string, string> };
type FileRec = { id: string; learnerId: string; name: string; type: string; size: number; at: number };

const col = (classId: string) => collection(db, 'classes', classId, 'portfolio');
const when = (ms: number) => (ms ? new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Portfolio on a learner's page (Learners, then the learner).
export function LearnerPortfolioPage({ c, learner, items }: { c: ClassDoc; learner: Learner; items: Item[] }) {
  const { user } = useAuth();
  const answers = useMyAnswers(c.id, learner.authUid, true);
  const [docs, setDocs] = useState<(Piece | (Profile & { id: string }))[] | null>(null);
  const [files, setFiles] = useState<FileRec[]>([]);
  useEffect(() => onSnapshot(col(c.id), (s) => setDocs(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Piece, 'id'>) })).filter((d) => d.learnerId === learner.id)), () => setDocs([])), [c.id, learner.id]);
  useEffect(
    () =>
      onSnapshot(
        collection(db, 'classes', c.id, 'files'),
        (s) => setFiles(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FileRec, 'id'>), at: d.data().createdAt?.toMillis?.() ?? 0 })).filter((f) => f.learnerId === learner.id && typeof f.name === 'string' && !('part' in f))),
        () => setFiles([]),
      ),
    [c.id, learner.id],
  );
  // Their summary and skills are filled in once, so the page waits for them.
  if (!user || !docs) return <p className="hint">One moment…</p>;
  const rs = items.map((i) => itemResult(i, answers)).filter((r) => r.pct !== null);
  const avg = rs.length ? Math.round(rs.reduce((s, r) => s + (r.pct ?? 0), 0) / rs.length) : null;
  return <LearnerPortfolio c={c} l={learner} items={items} answers={answers} docs={docs} files={files} me={user.uid} avg={avg} />;
}

function LearnerPortfolio({ c, l, items, answers, docs, files, me, avg }: { c: ClassDoc; l: Learner; items: Item[]; answers: ReturnType<typeof useClassAnswers>; docs: (Piece | (Profile & { id: string }))[]; files: FileRec[]; me: string; avg: number | null }) {
  const pieces = docs.filter((d): d is Piece => d.kind === 'piece').sort((a, b) => b.at - a.at);
  const profile = docs.find((d) => d.kind === 'profile') as (Profile & { id: string }) | undefined;
  const [adding, setAdding] = useState(false);
  const [pdf, setPdf] = useState<{ bytes: Uint8Array; name: string } | null>(null);
  const [busy, setBusy] = useState('');
  const levels = levelsFor(currentOrg()).filter((x) => x !== 'Mixed');
  // Results across the course, in the order they were handed in.
  const results = items
    .map((i) => ({ i, r: itemResult(i, answers) }))
    .filter((x) => x.r.pct !== null)
    .sort((a, b) => (a.r.submittedAt ?? 0) - (b.r.submittedAt ?? 0));
  const old = results.some((x) => x.r.marking); // being marked again
  const done = items.filter((i) => ['submitted', 'marked'].includes(itemResult(i, answers).status)).length;
  // Long answers the teacher marked, with the comment.
  const marked = answers.flatMap((a) =>
    Object.entries(a.marks ?? {}).filter(([id]) => !a.ungradedIds?.includes(id)).map(([, mark]) => mark)
      .filter((m) => m.comment?.trim() || m.score !== null)
      .map((m) => ({ title: items.find((i) => i.id === a.itemId)?.title ?? 'A lesson', comment: m.comment ?? '', score: m.score, at: a.submittedAt ?? 0 })),
  );
  const timeline = [
    ...pieces.map((p) => ({ at: p.at, k: 'piece' as const, p })),
    ...files.map((f) => ({ at: f.at, k: 'file' as const, f })),
    ...marked.map((m) => ({ at: m.at, k: 'mark' as const, m })),
  ].sort((a, b) => b.at - a.at);
  const saveProfile = (p: Partial<Profile>) => void setDoc(doc(col(c.id), 'p_' + l.id), { kind: 'profile', learnerId: l.id, learnerUid: l.authUid, ...p }, { merge: true });
  const makePdf = async () => {
    setBusy('Making the portfolio…');
    try {
      const [{ htmlToPdf }, { brandMark }] = await Promise.all([import('../lib/folderExport'), import('../lib/brand')]);
      const skills = Object.entries(profile?.skills ?? {}).filter(([, v]) => v);
      const html = `<h1>${esc(l.displayName)}</h1><p style="text-align:center;color:#6f6a64">${esc([c.name, c.level, classDates(c)].filter(Boolean).join(' · '))}</p>
        <h2>At a glance</h2><table><tr><th>Average</th><th>Lessons completed</th><th>Work kept</th><th>Handed in</th></tr><tr><td>${avg === null ? '–' : avg + '%'}</td><td>${done} of ${items.length}</td><td>${pieces.length}</td><td>${files.length}</td></tr></table>
        ${skills.length ? `<h2>Skills</h2><table>${skills.map(([s, v]) => `<tr><td>${esc(s)}</td><td>${esc(v)}</td></tr>`).join('')}</table>` : ''}
        ${profile?.summary ? `<h2>From the teacher</h2><p>${esc(profile.summary).replace(/\n/g, '<br>')}</p>` : ''}
        ${results.length ? `<h2>Results</h2><table><tr><th>Lesson</th><th>Score</th><th>Handed in</th></tr>${results.map(({ i, r }) => `<tr><td>${esc(i.title)}</td><td>${r.pct}%${r.first ? `, now ${nowPct(r)}%` : ''}</td><td>${when(r.submittedAt ?? 0)}</td></tr>`).join('')}</table>` : ''}
        ${pieces.length ? `<h2>Work kept</h2>${pieces.map((p) => `<h3>${esc(p.title)}</h3><p style="color:#6f6a64">${esc([p.skill, when(p.at)].filter(Boolean).join(' · '))}</p>${p.note ? `<p>${esc(p.note).replace(/\n/g, '<br>')}</p>` : ''}`).join('')}` : ''}
        ${marked.length ? `<h2>Teacher comments on writing</h2>${marked.map((m) => `<p><b>${esc(m.title)}</b>${m.score !== null ? ` · ${m.score}` : ''}<br>${esc(m.comment)}</p>`).join('')}` : ''}`;
      const bytes = await htmlToPdf(html, await brandMark().catch(() => null), undefined, '');
      setPdf({ bytes, name: pdfName(l.displayName, c.name, 'Portfolio') });
      setBusy('');
    } catch (e) {
      console.error(e);
      setBusy('We couldn’t make the PDF. Try again.');
    }
  };
  const first = l.displayName.split(' ')[0];
  const remove = (p: Piece) => void ask(`Remove “${p.title}” from ${first}’s portfolio? Your note will be deleted, but the work itself won’t. You can’t undo this.`, { ok: 'Remove from the portfolio' }).then((ok) => { if (ok) void deleteDoc(doc(col(c.id), p.id)); });
  const card = (t: (typeof timeline)[number]) => t.k === 'piece'
    ? { kind: t.p.skill || 'Kept', title: t.p.title, note: t.p.note, from: items.find((x) => x.id === t.p.itemId) }
    : t.k === 'file' ? { kind: 'Handed in', title: t.f.name, note: '', from: undefined } : { kind: 'Marked', title: t.m.title, note: t.m.comment, from: undefined };
  return (
    <section className="pfo" aria-label={`${l.displayName}'s portfolio`}>
      <div className="pfo-work">
        <header>
          <h2>{first}’s work</h2>
          <button type="button" className="btn" disabled={!!busy || old} onClick={() => void makePdf()}><UiIcon name="import" size={16} />{busy || (old && MARKING_AGAIN) || 'Download as a PDF'}</button>
          <button type="button" className="btn primary" onClick={() => setAdding(true)}><UiIcon name="plus" size={16} />Add a piece of work</button>
        </header>
        {timeline.length ? <ul>
          {timeline.map((t, n) => { const d = card(t); return (
            <li key={n} className={'k-' + t.k} data-menu-row>
              <small><b>{d.kind}</b>{when(t.at)}</small>
              <h3>{d.from ? <Link to={`/class/${c.id}/lesson/${d.from.id}`}>{d.title}</Link> : d.title}</h3>
              {d.note && <p>{d.note}</p>}
              {t.k === 'mark' && t.m.score !== null && <span className="pfo-score">{t.m.score}</span>}
              {t.k === 'piece' && <MoreButton label={`More for ${d.title}`} items={() => [{ label: 'Remove from the portfolio', icon: 'trash', danger: true, onClick: () => remove(t.p) }]} />}
            </li>); })}
        </ul> : <div className="pfo-none">
          <UiIcon name="notebook" size={28} />
          <p><b>Nothing here yet</b>{first}’s marked writing and files are added automatically. Add anything else you want to remember, like a talk or a first long text.</p>
        </div>}
      </div>
      <aside>
        <section>
          <h2>{first}’s level now</h2>
          {SKILLS.map((s) => { const at = levels.indexOf(profile?.skills?.[s] ?? ''); return (
            <div key={s} className="pfo-skill" role="radiogroup" aria-label={`${s} level`}>
              <span>{s}</span>
              <span className="pfo-steps">{levels.map((x, n) => <button type="button" key={x} role="radio" aria-checked={n === at} aria-label={x} title={x} className={n <= at ? 'on' : ''} onClick={() => saveProfile({ skills: { ...(profile?.skills ?? {}), [s]: n === at ? '' : x } })} />)}</span>
              <b>{at < 0 ? <i>Not set</i> : levels[at]}</b>
            </div>); })}
        </section>
        <section>
          <h2>In your words</h2>
          <textarea aria-label={`How ${first} is doing, what has improved and what to work on next.`} defaultValue={profile?.summary ?? ''} placeholder={`How is ${first} doing? What has improved? What should they practise next?`} onBlur={(e) => e.target.value !== (profile?.summary ?? '') && saveProfile({ summary: e.target.value })} />
        </section>
        <section>
          <h2>Results{old ? <span>{MARKING_AGAIN}</span> : avg !== null && <span>{avg}% on average</span>}</h2>
          {results.length ? results.slice(-6).map(({ i, r }) => <div key={i.id} className="pfo-result"><span>{i.title}</span>{r.marking ? <b>{MARKING_AGAIN}</b> : <><i aria-hidden="true"><s style={{ width: `${nowPct(r)}%` }} /></i><b>{r.pct}%{r.first && `, now ${nowPct(r)}%`}</b></>}</div>)
            : <p>Nothing marked yet. Results will appear here as {first} finishes lessons.</p>}
          {results.length > 0 && <small>{done} of {items.length} lessons finished</small>}
        </section>
        <PortfolioInvestigation key={l.id} classId={c.id} pieces={pieces}/>
      </aside>
      {adding && <AddPiece first={first} works={items.map((i) => ({ i, r: itemResult(i, answers) })).filter((x) => x.r.tasksDone > 0).sort((a, b) => (b.r.submittedAt ?? 0) - (a.r.submittedAt ?? 0))} onClose={() => setAdding(false)} onSave={(p) => void setDoc(doc(col(c.id)), { kind: 'piece', learnerId: l.id, learnerUid: l.authUid, by: me, at: Date.now(), createdAt: serverTimestamp(), ...p }).then(() => setAdding(false))} />}
      {pdf && <PdfPreview bytes={pdf.bytes} name={pdf.name} onClose={() => setPdf(null)} />}
    </section>
  );
}

function AddPiece({ first, works, onClose, onSave }: { first: string; works: { i: Item; r: ReturnType<typeof itemResult> }[]; onClose: () => void; onSave: (p: { title: string; note: string; skill: string; itemId?: string }) => void }) {
  const [from, setFrom] = useState<Item | null>(null);
  const [other, setOther] = useState(!works.length);
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [skill, setSkill] = useState('');
  return (
    <Window title="Add a piece of work" sub={`To ${first}’s portfolio`} label="Add a piece of work" size="md" steady className="pfo-add" onClose={() => void closeUnlessTyped(!!note.trim(), onClose)}
      actions={<>
        <button type="button" className="btn" onClick={onClose}>Cancel</button>
        <button type="button" className="btn primary" disabled={!title.trim()} onClick={() => onSave({ title: title.trim(), note: note.trim(), skill, ...(from ? { itemId: from.id } : {}) })}>Add it</button>
      </>}>
      {works.length > 0 && <div role="radiogroup" aria-label={`${first}’s work`} className="pfo-pick">
        {works.map(({ i, r }) => <button type="button" key={i.id} role="radio" aria-checked={from?.id === i.id} onClick={() => { setFrom(i); setOther(false); setTitle(i.title); }}>
          <span><b>{i.title}</b><small>{r.submittedAt ? `Handed in ${when(r.submittedAt)}` : `${plural(r.tasksDone, 'task')} done`}</small></span>
          {r.pct !== null && !r.marking && <em>{nowPct(r)}%</em>}
        </button>)}
        <button type="button" role="radio" aria-checked={other} onClick={() => { setFrom(null); setOther(true); setTitle(''); }}><span><b>Something else</b><small>A talk, a project, or work on paper</small></span></button>
      </div>}
      {other && <label className="field"><span>What is it?</span><input aria-label="Title" autoFocus={!!works.length} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="For example: A talk about my city" maxLength={100} /></label>}
      {(from || other) && <>
        <div className="field"><span className="wn-field-label">What does it show?</span>
          <div className="pfo-chips" role="radiogroup" aria-label="Skill">{SKILLS.map((s) => <button type="button" key={s} role="radio" aria-checked={skill === s} onClick={() => setSkill(skill === s ? '' : s)}>{s}</button>)}</div>
        </div>
        <label className="field"><span>Your note</span><textarea aria-label="What the work shows and what to practise next." value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder="What went well and what to practise next." /></label>
      </>}
    </Window>
  );
}

// For a learner: their own portfolio entries (read only).
export function useMyPortfolio(classId: string, uid?: string) {
  const [list, setList] = useState<Piece[]>([]);
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(query(col(classId), where('learnerUid', '==', uid)), (s) => setList(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Piece, 'id'>) })).filter((p) => p.kind === 'piece')), () => setList([]));
  }, [classId, uid]);
  return list;
}
