import type { KeyboardEvent } from 'react';
import './lessonMode.css';
import { UiIcon } from './UiIcon';
import { MODES, MODE_ABOUT, MODE_ICON, MODE_LABEL, otherMode, type LessonMode } from '../lib/lessonMode';

// The lesson's mode as a small icon: a screen for online, the classroom board for face-to-face.
// The same icon in the class lesson list, Up next, My Files, Shared with me and search.
export function LessonModeIcon({ mode, size = 14 }: { mode: LessonMode; size?: number }) {
  const name = `${MODE_LABEL[mode]} lesson`;
  return (
    <span className={'item-mode-ic m-' + mode} role="img" aria-label={name} data-tip={name}>
      <UiIcon name={MODE_ICON[mode]} size={size} />
    </span>
  );
}

// One control switches a lesson between online and face-to-face, in the lesson editor and in a
// class lesson's details. Like paged and pageless in Google Docs, switching keeps everything in
// the lesson; only what each mode offers changes, and switching back brings it back.
export function LessonModeSwitch({ mode, onSwitch, disabled }: { mode: LessonMode; onSwitch: (to: LessonMode) => void; disabled?: boolean }) {
  const key = (e: KeyboardEvent) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    const to = otherMode(mode);
    onSwitch(to);
    (e.currentTarget.parentElement?.querySelector(`[data-mode="${to}"]`) as HTMLButtonElement | null)?.focus();
  };
  return (
    <span className="seg small-seg lesson-mode-switch" role="radiogroup" aria-label="How this lesson is taught">
      {MODES.map((m) => (
        <button
          key={m}
          type="button"
          role="radio"
          data-mode={m}
          aria-checked={mode === m}
          tabIndex={mode === m ? 0 : -1}
          className={mode === m ? 'on' : ''}
          disabled={disabled}
          data-tip={MODE_ABOUT[m]}
          onKeyDown={key}
          onClick={() => mode !== m && onSwitch(m)}
        >
          <UiIcon name={MODE_ICON[m]} size={15} />
          {MODE_LABEL[m]}
        </button>
      ))}
    </span>
  );
}

// In the lesson editor: one quiet line near the top saying how the lesson is taught, with Change.
// Changing it also changes the view: an online lesson shows on screen, a face-to-face one on paper.
export function LessonModeLine({ mode, onSwitch, disabled }: { mode: LessonMode; onSwitch: (to: LessonMode) => void; disabled?: boolean }) {
  return (
    <p className="lesson-mode-line" data-mode={mode}>
      <UiIcon name={MODE_ICON[mode]} size={14} />
      <span>{mode === 'online' ? 'Online lesson' : 'Face-to-face lesson'}</span>
      {!disabled && <button type="button" className="btn link small lesson-mode-line__change" aria-label={`Change to ${MODE_LABEL[otherMode(mode)].toLowerCase()}`} data-tip={MODE_ABOUT[otherMode(mode)]} onClick={() => onSwitch(otherMode(mode))}>Change</button>}
    </p>
  );
}
