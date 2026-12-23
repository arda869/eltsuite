import { useId, useState, type ReactNode } from 'react';
import './faq.css';

const Chevron = () => <svg className="faq-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>;

/** Questions that open one at a time. The home, Pricing and Contact pages use this one. */
export function Faq({ list, first = true }: { list: readonly (readonly [string, ReactNode])[]; first?: boolean }) {
  const [on, setOn] = useState(first ? 0 : -1);
  const id = useId();
  return (
    <div className="faq">
      {list.map(([q, a], i) => (
        <div key={q} className="faq-q">
          <h3><button type="button" aria-expanded={i === on} aria-controls={`${id}-${i}`} onClick={() => setOn(i === on ? -1 : i)}>{q}<Chevron /></button></h3>
          <p id={`${id}-${i}`} hidden={i !== on}>{a}</p>
        </div>
      ))}
    </div>
  );
}
