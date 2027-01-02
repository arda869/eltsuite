import { saidOr } from '../lib/saidOr';
// Ideas from the Resource Hub, inside a communicative task (tracker 4.03, board 21 C): a drawer that lists
// the Hub's activities of the same kind, at the class's level first. Use this fills the activity; Adapt for my
// class asks for a version that suits the class (one AI credit, shown before it runs), and the teacher keeps
// only the changes they want. The lesson stays open throughout.
import { useWeekOn } from '../ai/week';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { JSONContent } from '@tiptap/react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAiPilot } from '../ai/pilot';
import { AiButton, AiMark } from '../components/AiMark';
import { UiIcon } from '../components/UiIcon';
import { levelsCovered } from '../resourceHub/hubSearch';
import { adaptedSections, editionChanges, levelChangeSuggested, requestEditionAdaptation, type AdaptReviewValue } from '../resourceHub/hubAdapt';
import { AiLive } from '../ai/live/AiLive';
import { useLiveAi, wasStopped } from '../ai/live/run';
import { suiteWork } from '../ai/live/words';
import { HubAdaptReview } from '../resourceHub/HubAdaptReview';
import { findActivityNode } from '../../functions/ai/hub-adapt.js';
import { cardWords, ideaFitsLevel, ideaPreview, ideaReplaces, type HubIdea } from './hubIdeasCore';
import { ACTIVITY_LABELS, type ActivityKind } from './model';
import { itemWord } from './summary';
import './hubIdeas.css';

type ClassFacts = { id: string; name: string; level: string };
/** The quiet button in the activity's header. Hidden when the Hub has nothing of this kind. */
export function HubIdeasButton({ count, onOpen, buttonRef }: { count: number; onOpen: () => void; buttonRef?: React.Ref<HTMLButtonElement> }) {
  if (!count) return null;
  return <button ref={buttonRef} type="button" className="ca-hub-ideas" aria-haspopup="dialog" onClick={onOpen}><UiIcon name="bookmark" size={14} />Ideas from the Resource Hub<span className="ca-hub-ideas-n">{count}</span></button>;
}

