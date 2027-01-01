import { useEffect } from 'react';
import { NSelect } from '../components/Select';
import type { DocRole } from '../lib/sharedDocs';
import { docWrites, type DocWay } from './give';
import { useHasComments } from '../collab/commentReaders';

// How learners use what a teacher puts in a class: the same choices in the class's own window and in the app's “Add to a class”.

const DOES: [DocRole, string][] = [['view', 'Only read it'], ['suggest', 'Suggest changes and comment'], ['edit', 'Write in it']];
const SAYS: Record<string, string> = {
  view: 'Learners open the document and read it.',
  class: 'Everyone in the class works in the same document. They hand in when they finish.',
  group: 'Each group gets a copy of its own, with the words that are in the document now. They hand in when they finish.',
  solo: 'Each learner gets a copy of their own, with the words that are in the document now. They hand in when they finish.',
};
/** `docKey`: the document itself, when it is the one learners open and not a copy, which has no comments. */
export function DocHow({ way, set, disabled, docKey }: { way: DocWay; set: (w: DocWay) => void; disabled?: boolean; docKey?: string }) {
  const writes = docWrites(way.role), said = useHasComments(docKey);
  return <>
    <div className="xt-two">
      <label className="field"><span>What learners do</span>
        <NSelect value={way.role} disabled={disabled} onChange={(e) => set({ ...way, role: e.target.value as DocRole })}>{DOES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</NSelect>
      </label>
      {writes && <label className="field"><span>Who writes together</span>
        <NSelect value={way.scope} disabled={disabled} onChange={(e) => set({ ...way, scope: e.target.value as DocWay['scope'] })}><option value="class">The whole class</option><option value="group">Each group</option><option value="solo">Each learner, then their group</option></NSelect>
      </label>}
    </div>
    <p className="xt-note">{SAYS[writes ? way.scope : 'view']}</p>
    {said && writes && way.scope === 'class' && <p className="xt-note" role="status">This document has comments, and learners can read them. With “Only read it” they can’t.</p>}
  </>;
}

/** `read`: everybody reads the same PDF. `copy`: each learner writes on a copy and hands it in. */
export type PdfWay = 'read' | 'copy';
const PDF: [PdfWay, string, string][] = [['read', 'Everyone reads it', 'Learners open the PDF and read it. There’s nothing to hand in.'], ['copy', 'Each learner writes on a copy', 'They write on their own copy and hand it in to you.']];
export function PdfHow({ way, set, disabled }: { way: PdfWay; set: (w: PdfWay) => void; disabled?: boolean }) {
  return (
    <div className="field"><span id="bs-pdf">What learners do</span>
      <div className="wlb-cards" role="radiogroup" aria-labelledby="bs-pdf">
        {PDF.map(([k, name, about]) => <button key={k} type="button" role="radio" aria-checked={way === k} disabled={disabled} onClick={() => set(k)}><b>{name}</b><small>{about}</small></button>)}
      </div>
    </div>
  );
}

export function ScriptHow({ on, set, disabled }: { on: boolean; set: (v: boolean) => void; disabled?: boolean }) {
  return <label className="switch-row"><span>Learners can read the script</span><input type="checkbox" className="switch" checked={on} disabled={disabled} onChange={() => set(!on)} /></label>;
}
/** Nothing is handed in, so a date typed before goes. */
export function useNoDate(dated: boolean, clear: () => void) {
  useEffect(() => { if (!dated) clear(); }, [dated]); // eslint-disable-line react-hooks/exhaustive-deps
}
