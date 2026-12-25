import { Window } from '../components/Window';
import { lazy, Suspense, useState } from 'react';
import { NSelect } from '../components/Select';
import { AiLive } from '../ai/live/AiLive';
import { liveCallable, useLiveAi, wasStopped } from '../ai/live/run';
import { suiteWork } from '../ai/live/words';
import { AiButton } from '../components/AiMark';
import { searchPictures, type WebPic } from '../lib/commons';
import { imageToData, type Card, type FlashConfig } from '../lib/flash';
import { draftsFromAi, fillable, fillDrafts, type CardDraft } from './drafts';
import './modes.css';

// “Ask AI” and “Fill with AI” (board 19). Each sends a short request, or the words on the teacher's
// cards, to the flashcard drafts job, then opens the same check as cards made from a lesson
// (DraftReview.tsx). Nothing is added to a set until the teacher ticks it there. The cost is on the
// button that spends it.

const DraftReview = lazy(() => import('./DraftReview'));

type Drafted = { expression: string; meaning: string; example: string; picture: string };
type Filled = { id: string; chunk: string; meaning: string; example: string; picture: string };
type Ask = { action: 'ask'; request: string; level: string; count: number };
type Fill = { action: 'fill'; level: string; want: string[]; cards: { id: string; expression: string; meaning: string; example: string }[] };
const drafts = liveCallable<Ask | Fill, { cards: (Drafted | Filled)[] }>('flashcardDrafts', { timeout: 120000 });

