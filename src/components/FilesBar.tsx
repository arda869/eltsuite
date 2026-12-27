import { UiIcon } from './UiIcon';
import './files-bar.css';

// The row above a list of files, the same on every app's start page and in My Files.
export function FindBox({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className={'af-q' + (value ? ' on' : '')}>
      <UiIcon name="search" size={17} />
      <input type="search" placeholder={label} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && value && (e.stopPropagation(), onChange(''))} />
    </label>
  );
}

const VIEWS = { list: ['viewList', 'A list'], cards: ['viewGrid', 'Cards'], time: ['calendar', 'By month'] } as const;
export type FilesView = keyof typeof VIEWS;
export function ViewSwitch({ views = ['list', 'cards'], value, onPick }: { views?: FilesView[]; value: FilesView; onPick: (v: FilesView) => void }) {
  return (
    <span className="seg af-view" role="group" aria-label="Show files as">
      {views.map((k) => <button key={k} type="button" aria-pressed={value === k} className={value === k ? 'on' : ''} aria-label={VIEWS[k][1]} data-tip={VIEWS[k][1]} onClick={() => onPick(k)}><UiIcon name={VIEWS[k][0]} size={17} /></button>)}
    </span>
  );
}
