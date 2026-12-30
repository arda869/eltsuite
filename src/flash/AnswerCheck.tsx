import { UiIcon } from '../components/UiIcon';
import { byTouch } from '../lib/touch';
import { Window } from '../components/Window';
import { useEffect, useMemo, useState } from 'react';
import { checkAnswers, setAlts, type Card, type FlashConfig } from '../lib/flash';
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
          <span className="hint">Choose whether learners can type one part, like “{list[0].parts[0]}” for “{list[0].text}”. Until you do, any part counts.</span>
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
      setError('We couldn’t save your choices. Check your connection and try again. Your cards haven’t changed.');
      setBusy(false);
    }
  }
  return (
    <Window title="Check answers with more than one part" size="md" className="fsx-checkdlg" onClose={onClose}
      actions={<>
        <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="button" className="btn primary" disabled={busy} onClick={() => void save()}>{busy ? 'Saving…' : 'Use these answers'}</button>
      </>}
    >
      <p className="hint">Learners now type the whole answer on the card. For each answer here, choose whether one part is also right. The words on your cards stay the same.</p>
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
                <span className="seg small-seg" role="radiogroup" aria-label={`Accepted answers for “${t.text}”`}>
                  <button type="button" role="radio" aria-checked={any} className={any ? 'on' : ''} onClick={() => setPick((p) => ({ ...p, [k]: 'any' }))}>Any part is right</button>
                  <button type="button" role="radio" aria-checked={!any} className={!any ? 'on' : ''} onClick={() => setPick((p) => ({ ...p, [k]: 'one' }))}>Only the whole answer</button>
                </span>
              </li>
            );
          })}
        </ul>
        <p className="hint">To change your choice later, open a card and edit “Also right”.</p>
        {error && <p className="error" role="alert">{error}</p>}
    </Window>
  );
}

// Other answers learners can type for one field of a card (“color” beside “colour”), one to a chip. Enter
// adds one, and so does leaving the box; answers pasted with | between them become a chip each. A comma
// stays in the answer (“No, thanks”). In a set that takes answers whole, an answer with a slash or “or” in it
// offers its parts.
export function AlsoRight({ set, cfg, card, field }: { set: string; cfg: FlashConfig; card: Card; field: string }) {
  const saved = card.alts?.[field] ?? [];
  const [t, setT] = useState('');
  useEffect(() => setT(''), [card.id, field]);
  const text = typeof card.f[field] === 'string' ? (card.f[field] as string).trim() : '';
  const parts = cfg.answers === 'whole' && text && !text.startsWith('data:') && ambiguous(text) ? partsOf(text).filter((p) => !saved.includes(p)) : [];
  const save = (list: string[]) => {
    const next = [...new Set(list.map((x) => x.trim()).filter(Boolean))];
    if (next.join('|') !== saved.join('|')) void setAlts(set, card.id, field, next);
  };
  const add = () => { if (t.trim()) save([...saved, ...t.split('|')]); setT(''); };
  return (
    <span className="fs-ce-alts">
      {saved.length > 0 && (
        <span className="fs-chips">
          {saved.map((a) => (
            <span key={a} className="fs-chip">{a}<button type="button" aria-label={`Remove “${a}”`} data-tip="Remove" onClick={() => save(saved.filter((x) => x !== a))}><UiIcon name="close" size={12} /></button></span>
          ))}
        </span>
      )}
      <span className="fs-ce-new"><label>
        <span>Also right</span>
        <input className="fs-in" value={t} enterKeyHint="done" placeholder={byTouch() ? (saved.length ? 'Type another answer' : 'Type an answer') : saved.length ? 'Another answer, then Enter' : 'An answer, then Enter'} autoCapitalize="off" autoCorrect="off" spellCheck={false}
          onChange={(e) => setT(e.target.value)} onBlur={add}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } else if (e.key === 'Backspace' && !t && saved.length) save(saved.slice(0, -1)); }} />
      </label>{byTouch() && t.trim() && <button type="button" className="btn" onPointerDown={(e) => e.preventDefault()} onClick={add}>Add</button>}</span>
      {parts.length > 1 && (
        <span className="hint">Learners type all of “{text}”. <button type="button" className="btn link small" onClick={() => save([...saved, ...parts])}>Accept each part too</button></span>
      )}
    </span>
  );
}