export const LEVELS = ['Pre-A1', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
export const said = (e: unknown, fallback: string) => {
  const m = e instanceof Error ? e.message : '';
  return m && !/^internal$/i.test(m) ? m : fallback;
};

function Level({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label className="ai-f">Level
      <NSelect className="fs-in" value={value} onChange={(e) => onChange(e.target.value)}>
        {LEVELS.map((l) => <option key={l}>{l}</option>)}
      </NSelect>
    </label>
  );
}

// Free pictures for a card, found with the words AI suggested. The search runs when the teacher asks
// for it; a picture is on the card only once they choose it, and its credit goes with it. The chosen
// picture is copied into the card, so learners who study it never fetch anything from Wikimedia.
function PicturePick({ d, change }: { d: CardDraft; change: (patch: Partial<CardDraft>) => void }) {
  const [pics, setPics] = useState<WebPic[] | null>(null);
  const [state, setState] = useState<'' | 'busy' | 'error' | 'taking' | 'lost'>('');
  if (!d.find || d.picture) return null;
  const take = async (p: WebPic) => {
    setState('taking');
    try {
      const r = await fetch(p.thumb);
      if (!r.ok) throw new Error('picture');
      change({ picture: await imageToData(await r.blob(), 560), credit: p.credit });
      setState('');
    } catch {
      setState('lost');
    }
  };
  const find = async () => {
    setState('busy');
    try {
      setPics((await searchPictures(d.find!, 1, 'photograph')).slice(0, 4));
      setState('');
    } catch {
      setState('error');
    }
  };
  return (
    <div className="dr-pics" role="group" aria-label={`Pictures for ${d.expression}`}>
      {!pics && <button type="button" className="btn small-btn" disabled={state === 'busy'} onClick={() => void find()}>{state === 'busy' ? 'Looking…' : `Find a picture: “${d.find}”`}</button>}
      {state === 'error' && <span className="hint" role="alert">We couldn’t search for pictures just now. Try again.</span>}
      {pics && !pics.length && <span className="hint">No free picture found for “{d.find}”. You can add your own on the card.</span>}
      {pics?.map((p) => (
        <button key={p.id} type="button" className="dr-pic-c" aria-label={`Use this picture: ${p.title}`} disabled={state === 'taking'} onClick={() => void take(p)}>
          <img src={p.thumb} alt="" loading="lazy" />
        </button>
      ))}
      {state === 'lost' && <span className="hint" role="alert">We couldn’t fetch that picture. Try another one.</span>}
      {!!pics?.length && <span className="hint">{state === 'taking' ? 'Adding the picture…' : 'From Wikimedia Commons. Choose one to add it; its credit is kept with the card.'}</span>}
    </div>
  );
}
const pictures = (d: CardDraft, change: (patch: Partial<CardDraft>) => void) => <PicturePick d={d} change={change} />;

// Ask AI: a short request becomes drafts to check. Inside a set (`setId`) the kept cards go into it.
export function AskAi({ setId, onClose, onOpenSet }: { setId?: string; onClose: () => void; onOpenSet?: (id: string) => void }) {
  const [request, setRequest] = useState('');
  const [level, setLevel] = useState('B1');
  const [count, setCount] = useState(12);
  const live = useLiveAi();
  const [working, setBusy] = useState(false), busy = working || live.showing;
  const [error, setError] = useState('');
  const [got, setGot] = useState<CardDraft[] | null>(null);

  async function run() {
    if (!request.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      const r = await live.run(drafts, { action: 'ask', request: request.trim(), level, count });
      setGot(draftsFromAi(r.data.cards as Drafted[]));
    } catch (e) {
      if (!wasStopped(e)) setError(said(e, 'We couldn’t draft the cards just now. Try again in a moment. Your set hasn’t changed.'));
    } finally {
      setBusy(false);
    }
  }

  if (got && !live.showing) {
    return (
      <Suspense fallback={null}>
        <DraftReview heading="Check the cards AI drafted" from="ai" drafts={got} setId={setId} defaultName={request.trim().slice(0, 60) || 'New flashcards'} extra={pictures} onClose={onClose} onOpenSet={onOpenSet}
          intro={<p className="hint">Tick each card you want to keep. Change any words first. Cards you don’t tick aren’t added.</p>} />
      </Suspense>
    );
  }
  return (
    <Window steady title="Make cards with AI" size="sm" className="ai-cards" onClose={onClose} onSubmit={() => void run()}
      actions={<>
        <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <AiButton type="submit" className="btn primary" credits={1} working={busy} disabled={busy || request.trim().length < 3}>Make the cards</AiButton>
      </>}
    >
      {busy && <AiLive live={live} {...suiteWork.flashcards} className="is-small" />}
      <div className="ai-live-form" hidden={busy}>
      <p className="hint">Say what the cards are for. AI writes phrases, not single words: words that go together, set phrases and sentence starters, each with a meaning and an example. You check every card before it’s added.</p>
        <label className="ai-f ai-f-wide">What should the cards teach?
          <textarea className="fs-in" rows={3} maxLength={300} value={request} placeholder="Travel phrases for a weekend away, with examples" onChange={(e) => setRequest(e.target.value)} autoFocus />
        </label>
        <div className="ai-row">
          <Level value={level} onChange={setLevel} />
          <label className="ai-f">How many cards
            <NSelect className="fs-in" value={count} onChange={(e) => setCount(Number(e.target.value))}>
              {[8, 12, 16, 24].map((n) => <option key={n} value={n}>{n}</option>)}
            </NSelect>
          </label>
        </div>
        <p className="hint">Only your request, the level and the number are sent. Nothing about your classes or learners.</p>
        {error && <p className="error" role="alert">{error}</p>}
      </div>
    </Window>
  );
}

const WANT: { k: 'meaning' | 'example' | 'picture'; label: string }[] = [
  { k: 'meaning', label: 'Meanings' },
  { k: 'example', label: 'Example sentences' },
  { k: 'picture', label: 'Pictures from Wikimedia Commons' },
];

// Meanings and examples for the cards that lack them, shown lightly on the list for the teacher to take or
// leave (CardList.tsx). The same job as Fill with AI, one credit for up to thirty cards.
export async function suggestFor(cfg: FlashConfig, cards: Card[], level: string): Promise<Map<string, { meaning?: string; example?: string; find?: string }>> {
  const noExample = cfg.roles?.example === null;
  const r = await drafts({ action: 'fill', level, want: noExample ? ['meaning'] : ['meaning', 'example'], cards: fillable(cfg, cards).filter((c) => !c.meaning || (!noExample && !c.example)) });
  return new Map((r.data.cards as Filled[]).map((c) => [c.id, { meaning: c.meaning?.trim() || undefined, example: c.example?.trim() || undefined, find: c.picture?.trim() || undefined }]));
}

// Fill with AI: meanings, examples and pictures for the cards that lack them, each for the teacher to
// accept. Only the cards' own words are sent.
export function FillAi({ setId, cfg, cards, onClose }: { setId: string; cfg: FlashConfig; cards: Card[]; onClose: () => void }) {
  const noExample = cfg.roles?.example === null;
  const [want, setWant] = useState<Set<string>>(new Set(noExample ? ['meaning', 'picture'] : ['meaning', 'example', 'picture']));
  const [level, setLevel] = useState('B1');
  const live = useLiveAi();
  const [working, setBusy] = useState(false), busy = working || live.showing;
  const [error, setError] = useState('');
  const [got, setGot] = useState<CardDraft[] | null>(null);
  const todo = fillable(cfg, cards);
  const all = fillable(cfg, cards, Infinity).length;

  async function run() {
    if (!todo.length || !want.size || busy) return;
    setBusy(true);
    setError('');
    try {
      const r = await live.run(drafts, { action: 'fill', level, want: [...want], cards: todo });
      setGot(fillDrafts(cfg, cards, r.data.cards as Filled[]));
    } catch (e) {
      if (!wasStopped(e)) setError(said(e, 'We couldn’t get suggestions just now. Try again in a moment. Your set hasn’t changed.'));
    } finally {
      setBusy(false);
    }
  }

  if (got && !live.showing) {
    return (
      <Suspense fallback={null}>
        <DraftReview heading="Check what AI suggests" from="ai" drafts={got} setId={setId} fill={{ cfg, cards }} defaultName="" extra={pictures} onClose={onClose} />
      </Suspense>
    );
  }
  return (
    <Window steady title="Fill with AI" size="sm" className="ai-cards" onClose={onClose} onSubmit={() => void run()}
      actions={<>
        <button type="button" className="btn" onClick={onClose}>{todo.length ? 'Cancel' : 'Close'}</button>
          {!!todo.length && <AiButton type="submit" className="btn primary" credits={1} working={busy} disabled={busy || !want.size}>Suggest for {todo.length} {todo.length === 1 ? 'card' : 'cards'}</AiButton>}
      </>}
    >
      {busy && <AiLive live={live} {...suiteWork.fillCards} className="is-small" />}
      <div className="ai-live-form" hidden={busy}>
      {!todo.length ? (
          <p>Every card with words already has a meaning, an example and a picture. There’s nothing to fill.</p>
        ) : (
          <>
            <p className="hint">AI suggests what your cards are missing. You see each suggestion beside your card and tick the ones to keep. Your own words are never changed.</p>
            <fieldset className="ai-want">
              <legend>Suggest</legend>
              {WANT.filter((w) => !(noExample && w.k === 'example')).map((w) => (
                <label key={w.k} className="check"><input type="checkbox" checked={want.has(w.k)} onChange={(e) => setWant((s) => { const n = new Set(s); if (e.target.checked) n.add(w.k); else n.delete(w.k); return n; })} /> {w.label}</label>
              ))}
            </fieldset>
            <div className="ai-row"><Level value={level} onChange={setLevel} /></div>
            <p className="hint">{all > todo.length ? `${all} cards have something missing. This fills the first ${todo.length}; run it again for the rest.` : `${todo.length === 1 ? 'One card has' : `${todo.length} cards have`} something missing.`} Only those cards’ words and the level are sent.</p>
          </>
        )}
        {error && <p className="error" role="alert">{error}</p>}
      </div>
    </Window>
  );
}
