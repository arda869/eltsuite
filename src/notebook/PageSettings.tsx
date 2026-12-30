import { ChoicePicker, ICON, type Choice } from '../components/TaskPane';
import { ToolButton } from '../components/ToolButton';
import { UiIcon } from '../components/UiIcon';
import { PAGE_COLOURS } from '../collab/documentLayout';
import { NbIcon } from './icons';
import type { Page } from './data';
import { useLook, type PageDoc } from './pageDoc';
import { HISTORY_DAYS } from './historyCore';
import '../editor/lesson-editor-shell.css';

// The open page's own settings, in the pane at the right (SettingsPane.tsx): the lesson's pane while the notebook
// is in a lesson, the notebook's own on the class's page.
const LINES = [['', 'plain', 'Plain'], ['ruled', 'ruled', 'Ruled lines'], ['squared', 'squared', 'Squares']] as const;
const WRITE: Choice<'all' | 'teacher'>[] = [
  { v: 'all', name: 'Everyone', what: 'Teachers and learners write on this page.', icon: ICON.groups },
  { v: 'teacher', name: 'Only teachers', what: 'Learners can read this page.', icon: ICON.own },
];
const SEE: Choice<'all' | 'teacher'>[] = [
  { v: 'all', name: 'The whole class', what: 'Learners can open this page.', icon: <UiIcon name="revealAll" size={20} /> },
  { v: 'teacher', name: 'Only teachers', what: 'Hidden from learners until you show it.', icon: <UiIcon name="hide" size={20} /> },
];

export function PageSettings({ page, meta, teacher, sectionHidden, onSet, onHistory }: { onHistory: () => void; page: PageDoc; meta: Page; /** They decide who reads and writes. */ teacher: boolean; sectionHidden: boolean; onSet: (patch: { hidden?: boolean; locked?: boolean }) => void }) {
  const look = useLook(page);
  return (
    <div className="lesson-settings task-pane cnb-settings">
      <h2 className="tp-title"><i aria-hidden="true" />This page</h2>
      <div className="lesson-settings__panel">
        <section className="lesson-setting">
          <h3>Page colour</h3>
          <div className="cnb-swatches" role="radiogroup" aria-label="Page colour" onKeyDown={arrows}>
            {PAGE_COLOURS.map((c) => { const on = (look.colour ?? '') === c.v; return <button key={c.label} type="button" role="radio" className="cnb-dot" aria-checked={on} tabIndex={on ? 0 : -1} aria-label={c.label} data-tip={c.label} style={{ ['--c' as string]: c.v || '#fff' }} onClick={() => page.setLook({ colour: c.v })} />; })}
          </div>
        </section>
        <section className="lesson-setting">
          <h3>Lines</h3>
          <div className="cnb-g" role="group" aria-label="Lines">
            {LINES.map(([v, icon, label]) => <ToolButton key={v} label={label} on={(look.lines ?? '') === v} onClick={() => page.setLook({ lines: v })}><NbIcon name={icon} /></ToolButton>)}
          </div>
        </section>
        {teacher && <>
          <section className="lesson-setting">
            <h3>Who can write</h3>
            <ChoicePicker label="Who can write" value={meta.locked ? 'teacher' : 'all'} options={WRITE} onChange={(v) => onSet({ locked: v === 'teacher' })} />
          </section>
          <section className="lesson-setting">
            <h3>Who sees it</h3>
            <ChoicePicker label="Who sees it" value={meta.hidden || sectionHidden ? 'teacher' : 'all'} options={SEE} fixed={sectionHidden ? 'The whole section is hidden from learners.' : undefined} onChange={(v) => onSet({ hidden: v === 'teacher' })} />
          </section>
          <section className="lesson-setting">
            <h3>Version history</h3>
            <p className="hint">See or restore versions of the page from the last {HISTORY_DAYS} days.</p>
            <button type="button" className="btn small-btn" onClick={onHistory}><UiIcon name="history" size={16} /> See earlier versions</button>
          </section>
        </>}
      </div>
    </div>
  );
}

/** The arrow keys go from choice to choice in a row or grid of them, as in every set of radio buttons. */
export function arrows(e: React.KeyboardEvent<HTMLElement>) {
  const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
  if (!step) return;
  const all = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('[role=radio]')], next = all[(all.indexOf(document.activeElement as HTMLButtonElement) + step + all.length) % all.length];
  e.preventDefault(); next?.focus(); next?.click();
}
