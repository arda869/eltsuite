// The six window patterns (board 08) on their own, for test/windows-ui.mjs: open each one, use it
// with the keyboard, close it with Escape and check where focus goes, at laptop and phone widths.
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AddWindow } from '../src/components/AddWindow';
import { AssistWindow, PeoplePicker, SteadyDialog, ToastHost, Window, showToast, type PersonOption } from '../src/components/Window';
import '../src/styles.css';
import '../src/friday-ui.css';
import '../src/cohesion.css';
import '../src/visual-system.css';
import '../src/ui-polish.css';
import '../src/controls.css';
import '../src/windows.css';

const PEOPLE: PersonOption[] = [
  { key: 'aiko', name: 'Aiko Tanaka', sub: 'Learner · B2 Mornings', meta: 'Learner', group: 'B2 Mornings' },
  { key: 'maria', name: 'Maria López', sub: 'Teacher · your organisation', meta: 'Teacher', group: 'Colleagues' },
  { key: 'jonas', name: 'Jonas Weber', sub: 'Learner · B1 Evening', meta: 'Learner', group: 'B1 Evening' },
  { key: 'sara', name: 'Sara Rossi', sub: 'Learner · B1 Evening', meta: 'Learner', group: 'B1 Evening' },
];

function Steady({ onClose }: { onClose: () => void }) {
  const [k, setK] = useState<'paper' | 'margins' | 'colour'>('paper');
  return <SteadyDialog kicker="Page setup" title="Page setup" onClose={onClose} section={k} onSection={setK} railLabel="Page setup sections"
    note="Changes apply when you save" actions={<><button type="button" className="btn" onClick={onClose}>Cancel</button><button type="button" className="btn primary" onClick={onClose}>Save</button></>}
    sections={[
      { k: 'paper', label: 'Paper', about: 'Size and orientation', icon: 'print', body: <><label className="field"><span>Paper size</span><input defaultValue="A4" /></label><label className="field"><span>Orientation</span><input defaultValue="Portrait" /></label></> },
      { k: 'margins', label: 'Margins', about: 'Each side', icon: 'fitPage', body: <>{['Top', 'Bottom', 'Left', 'Right', 'Gutter', 'Header', 'Footer'].map((s) => <label key={s} className="field"><span>{s}</span><input defaultValue="20" /></label>)}</> },
      { k: 'colour', label: 'Page colour', about: 'White, cream or grey', icon: 'design', body: <p>White</p> },
    ]} />;
}

function People({ onClose }: { onClose: () => void }) {
  const [picked, setPicked] = useState<PersonOption[]>([]);
  return <Window kicker="Add a person" title="Add people to B1 Evening" onClose={onClose} size="md"
    note="Paste a list of emails to add many at once" actions={<button type="button" className="btn primary" disabled={!picked.length} onClick={onClose}>{picked.length === 0 ? 'Add people' : picked.length === 1 ? 'Add 1 person' : `Add ${picked.length} people`}</button>}>
    <PeoplePicker options={PEOPLE} picked={picked} emails emailOption={(e) => ({ key: 'email:' + e, name: e, sub: 'Not in ELT Suite yet. We’ll send an invitation.', kind: 'email', meta: 'Learner' })} onPick={(p) => setPicked((x) => [...x, p])} onUnpick={(k) => setPicked((x) => x.filter((p) => p.key !== k))} />
  </Window>;
}

function Assist({ onClose }: { onClose: () => void }) {
  const [ran, setRan] = useState(false);
  return <AssistWindow kicker="Edit with AI" title="Change this task" onClose={onClose} credits={2}
    ask={<><div className="wn-chips">{['Make it shorter', 'Easier words', 'Add an example'].map((c) => <button key={c} type="button" className="wn-chip">{c}</button>)}</div><label className="field"><span>What should change?</span><textarea rows={4} defaultValue="Change the places to things people do in winter." /></label></>}
    see={ran ? <div className="wn-card">… went <del>to the beach</del> <ins>ice skating</ins></div> : <p className="wn-see-empty">Your preview appears here. Nothing changes until you apply.</p>}
    seeLabel={ran ? '1 change' : 'Preview'}
    actions={<><button type="button" className="btn" onClick={() => setRan(true)}>Try again</button><button type="button" className="btn primary" onClick={onClose}>Apply 1 change</button></>} />;
}

function Picker({ onClose }: { onClose: () => void }) {
  const [k, setK] = useState<'mine' | 'upload' | 'hub'>('mine');
  return <AddWindow title="Add a PDF" sources={[{ k: 'mine', label: 'My Files', icon: 'folder', about: 'PDFs you have used before' }, { k: 'upload', label: 'Upload', icon: 'upload', about: 'From your computer or phone' }, { k: 'hub', label: 'Resource Hub', icon: 'bank', about: 'Worksheets ready to use' }]} source={k} onSource={setK} onClose={onClose}
    status="1 chosen · 2 pages" options={<><button type="button" className="btn" onClick={onClose}>Cancel</button><button type="button" className="btn primary" onClick={onClose}>Add 2 pages</button></>}>
    {k === 'mine' ? <input className="input" type="search" aria-label="Search my PDFs" placeholder="Search my PDFs" /> : k === 'upload' ? <p>Drop a PDF here.</p> : <p>Worksheets ready to use.</p>}
  </AddWindow>;
}

function Gallery() {
  const [open, setOpen] = useState('');
  const close = () => setOpen('');
  return <main style={{ padding: 32, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
    {['steady', 'people', 'assist', 'picker'].map((k) => <button key={k} type="button" className="btn" onClick={() => setOpen(k)}>Open {k}</button>)}
    <button type="button" className="btn" onClick={() => showToast('SuiteScript copied')}>Show a toast</button>
    {open === 'steady' && <Steady onClose={close} />}
    {open === 'people' && <People onClose={close} />}
    {open === 'assist' && <Assist onClose={close} />}
    {open === 'picker' && <Picker onClose={close} />}
    <ToastHost />
  </main>;
}
createRoot(document.getElementById('root')!).render(<Gallery />);
