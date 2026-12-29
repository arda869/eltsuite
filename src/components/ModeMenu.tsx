import { tr } from '../lib/terms';
import { useBackCloses } from '../lib/touch';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { UiIcon } from './UiIcon';
import { Chevron } from './Chevron';
import { useLeaving } from '../lib/leaving';
import { usePhone } from '../lib/useMedia';
import { PhoneSheet } from './phone/PhoneSheet';

// Like the mode switch in Google Docs: one button at the top right says what you are doing,
// and the menu changes it. Editing is the default; Teaching has a switch that starts
// the live lesson; As a learner tries the lesson, or opens it as one of your learners.
// In a lesson's bar it is the main action, in two parts: Teach live starts teaching when pressed, and
// the small arrow beside it opens the menu. While you teach, the button opens the menu; “End the lesson” is a button of its own.
export type Mode = 'edit' | 'teach' | 'present' | 'preview';
const LABEL: Record<Mode, { icon: string; label: string }> = {
  edit: { icon: 'edit', label: 'Editing' },
  teach: { icon: 'sync', label: 'Teaching' },
  present: { icon: 'sync', label: 'Teaching' },
  preview: { icon: 'revealAll', label: 'As a learner' },
};

/** What a teacher can do to a lesson on a phone: here, and in the lesson's ••• where this menu isn't. */
export const CORRECT_WORDS = 'On a phone you can correct words: hold them. To change tasks, use a tablet or a computer.';

export function ModeMenu({ mode, live, online = 0, onMode, viewAs, children, noEdit, mayCorrect, noTeach, noPreview, primary }: { primary?: boolean; noEdit?: boolean; /** Words can be corrected where tasks can't be changed (FixWords.tsx). */ mayCorrect?: boolean; noTeach?: boolean; noPreview?: boolean; mode: Mode; live: boolean; online?: number; onMode: (m: Mode) => void; viewAs?: ReactNode; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [asOpen, setAsOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null), menu = useRef<HTMLDivElement>(null), phone = usePhone();
  useEffect(() => {
    if (!open) return setAsOpen(false);
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && !(e.target as Element).closest?.('.pho-over') && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => (document.removeEventListener('mousedown', close), document.removeEventListener('keydown', esc));
  }, [open]);
  useLeaving(menu, open && !phone);
  useBackCloses(open && !phone, () => setOpen(false));
  const cur = LABEL[mode];
  // Homework, exams and practice are not taught live: there the button is only the menu, named after what you are doing.
  const main = !!primary && (!noTeach || live);
  const split = main && !(live && (mode === 'teach' || mode === 'present'));
  const pick = (m: Mode) => (setOpen(false), onMode(m));
  const list = (
        <div ref={menu} className={phone ? 'mode-list is-sheet' : 'menu mode-list'} role="menu">
          {noEdit ? (
            <span className="mode-noedit hint">{mayCorrect ? CORRECT_WORDS : 'To edit a lesson, use a tablet or a computer.'}</span>
          ) : (
          <button role="menuitemradio" aria-checked={mode === 'edit'} className={mode === 'edit' ? 'on' : ''} onClick={() => pick('edit')}>
            <UiIcon name="edit" />
            <span className="mode-text">
              <span>Editing</span>
              <span className="hint">{live ? 'Edit the lesson while you teach' : 'Change tasks, questions and settings'}</span>
            </span>
            {mode === 'edit' && <UiIcon name="check" />}
          </button>
          )}

          {/* Only lessons are taught live; self-practice is done in learners' own time. */}
          {(!noTeach || live) && (
          <div className={'mode-row' + (mode === 'teach' || mode === 'present' ? ' on' : '')}>
            <button role="menuitemradio" aria-checked={mode === 'teach' || mode === 'present'} className="mode-main" onClick={() => pick('teach')}>
              <UiIcon name="sync" />
              <span className="mode-text">
                <span>Teaching</span>
                <span className="hint">{live ? `Live${online ? ` · ${online} ${online === 1 ? 'learner' : 'learners'} online` : ''}` : 'Teach live and see your learners’ answers as they work'}</span>
              </span>
            </button>
            {/* Ending the lesson is a button of its own in the bar (LiveBar.tsx). */}
            {!live && (
              <button type="button" role="switch" aria-checked={false} aria-label="Start teaching" className="mode-switch" onClick={() => pick('teach')}>
                <span />
              </button>
            )}
          </div>
          )}
          {!noPreview && <div className={'mode-row' + (mode === 'preview' ? ' on' : '')}>
            <button role="menuitemradio" aria-checked={mode === 'preview'} className="mode-main" onClick={() => pick('preview')}>
              <UiIcon name="revealAll" />
              <span className="mode-text">
                <span>{tr('As a learner')}</span>
                <span className="hint">Try the lesson as a learner sees it. Nothing is saved</span>
              </span>
            </button>
            {viewAs && (
              <button type="button" className={'mode-as' + (asOpen ? ' on' : '')} aria-expanded={asOpen} onClick={() => setAsOpen((v) => !v)} data-tip="View as one of your learners">
                View as <Chevron open={asOpen} />
              </button>
            )}
          </div>}
          {!noPreview && asOpen && viewAs}
          {children}
        </div>
  );
  return (
    <div className={'menu-anchor mode-menu' + (split ? ' is-split' : '')} ref={ref}>
      {split && (
        <button type="button" className={'mode-go' + (live ? ' live' : '')} aria-label={live ? 'Back to teaching live' : 'Teach live'} onClick={() => pick('teach')}>
          {live && <span className="live-dot" aria-hidden="true" />}
          <UiIcon name="sync" />
          <span className="mode-label">{live ? 'Teaching live' : 'Teach live'}</span>
        </button>
      )}
      {split ? (
        <button type="button" className={'mode-btn mode-more' + (live ? ' live' : '') + ' is-primary'} aria-haspopup="menu" aria-expanded={open} aria-label="Other ways to use this lesson" data-tip="Editing, teaching or as a learner" onClick={() => setOpen((v) => !v)}>
          <Chevron open={open} className="mode-caret" />
        </button>
      ) :
      <button type="button" className={'mode-btn m-' + mode + (live ? ' live' : '') + (main ? ' is-primary' : '')} aria-label={main && !live ? undefined : tr(cur.label)} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <UiIcon name={main ? 'sync' : cur.icon} />
        {/* In a lesson's bar the button is the lesson's main action: Teach live. Editing and As a learner have their own places. */}
        <span className="mode-label">
          {/* The bar's Live chip already says it is live. */}
          {main ? (live ? 'Teaching' : 'Teach live') : tr(cur.label)}
          {!main && live && mode === 'edit' ? ' · live' : ''}
        </span>
        <Chevron open={open} className="mode-caret" />
      </button>}
      {open && (phone ? <PhoneSheet title="Other ways to use this lesson" onClose={() => setOpen(false)}>{list}</PhoneSheet> : list)}
    </div>
  );
}
