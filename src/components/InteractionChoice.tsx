import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { JSONContent } from '@tiptap/core';
import { interactionName, interactionRule, interactionWhat, INTERACTIONS, type Interaction } from '../lib/interaction';
import { useBackCloses } from '../lib/touch';
import { tr } from '../lib/terms';
import { Chevron } from './Chevron';
import { EachPicture, InteractionIcon, InteractionPicture } from './InteractionArt';
import './task-pane.css';
import './interaction.css';

const short = (w: Interaction) => interactionName(w).toLowerCase();
const working = (w: Interaction, pairs?: boolean) => `Working ${w === 'class' ? 'as a class' : w === 'own' ? 'on their own' : pairs ? 'in pairs' : 'in groups'} may be better here.`;

/** The arrow keys, Home and End move between the pictures of a choice. */
const moves = (box: HTMLElement | null, e: KeyboardEvent) => {
  const list = Array.from(box?.querySelectorAll<HTMLElement>('[role="radio"]') ?? []), i = list.indexOf(document.activeElement as HTMLElement);
  const to = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1 : null;
  if (to === null || i < 0) return;
  e.preventDefault(); list[(to + list.length) % list.length].focus();
};

/**
 * A task's Interaction: three pictures, one for each way, in the pane, in the menu on the task while teaching and on a
 * phone. The arrow keys move between them; Enter or Space chooses. A way the task can't use is greyed, with the reason.
 * `value` null: nobody has chosen.
 */
export function InteractionChoice({ content, value, pairs, onChange, chosenForYou, suggestion, onKeep, onSame, each, says = true }: {
  content: JSONContent | null; value: Interaction | null; pairs?: boolean; onChange: (to: Interaction) => void;
  /** ELT Suite chose it: why, in a sentence ('' when there is no reason to give). */ chosenForYou?: string;
  suggestion?: { way: Interaction; why: string; pairs?: boolean } | null; onKeep?: () => void; /** The one already chosen was pressed. */ onSame?: () => void; /** What each person in a group has, said in place of the usual sentence. */ each?: Each | null; says?: boolean;
}) {
  const rule = interactionRule(content), says1 = useId(), box = useRef<HTMLDivElement>(null);
  const fixed = rule.allowed.length === 1, off = INTERACTIONS_SHOWN.filter((w) => !rule.allowed.includes(w));
  const start = value && rule.allowed.includes(value) ? value : rule.allowed[0];
  const [at, setAt] = useState<Interaction | null>(null);
  const why = (w: Interaction) => tr(rule.why?.[w] ?? 'This setting doesn’t work with this task.');
  return (
    <div className="ix">
      <div className="ix-cards" role="radiogroup" aria-label="Interaction" aria-describedby={says1} ref={box} onKeyDown={(e) => moves(box.current, e)}>
        {INTERACTIONS_SHOWN.map((w) => {
          const cannot = off.includes(w);
          return (
            <button key={w} type="button" role="radio" data-way={w} aria-checked={value === w} aria-disabled={cannot || undefined} title={cannot && !fixed ? why(w) : undefined}
              tabIndex={(at ?? start) === w ? 0 : -1} className={'ix-card' + (value === w ? ' is-on' : '') + (cannot ? ' is-off' : '')} onFocus={() => setAt(w)} onClick={() => { if (!cannot && value !== w) onChange(w); else if (!cannot) onSame?.(); }}>
              <span className="ix-pic"><InteractionPicture way={w} /></span>
              <span className="ix-name">{interactionName(w)}</span>
            </button>
          );
        })}
      </div>
      {says && <div id={says1} className="ix-says">
        {fixed ? <p>{tr(rule.fixed ?? 'This task always works this way.')}</p>
          : value ? <p>{tr(value === 'groups' && each ? EACH_SAYS[each] : interactionWhat(content, value, pairs))}</p>
          : <p>Choose one, or leave it and ELT Suite will choose for you.</p>}
        {!fixed && off.map((w) => <p key={w} className="ix-why">{interactionName(w)}: {why(w)}</p>)}
        {!fixed && value && chosenForYou !== undefined && <p className="ix-auto"><b>Chosen for you.</b>{chosenForYou && ` ${tr(chosenForYou)}`}</p>}
      </div>}
      {suggestion && value && (
        <div className="ix-suggest" role="status">
          <p><b>{working(suggestion.way, suggestion.pairs)}</b> {tr(suggestion.why)}</p>
          <div className="tp-acts">
            <button type="button" className="tp-btn" onClick={() => onChange(suggestion.way)}>Change to {short(suggestion.way)}</button>
            <button type="button" className="tp-btn" onClick={onKeep}>Keep {short(value)}</button>
          </div>
        </div>
      )}
    </div>
  );
}
type Each = 'same' | 'different';
const EACH_NAME: Record<Each, string> = { same: 'Everyone has the same', different: 'Everyone has something different' };
const EACH_SAYS: Record<Each, string> = {
  same: 'Everyone in a group has the same. They share one copy, and see each other typing.',
  different: 'Everyone in a group has something different, so they have to talk to finish.',
};
/** Under Pairs or groups: what each person in a group has. `fact`: the activity decides, so it is said, not asked. */
export function InEachGroup({ has, fact, onChange, children }: { has: Each; fact?: string; onChange?: (to: Each) => void; children?: ReactNode }) {
  const box = useRef<HTMLDivElement>(null), id = useId();
  return (
    <div className="ix-each">
      <span id={id} className="ix-each-name">In each group</span>
      {fact || !onChange ? <div className="ix-fact"><span className="ix-pic"><EachPicture has={has} /></span><p><b>{tr(EACH_NAME[has])}.</b> {tr(fact ?? '')}</p></div>
        : <div className="ix-cards is-two" role="radiogroup" aria-labelledby={id} ref={box} onKeyDown={(e) => moves(box.current, e)}>
          {(['same', 'different'] as const).map((w) => (
            <button key={w} type="button" role="radio" data-each={w} aria-checked={has === w} tabIndex={has === w ? 0 : -1} className={'ix-card' + (has === w ? ' is-on' : '')} onClick={() => { if (has !== w) onChange(w); }}>
              <span className="ix-pic"><EachPicture has={w} /></span>
              <span className="ix-name">{tr(EACH_NAME[w])}</span>
            </button>
          ))}
        </div>}
      {children}
    </div>
  );
}

