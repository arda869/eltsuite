import { useMemo, type ReactNode } from 'react';
import { choicesOf, optionsOf, type SurveyAnswer, type SurveyQ } from '../../functions/surveys/model.js';
import { Face, Thumb } from '../components/Survey';
import { SurveyPicture } from './SurveyPicture';
import { Grow } from './Grow';

// One question of a survey as people answer it: large, and with the browser's own radio buttons, tick boxes and fields
// underneath, so the keyboard and a screen reader work as they do everywhere. The survey page draws its questions with
// the same parts (src/surveys/Canvas.tsx).

export type Load = (media: string) => Promise<string>;
type Props = { q: SurveyQ; value: SurveyAnswer | undefined; other?: string; onChange: (v: SurveyAnswer | undefined) => void; onOther?: (t: string) => void; /** The question's own id, for its fields' names. */ labelled: string; problem?: string; load: Load; /** Anonymous: written answers say not to write a name. */ anonymous?: boolean; dead?: boolean };

const mix = (n: number) => { const l = Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };

export function Choice({ name, type, on, onPick, dead, children, className = '', label }: { name: string; type: 'radio' | 'checkbox'; on: boolean; onPick: () => void; dead?: boolean; children: ReactNode; className?: string; label?: string }) {
  return (
    <label className={'svq-opt ' + className} data-on={on || undefined}>
      <input type={type} name={name} checked={on} disabled={dead} aria-label={label} onChange={onPick} onClick={type === 'radio' && on ? onPick : undefined} />
      {children}
    </label>
  );
}
/** The ring or the box of a choice, with its tick. */
export const Mark = ({ square = false }: { square?: boolean }) => <span className={'svq-mark' + (square ? ' is-square' : '')} aria-hidden="true"><svg viewBox="0 0 16 16" width="16" height="16"><path d="M3.5 8.4 6.6 11.4 12.5 5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg></span>;

