import { useEffect, useMemo, useState } from 'react';
import { checkAnswers, setAlts, type Card, type FlashConfig } from '../lib/flash';
import { onBackdrop } from '../lib/ask';
import { ambiguous, answersToCheck, partsOf, type ToCheck } from './scoring';

// Sets made before answers were taken whole split a typed answer on “/”, “;”, “,” and “ or ”, so
// “now” counted for “now or never”. Before the new rule applies to such a set, its teacher sees each
// answer that the older rule split and says whether any part on its own is right. Until then the set
// keeps the older rule, so nothing changes for learners without the teacher knowing.

export function AnswerNotice({ set, cfg, cards }: { set: string; cfg: FlashConfig; cards: Card[] }) {
  const list = useMemo(() => answersToCheck(cfg, cards), [cfg, cards]);
  const [open, setOpen] = useState(false);
  if (!list.length) return null;
  return (
    <>
      <div className="fsx-check" role="status">
        <span>
          <strong>{list.length === 1 ? '1 answer has' : `${list.length} answers have`} more than one part</strong>
          <span className="hint">Say whether learners can type one part, like “{list[0].parts[0]}” for “{list[0].text}”. Until you check, any part still counts.</span>
        </span>
        <button type="button" className="btn small-btn" onClick={() => setOpen(true)}>Check the answers</button>
      </div>
      {open && <AnswerCheck set={set} cfg={cfg} cards={cards} list={list} onClose={() => setOpen(false)} />}
    </>
  );
}

function AnswerCheck({ set, cfg, cards, list, onClose }: { set: string; cfg: FlashConfig; cards: Card[]; list: ToCheck[]; onClose: () => void }) {
  const key = (t: ToCheck) => `${t.card}:${t.field}`;
  const [pick, setPick] = useState<Record<string, ToCheck['guess']>>(() => Object.fromEntries(list.map((t) => [key(t), t.guess])));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fieldName = (id: string) => cfg.fields.find((f) => f.id === id)?.name ?? '';
  async function save() {
    setBusy(true);
    setError('');
    try {
      const anyPart = list.filter((t) => pick[key(t)] === 'any').map((t) => {
        const had = cards.find((c) => c.id === t.card)?.alts?.[t.field] ?? [];
        return { card: t.card, field: t.field, alts: [...new Set([...had, ...t.parts])] };
      });
      await checkAnswers(set, anyPart);
      onClose();
    } catch {
      setError('We couldn’t save that just now. Check your connection and try again. Your cards haven’t changed.');
      setBusy(false);
    }
  }
  return (
    <div className="scrim" {...onBackdrop(onClose)}>
      <div className="dialog fsx-checkdlg" role="dialog" aria-modal="true" aria-labelledby="fsx-check-h" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
        <h2 id="fsx-check-h">Check answers with more than one part</h2>
        <p className="hint">From now on, learners type the whole answer on the card. For each answer here, say whether one part on its own is also right. The words on your cards don’t change.</p>
        <ul className="fsx-check-l">
          {list.map((t) => {
            const k = key(t);
            const any = pick[k] === 'any';
            return (
              <li key={k}>
                <span className="fsx-check-t">
                  <strong>{t.text}</strong>
                  <span className="hint">{fieldName(t.field)} · {any ? `Right: ${[t.text, ...t.parts].map((x) => `“${x}”`).join(', ')}` : `Right: “${t.text}”`}</span>
                </span>
                <span className="seg small-seg" role="radiogroup" aria-label={`How learners answer “${t.text}”`}>
                  <button type="button" role="radio" aria-checked={any} className={any ? 'on' : ''} onClick={() => setPick((p) => ({ ...p, [k]: 'any' }))}>Any part is right</button>
                  <button type="button" role="radio" aria-checked={!any} className={!any ? 'on' : ''} onClick={() => setPick((p) => ({ ...p, [k]: 'one' }))}>Only the whole answer</button>
                </span>
              </li>
            );
          })}
        </ul>
        <p className="hint">You can change these later: open a card and edit “Also right”.</p>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="button" className="btn primary" disabled={busy} onClick={() => void save()}>{busy ? 'Saving…' : 'Use these answers'}</button>
        </div>
      </div>
    </div>
  );
}

// Other answers learners can type for one field of a card (“color” beside “colour”), separated by
// |, as for a gap in a lesson. In a set that takes answers whole, an answer with a slash or “or” in it
// offers its parts.
export function AlsoRight({ set, cfg, card, field }: { set: string; cfg: FlashConfig; card: Card; field: string }) {
  const saved = card.alts?.[field] ?? [];
  const [t, setT] = useState(saved.join(' | '));
  useEffect(() => setT(saved.join(' | ')), [saved.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  const text = typeof card.f[field] === 'string' ? (card.f[field] as string).trim() : '';
  const parts = cfg.answers === 'whole' && text && !text.startsWith('data:') && ambiguous(text) ? partsOf(text).filter((p) => !saved.includes(p)) : [];
  const save = (list: string[]) => {
    const next = [...new Set(list.map((x) => x.trim()).filter(Boolean))];
    if (next.join('|') !== saved.join('|')) void setAlts(set, card.id, field, next);
  };
  return (
    <span className="fs-ce-alts">
      <label>
        <span>Also right</span>
        <input className="fs-in" value={t} placeholder="Other answers, separated by |" autoCapitalize="off" autoCorrect="off" spellCheck={false}
          onChange={(e) => setT(e.target.value)} onBlur={() => save(t.split('|'))} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
      </label>
      {parts.length > 1 && (
        <span className="hint">Learners type all of “{text}”. <button type="button" className="btn link small" onClick={() => save([...saved, ...parts])}>Accept each part too</button></span>
      )}
    </span>
  );
}