export function HubIdeasDrawer({ kind, ideas, own = 0, classId, lessonId, onUse, onClose }: { kind: ActivityKind; ideas: HubIdea[]; /** How many items the teacher has written already. */ own?: number; classId: string; lessonId?: string; onUse: (idea: HubIdea, node: JSONContent, adapted: boolean) => void; onClose: () => void }) {
  const aiEnabled = useAiPilot();
  const [cls, setCls] = useState<ClassFacts | null>(null);
  const [levelOn, setLevelOn] = useState<boolean | null>(null);
  const [picked, setPicked] = useState('');
  const [preview, setPreview] = useState('');
  const [adapting, setAdapting] = useState<HubIdea | null>(null);
  const [busy, setBusy] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const label = ACTIVITY_LABELS[kind];

  // The class gives the level to start with, and Adapt for my class needs it. A lesson outside a class has neither.
  useEffect(() => {
    if (!/^[\w-]{1,128}$/.test(classId)) return;
    let live = true;
    getDoc(doc(db, 'classes', classId)).then(snap => { if (live && snap.exists()) setCls({ id: classId, name: String(snap.get('name') ?? ''), level: String(snap.get('level') ?? '') }); }).catch(() => {});
    return () => { live = false; };
  }, [classId]);
  useEffect(() => {
    panel.current?.querySelector<HTMLElement>('.hub-ideas-close')?.focus();
    const key = (event: KeyboardEvent) => {
      // The drawer is modal: Tab goes round inside it, never to the lesson behind.
      if (event.key === 'Tab' && panel.current) {
        const all = Array.from(panel.current.querySelectorAll<HTMLElement>('button:not(:disabled), textarea:not(:disabled), input:not(:disabled), [tabindex="0"]'));
        if (!all.length) return;
        const at = all.indexOf(document.activeElement as HTMLElement);
        if (event.shiftKey && at <= 0) { event.preventDefault(); all[all.length - 1].focus(); }
        else if (!event.shiftKey && (at === -1 || at === all.length - 1)) { event.preventDefault(); all[0].focus(); }
        return;
      }
      if (event.key !== 'Escape' || busy) return; event.stopPropagation(); if (adapting) setAdapting(null); else onClose();
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [adapting, busy, onClose]);

  const level = levelsCovered(cls?.level ?? '')[0] ?? '';
  const atLevel = level ? ideas.filter(idea => ideaFitsLevel(idea, cls?.level ?? '')) : ideas;
  const filtered = levelOn ?? (!!level && atLevel.length > 0);
  const shown = filtered ? atLevel : [...atLevel, ...ideas.filter(idea => !atLevel.includes(idea))];
  const open = shown.find(idea => idea.key === picked) ?? shown[0];
  const canAdapt = aiEnabled && !!cls;
  // A board, a story in strips or a maze works as a set, so the Hub's takes the place of the teacher's own.
  const replaces = ideaReplaces(kind) && own > 0;

  return createPortal(<div className="hub-ideas-back" role="presentation" onMouseDown={event => event.target === event.currentTarget && !busy && onClose()}>
    <aside ref={panel} className="hub-ideas" role="dialog" aria-modal="true" aria-labelledby="hub-ideas-title">
      <header className="hub-ideas-head"><h2 id="hub-ideas-title">{label} · from the Hub</h2><button type="button" className="btn small-btn icon-only hub-ideas-close" aria-label="Close" onClick={onClose} disabled={busy}>×</button></header>
      {adapting && cls ? <AdaptIdea idea={adapting} cls={cls} lessonId={lessonId} busy={busy} setBusy={setBusy} onBack={() => setAdapting(null)} onUse={node => onUse(adapting, node, true)} /> : <>
        <div className="hub-ideas-filters">
          {level && <button type="button" className="hub-ideas-chip" aria-pressed={filtered} onClick={() => setLevelOn(!filtered)} title={filtered ? `Showing ${level} first. Press to see every level.` : `Show ${level} only`}>{level}</button>}
          <span className="hint">{shown.length === 1 ? '1 activity' : `${shown.length} activities`}{filtered && level ? ` at ${level}` : ''}</span>
        </div>
        {shown.length ? <ul className="hub-ideas-list">{shown.map(idea => {
          const on = idea.key === open?.key;
          return <li key={idea.key} className={on ? 'on' : ''}>
            <button type="button" className="hub-idea-pick" aria-expanded={on} onClick={() => setPicked(idea.key)}>
              <span className="hub-idea-top"><b>{idea.title}</b><span className="hub-idea-chips">{idea.level && <span>{idea.level}</span>}{idea.minutes > 0 && <span>{idea.minutes} min</span>}</span></span>
              <span className="hub-idea-preview">{ideaPreview(idea)}</span>
            </button>
            {on && <div className="hub-idea-actions">
              <button type="button" className="btn primary small-btn" onClick={() => onUse(idea, idea.node, false)}>{replaces ? 'Replace mine with this' : 'Use this'}</button>
              {canAdapt && idea.sections && <button type="button" className="btn small-btn" onClick={() => setAdapting(idea)}><AiMark size={14} />Adapt for my class</button>}
              <button type="button" className="btn small-btn" aria-expanded={preview === idea.key} onClick={() => setPreview(preview === idea.key ? '' : idea.key)}>{preview === idea.key ? 'Hide preview' : 'Preview'}</button>
            </div>}
            {on && preview === idea.key && <IdeaPreview kind={kind} node={idea.node} />}
          </li>;
        })}</ul> : <p className="hint hub-ideas-empty">Nothing at {level} yet. Press {level} to see every level.</p>}
        <p className="hint hub-ideas-foot">{replaces ? `The ${itemWord(kind)} here are a set, so they’ll replace yours. You can edit everything, or undo this.`
          : own > 0 ? `Use this adds these ${itemWord(kind)} before yours. You can edit everything, or undo this.`
            : `Use this adds these ${itemWord(kind)} to your activity. You can edit everything, or undo this.`}</p>
      </>}
    </aside>
  </div>, document.body);
}

/** Every item, as learners will read it, with the instruction and useful language. */
function IdeaPreview({ kind, node }: { kind: ActivityKind; node: JSONContent }) {
  const useful = String(node.attrs?.settings?.useful ?? '').trim();
  return <div className="hub-idea-full">
    {node.attrs?.instruction && <p className="hub-idea-instr">{String(node.attrs.instruction)}</p>}
    <ol>{(node.content ?? []).map((card, n) => <li key={n}><span>{kind === 'findSomeone' ? `… ${cardWords(card)}` : cardWords(card)}</span>{card.attrs?.question ? <small>{String(card.attrs.question)}</small> : null}{Array.isArray(card.attrs?.options) && card.attrs.options.length ? <small>{card.attrs.options.join(' · ')}</small> : null}</li>)}</ol>
    {useful && <p className="hub-idea-useful"><b>Useful language</b> {useful.split(/\n+/).join(' · ')}</p>}
  </div>;
}

/** Adapt for my class, for one activity: what to change, the cost, then the changes to keep. */
function AdaptIdea({ idea, cls, lessonId, busy, setBusy, onBack, onUse }: { idea: HubIdea; cls: ClassFacts; lessonId?: string; busy: boolean; setBusy: (busy: boolean) => void; onBack: () => void; onUse: (node: JSONContent) => void }) {
  const weekOn = useWeekOn();
  const choices = editionChanges(cls.level);
  const [changes, setChanges] = useState<string[]>(() => levelChangeSuggested(idea.level, cls.level) ? ['level'] : []);
  const [instruction, setInstruction] = useState('');
  const [requestId, setRequestId] = useState('');
  const live = useLiveAi();
  const [made, setReview] = useState<AdaptReviewValue | null>(null), review = live.showing ? null : made;
  const [kept, setKept] = useState<Set<string>>(new Set());
  const [error, setError] = useState('');
  const sections = idea.sections ?? [];
  const change = (next: string[], words: string) => { setChanges(next); setInstruction(words); setReview(null); setRequestId(''); setError(''); };
  const suggest = async () => {
    if (busy) return;
    if (!changes.length && !instruction.trim()) { setError('Choose a change or describe what you want to change.'); return; }
    const id = requestId || crypto.randomUUID();
    setRequestId(id); setBusy(true); setError('');
    try {
      const value = await requestEditionAdaptation(live, sections, { classId: cls.id, lessonId, resourceId: idea.activityId, ...(idea.editionId ? { editionId: idea.editionId } : {}), nodeId: idea.nodeId, quickChanges: changes.filter(choice => choices.some(c => c.id === choice)), instruction: instruction.trim(), requestId: id });
      setReview(value); setKept(new Set(value.changes.map(item => item.path)));
    } catch (cause) {
      if (wasStopped(cause)) { setRequestId(''); return; }
      const failure = cause as { message?: string; code?: string };
      setError(saidOr(failure, 'We couldn’t adapt the activity. Your activity is still as it was.'));
      const recoverable = ['functions/unavailable', 'functions/deadline-exceeded', 'functions/internal'].includes(failure.code ?? '') || failure.message?.includes('still being prepared');
      if (!recoverable) setRequestId('');
    } finally { setBusy(false); }
  };
  const use = () => {
    if (!review || !kept.size) { setError('Keep at least one change. To use the activity as it is, go back and choose Use this.'); return; }
    try {
      const node = findActivityNode(adaptedSections(sections, review, kept)[0]?.content, idea.nodeId);
      if (!node) throw new Error('missing');
      onUse(node as JSONContent);
    } catch { setError('This version doesn’t work with the activity any more. Try another version.'); }
  };
  return <div className="hub-ideas-adapt">
    <button type="button" className="btn link small hub-ideas-back-link" onClick={onBack} disabled={busy}><UiIcon name="back" size={14} />All ideas</button>
    <div><span className="eyebrow">Adapt for my class</span><h3>{idea.title}</h3><p className="hint">For {cls.name}{cls.level ? ` · ${cls.level}` : ''}. Only the words change. The {itemWord(idea.node.attrs?.kind as ActivityKind)} and the rules stay the same.</p></div>
    {live.showing ? <AiLive live={live} {...suiteWork.adapt} classId={cls.id} className="is-small" /> : review ? <>
      <p className="hub-ideas-summary">{review.changeSummary || 'Check each change. Untick any you don’t want.'}</p>
      <HubAdaptReview sections={sections} review={review} kept={kept} disabled={busy} onToggle={path => setKept(current => { const next = new Set(current); if (next.has(path)) next.delete(path); else next.add(path); return next; })} />
    </> : <>
      <div className="hub-ideas-changes" role="group" aria-label="What should change?">{choices.map(choice => <button type="button" key={choice.id} aria-pressed={changes.includes(choice.id)} disabled={busy} onClick={() => change(changes.includes(choice.id) ? changes.filter(id => id !== choice.id) : [...changes, choice.id], instruction)}><b>{choice.label}</b><small>{choice.detail}</small></button>)}</div>
      <label className="hub-ideas-field">Your instructions (optional)<textarea rows={3} maxLength={1000} value={instruction} disabled={busy} placeholder="For example: use work situations, and keep every item short." onChange={event => change(changes, event.target.value)} /></label>
    </>}
    {error && <p className="error small" role="alert">{error}</p>}
    <footer className="hub-ideas-adapt-foot">
      {review ? <>
        <button type="button" className="btn small-btn" disabled={busy} onClick={() => { setReview(null); setRequestId(''); }}>Try another version</button>
        <button type="button" className="btn primary small-btn" disabled={busy || !kept.size} onClick={use}>Use the adapted version</button>
      </> : <>
        <span className="hint hub-ideas-cost">{weekOn ? 'You choose which changes to keep.' : 'Uses 1 AI credit. You choose which changes to keep.'}</span>
        <AiButton type="button" credits={1} uses="adapt" className="btn primary small-btn" working={busy || live.showing} disabled={busy || live.showing || (!changes.length && !instruction.trim())} onClick={() => void suggest()}>{busy ? 'Preparing…' : 'Suggest changes'}</AiButton>
      </>}
    </footer>
  </div>;
}