export function AnswerInput({ q, value, other = '', onChange, onOther, labelled, problem, load, anonymous, dead }: Props) {
  const opts = optionsOf(q), order = useMemo(() => (q.mixed ? mix(opts.length) : opts.map((_, i) => i)), [q.id, q.mixed, opts.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const about = { 'aria-labelledby': labelled, 'aria-describedby': `${labelled}-help ${labelled}-problem`, 'aria-invalid': problem ? true : undefined }, name = `a-${labelled}`;
  // Pressing a chosen answer again takes it back, unless the question needs one.
  const one = (i: number) => onChange(value === i && !q.needed ? undefined : i);
  const otherBox = (on: boolean) => on && <input className="svq-field svq-other" aria-label="Your other answer" placeholder="Write it here" maxLength={200} value={other} disabled={dead} onChange={(e) => onOther?.(e.target.value)} />;

  switch (q.type) {
    case 'single': case 'yesno':
      return (
        <div className={'svq-list' + (q.type === 'yesno' ? ' is-two' : '')} role="radiogroup" {...about}>
          {order.map((i) => <Choice key={i} name={name} type="radio" on={value === i} dead={dead} onPick={() => one(i)}><Mark /><span>{opts[i]}</span></Choice>)}
          {q.other && q.type === 'single' && <><Choice name={name} type="radio" on={value === opts.length} dead={dead} onPick={() => one(opts.length)}><Mark /><span>Other…</span></Choice>{otherBox(value === opts.length)}</>}
        </div>
      );
    case 'multi': {
      const on = Array.isArray(value) ? value : [], tick = (i: number) => { const next = on.includes(i) ? on.filter((x) => x !== i) : [...on, i].sort((a, b) => a - b); onChange(next.length ? next : undefined); };
      return (
        <div className="svq-list" role="group" {...about}>
          {order.map((i) => <Choice key={i} name={name} type="checkbox" on={on.includes(i)} dead={dead} onPick={() => tick(i)}><Mark square /><span>{opts[i]}</span></Choice>)}
          {q.other && <><Choice name={name} type="checkbox" on={on.includes(opts.length)} dead={dead} onPick={() => tick(opts.length)}><Mark square /><span>Other…</span></Choice>{otherBox(on.includes(opts.length))}</>}
        </div>
      );
    }
    case 'scale': case 'nps':
      return (
        <div className="svq-scale" data-n={opts.length} role="radiogroup" {...about}>
          <div className="svq-steps">{opts.map((o, i) => <Choice key={i} name={name} type="radio" on={value === i} dead={dead} onPick={() => one(i)} label={i === 0 && q.low ? `${o}, ${q.low}` : i === opts.length - 1 && q.high ? `${o}, ${q.high}` : o}><span>{o}</span></Choice>)}</div>
          {(q.low || q.high) && <div className="svq-ends" aria-hidden="true"><span>{q.low}</span><span>{q.high}</span></div>}
        </div>
      );
    case 'emoji': case 'thumbs':
      return (
        <div className={'svq-faces is-' + q.type} role="radiogroup" {...about}>
          {opts.map((o, i) => <Choice key={i} name={name} type="radio" on={value === i} dead={dead} onPick={() => one(i)}><i aria-hidden="true">{q.type === 'emoji' ? <Face n={i} size={40} /> : <Thumb n={i} size={36} />}</i><span>{o}</span></Choice>)}
        </div>
      );
    case 'picture':
      return (
        <div className="svq-pics" role="radiogroup" {...about}>
          {order.map((i) => { const words = (q.options?.[i] ?? '').trim(); return (
            <Choice key={i} name={name} type="radio" on={value === i} dead={dead} onPick={() => one(i)} label={words || q.pictures?.[i]?.alt || opts[i]}>
              <SurveyPicture src={q.pictures?.[i]?.src ?? ''} alt="" load={load} /><span className="svq-pic-words"><Mark />{words && <b>{words}</b>}</span>
            </Choice>
          ); })}
        </div>
      );
    case 'rank': {
      const got = Array.isArray(value) ? value : [];
      const press = (i: number) => { const next = got.includes(i) ? got.filter((x) => x !== i) : [...got, i]; onChange(next.length ? next : undefined); };
      return (
        <div className="svq-list svq-rank" role="group" {...about}>
          <p className="svq-how">Press them in order. Start with the one you put first.</p>
          {order.map((i) => { const at = got.indexOf(i); return (
            <button key={i} type="button" className="svq-opt" data-on={at >= 0 || undefined} aria-pressed={at >= 0} disabled={dead} onClick={() => press(i)}><span className="svq-n" aria-hidden="true">{at >= 0 ? at + 1 : ''}</span><span>{opts[i]}{at >= 0 && <span className="sr-only">, number {at + 1}</span>}</span></button>
          ); })}
          {got.length > 0 && !dead && <button type="button" className="svq-again" onClick={() => onChange(undefined)}>Start the order again</button>}
        </div>
      );
    }
    case 'grid': {
      const cols = choicesOf(q), got = Array.isArray(value) ? value : [];
      const set = (r: number, c: number) => { const next = (q.rows ?? []).map((_, i) => got[i] ?? -1); next[r] = next[r] === c && !q.needed ? -1 : c; onChange(next.some((x) => x >= 0) ? next : undefined); };
      return (
        <div className="svq-grid" role="group" {...about} style={{ ['--cols' as string]: cols.length }}>
          <div className="svq-grid-head" aria-hidden="true"><span />{cols.map((c, i) => <span key={i}>{c}</span>)}</div>
          {(q.rows ?? []).map((r, i) => (
            <div key={i} className="svq-row" role="radiogroup" aria-label={r} data-left={problem && !(got[i] >= 0) ? '' : undefined}><b aria-hidden="true">{r}</b>
              <div>{cols.map((c, k) => <Choice key={k} name={`${name}-${i}`} type="radio" on={got[i] === k} dead={dead} onPick={() => set(i, k)}><Mark /><span>{c}</span></Choice>)}</div>
            </div>
          ))}
        </div>
      );
    }
    case 'number':
      return <span className="svq-number"><input className="svq-field" type="text" inputMode={(q.least ?? 0) < 0 ? 'text' : 'decimal'} autoComplete="off" {...about} disabled={dead} defaultValue={typeof value === 'number' ? value : typeof value === 'string' ? value : ''} onChange={(e) => { const t = e.target.value.trim().replace(',', '.'); onChange(t === '' ? undefined : Number.isFinite(Number(t)) ? Number(t) : t); }} />{q.unit && <span>{q.unit}</span>}</span>;
    case 'date':
      return <input className="svq-field svq-date" type="date" {...about} disabled={dead} value={typeof value === 'string' ? value : ''} onChange={(e) => onChange(e.target.value || undefined)} />;
    case 'short': case 'text': {
      const props = { ...about, disabled: dead, value: typeof value === 'string' ? value : '', placeholder: 'Write your answer', maxLength: q.type === 'short' ? 200 : 2000 };
      return (
        <div className="svq-write">
          {q.type === 'short' ? <input className="svq-field" type="text" {...props} onChange={(e) => onChange(e.target.value || undefined)} /> : <Grow className="svq-field" rows={4} {...props} onText={(t) => onChange(t || undefined)} />}
          {anonymous && <p className="svq-how">Don’t write your name.</p>}
        </div>
      );
    }
  }
}
