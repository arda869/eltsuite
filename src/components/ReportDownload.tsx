import { useRef, useState } from 'react';
import { usePhone } from '../lib/useMedia';
import { PhoneSheet, SheetRow } from './phone/PhoneSheet';
import { useDismiss } from '../lib/useDismiss';
import { saveCsv, saveDocx, savePdf, saveXlsx, type Report } from '../lib/reportFiles';
import { MARKING_AGAIN } from '../lib/markingAgain';
import { UiIcon } from './UiIcon';

const WAYS: [label: string, hint: string, icon: string, save: (r: Report, accent: string) => unknown][] = [
  ['PDF', 'A page to share or print', 'print', savePdf],
  ['Excel', 'A spreadsheet', 'download', saveXlsx],
  ['Word', 'A document to change', 'download', saveDocx],
  ['CSV', 'For another program', 'download', (r) => saveCsv(r)],
];
/** On a phone: which file, in a sheet. */
export function ReportSheet({ make, accent, onClose, pages }: { make: () => Report; accent: string; onClose: () => void; pages?: boolean }) {
  return <PhoneSheet title="Download the report" onClose={onClose}>{WAYS.filter(([label]) => !pages || label === 'PDF' || label === 'Word').map(([label, hint, icon, save]) => <SheetRow key={label} icon={icon} label={label} hint={hint} onClick={() => { onClose(); void save(make(), accent); }} />)}</PhoneSheet>;
}

// One Download button for every report: Excel, PDF, Word or CSV, in the class colour.
export function ReportDownload({ make, disabled, marking, label = 'Download', small, pages }: { /** Its scores are being worked out again, so it waits. */ marking?: boolean; make: () => Report; disabled?: boolean; label?: string; small?: boolean; /** Only the files with pages: PDF and Word. */ pages?: boolean }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false), phone = usePhone();
  const ref = useDismiss<HTMLSpanElement>(open, () => setOpen(false));
  const here = useRef<HTMLButtonElement>(null);
  const accent = () => {
    const v = getComputedStyle(here.current ?? document.documentElement).getPropertyValue('--accent').trim();
    const x = document.createElement('canvas').getContext('2d');
    if (!x) return '#b8744e';
    x.fillStyle = v || '#b8744e';
    return x.fillStyle.startsWith('#') ? x.fillStyle : '#b8744e';
  };
  const run = async (f: (r: Report, a: string) => unknown) => {
    setOpen(false);
    setBusy(true);
    try {
      await f(make(), accent());
    } finally {
      setBusy(false);
    }
  };
  return (
    <span className="cd-dl rp-dl" ref={ref}>
      <button ref={here} type="button" className={small ? 'btn small-btn' : 'btn'} disabled={disabled || busy || marking} onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <UiIcon name="import" size={14} /> {busy ? 'Preparing…' : marking ? MARKING_AGAIN : label}
      </button>
      {open && phone && <ReportSheet make={make} pages={pages} accent={accent()} onClose={() => setOpen(false)} />}
      {open && !phone && (
        <span className="cd-dl-menu" role="menu">
          {!pages && <button type="button" role="menuitem" onClick={() => run(saveXlsx)}>
            Excel (.xlsx)
          </button>}
          <button type="button" role="menuitem" onClick={() => run(savePdf)}>
            PDF (print or save)
          </button>
          <button type="button" role="menuitem" onClick={() => run(saveDocx)}>
            Word (.docx)
          </button>
          {!pages && <button type="button" role="menuitem" onClick={() => run((r) => saveCsv(r))}>
            CSV
          </button>}
        </span>
      )}
    </span>
  );
}