const INTERACTIONS_SHOWN = [...INTERACTIONS].sort((a, b) => ['own', 'groups', 'class'].indexOf(a) - ['own', 'groups', 'class'].indexOf(b));

/** The way a task is done, on the task while it is taught: the small picture and the name, and the three pictures when pressed. */
export function InteractionButton({ content, value, pairs, each, started, onChange }: { each?: Each | null; content: JSONContent | null; value: Interaction; pairs?: boolean; /** What happens to the answers there are already, '' with none. Looked up when it opens. */ started?: () => Promise<string>; onChange: (to: Interaction) => void }) {
  const [open, setOpen] = useState(false), [said, setSaid] = useState(''), button = useRef<HTMLButtonElement>(null), card = useRef<HTMLDivElement>(null), id = useId();
  const close = (focus = true) => { setOpen(false); if (focus) button.current?.focus(); };
  useBackCloses(open, close);
  useEffect(() => {
    if (!open) return setSaid('');
    let on = true;
    void started?.().then((line) => { if (on) setSaid(line); }, () => {});
    return () => { on = false; };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open) return;
    card.current?.querySelector<HTMLElement>('[role="radio"][tabindex="0"]')?.focus({ preventScroll: true });
    const away = (e: PointerEvent) => { if (!card.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  const fixed = interactionRule(content).allowed.length === 1;
  const face = <><InteractionIcon way={value} /><span>{interactionName(value)}</span></>;
  if (fixed) return <span className="tp-pick is-fixed is-small">{face}</span>;
  return (
    <>
      <button ref={button} type="button" className={'tp-pick is-small' + (open ? ' is-open' : '')} aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? id : undefined} aria-label={`Interaction: ${interactionName(value)}`} onClick={() => setOpen((v) => !v)}>{face}<Chevron open={open} size={14} className="tp-chev" /></button>
      {open && <div ref={card} id={id} className="tp-menu ix-pop" role="dialog" aria-label="Interaction" onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } }}>
        <InteractionChoice content={content} value={value} pairs={pairs} each={each} onSame={close} onChange={(to) => { close(); onChange(to); }} />
        {said && <p className="ix-started" role="status">{said}</p>}
      </div>}
    </>
  );
}

/** While teaching in pairs or groups: who has nobody here to work with, and the one button that puts it right. */
export function AloneLine({ names, busy, note, onFix }: { names: string[]; busy?: boolean; note?: string; onFix: () => void }) {
  if (!names.length) return null;
  const who = names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`, one = names.length === 1;
  return <LiveLine say={`${who} ${one ? 'has' : 'have'} nobody here to work with.`} note={note} busy={busy} button={one ? `Put ${who} with others` : 'Put them together'} onFix={onFix} />;
}
/** Versions for partners: one of them is with nobody here. */
export function VersionLine({ names, only, missing, taker, all, busy, onFix }: { names: string[]; only?: boolean; missing: string; taker?: string; all?: number; busy?: boolean; onFix: () => void }) {
  const who = names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
  return <LiveLine say={only ? `Only ${who} is here, so nobody has ${missing}.` : `${who} ${names.length === 2 ? 'both have the same version' : 'have the same versions'}. Nobody has ${missing}.`} busy={busy} button={only ? `Show ${who} ${all === 2 ? 'both' : 'all the'} versions` : `Give ${taker} ${missing}`} onFix={onFix} />;
}
const LiveLine = ({ say, note, button, busy, onFix }: { say: string; note?: string; button: string; busy?: boolean; onFix: () => void }) => (
  <div className="ix-alone" role="status"><p><b>{say}</b>{note && ` ${note}`}</p><button type="button" className="btn small-btn" disabled={busy} onClick={onFix}>{button}</button></div>
);
