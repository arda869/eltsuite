import type { Card, FlashConfig } from '../lib/flash';
import { UiIcon } from '../components/UiIcon';
import { FlashCard } from './FlashSet';
import { known, learning, useProgress } from './study';
import type { Mode } from './Modes';

// The top of a set: its name, how far you've got, ways to start studying and a fan of its first
// cards in the set's own look.

export function Ring({ known: k, learning: l, total, size = 64 }: { known: number; learning: number; total: number; size?: number }) {
  const r = (size - 8) / 2, c = 2 * Math.PI * r, t = Math.max(1, total);
  const kLen = (k / t) * c, lLen = (l / t) * c;
  const pct = Math.round((k / t) * 100);
  return (
    <span className="st-ring" style={{ width: size, height: size }} role="img" aria-label={`${k} of ${total} known`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} className="st-ring-track" />
        {l > 0 && <circle cx={size / 2} cy={size / 2} r={r} className="st-ring-l" strokeDasharray={`${lLen} ${c}`} strokeDashoffset={-kLen} />}
        {k > 0 && <circle cx={size / 2} cy={size / 2} r={r} className="st-ring-k" strokeDasharray={`${kLen} ${c}`} />}
      </svg>
      <b>{pct}%</b>
    </span>
  );
}

const QUICK: { k: Mode; label: string; icon: string }[] = [
  { k: 'flashcards', label: 'Flashcards', icon: 'storyboard' },
  { k: 'learn', label: 'Learn', icon: 'check' },
  { k: 'test', label: 'Test', icon: 'quiz' },
  { k: 'match', label: 'Match', icon: 'timer' },
];

export function SetHero({ set, title, cfg, cards, onStudy }: { set: string; title: string; cfg: FlashConfig; cards: Card[]; onStudy: (m: Mode) => void }) {
  const { progress } = useProgress(set);
  let k = 0, l = 0;
  for (const c of cards) { const p = progress[c.id]; if (known(p)) k++; else if (learning(p)) l++; }
  const fan = cards.slice(0, 3);
  const started = k + l > 0;
  return (
    <section className="fs-hero" aria-label="This set">
      <div className="fs-hero-text">
        <span className="st-k">Flashcards</span>
        <h2>{title || 'Untitled flashcards'}</h2>
        <div className="fs-hero-meta">
          {cards.length > 0 && <Ring known={k} learning={l} total={cards.length} size={52} />}
          <span>
            <b>{cards.length} {cards.length === 1 ? 'card' : 'cards'}</b>
            <span className="hint">{!cards.length ? 'Add or import cards to start.' : started ? `${k} known · ${l} still learning · ${cards.length - k - l} not started` : 'You haven’t studied this set yet.'}</span>
          </span>
        </div>
        {cards.length > 0 && (
          <div className="fs-hero-go">
            {QUICK.map((q, n) => (
              <button key={q.k} type="button" className={'btn' + (n === 0 ? ' primary' : '')} onClick={() => onStudy(q.k)} disabled={q.k === 'match' && cards.length < 2}>
                <UiIcon name={q.icon} size={15} /> {n === 0 ? (started ? 'Keep studying' : 'Study with flashcards') : q.label}
              </button>
            ))}
          </div>
        )}
      </div>
      {fan.length > 0 && (
        <div className={'fs-fan n' + fan.length} aria-hidden="true" {...({ inert: '' } as object)}>
          {fan.map((c, n) => <span key={c.id} className={'fs-fan-c c' + n}><FlashCard cfg={cfg} card={c} flipped={false} /></span>)}
        </div>
      )}
    </section>
  );
}
