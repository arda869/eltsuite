import type { Editor } from '@tiptap/core';
import { PHint, PRow, PRows } from '../editor/ElementPanel';
import { useImageSrc } from '../editor/PackNode';
import { useEditorClass } from '../editor/context';
import { newId } from '../lib/tasks';
import { setSpotPicture } from './activityEdits';
import { ActivityPictureSettings } from './ActivityPictureSettings';
import { versionLetter, type ActivityConfig, type ActivitySettings } from './model';
import { SpotSurface } from './SpotSurface';

// Spot the difference, in the activity's tab: each learner's picture, then where picture B is different. The
// differences are marked on the same picture surface learners mark theirs on, so the keyboard way is the same.

const at = (v: number) => Math.round(v * 10) / 10;

export function SpotPanel({ c, half, editor, pos, set }: { c: ActivityConfig; /** Learner A’s or B’s picture alone, when that version of the task is chosen. */ half: 'A' | 'B' | undefined; editor: Editor; pos: number; set: (patch: Partial<ActivitySettings>) => void }) {
  const { classId } = useEditorClass();
  const b = c.settings.versions?.[1]?.picture, url = useImageSrc(classId, b?.src ?? '');
  const marks = c.settings.differences ?? [], put = (differences: NonNullable<ActivitySettings['differences']>) => set({ differences });
  const mark = (x: number, y: number) => put(marks.some(d => d.x === x && d.y === y) ? marks.filter(d => d.x !== x || d.y !== y) : [...marks, { id: newId(), x: at(x), y: at(y), radius: 5, label: `Difference ${marks.length + 1}` }]);
  const shown = c.items.slice(0, 2).map((item, n) => ({ item, n })).filter(({ n }) => !half || n === (half === 'B' ? 1 : 0));
  return <>
    {shown.length > 0 && <section className="el-sec" aria-label={half ? `Learner ${half}’s picture` : 'The two pictures'}>
      <h4 className="el-sec-title">{half ? `Learner ${half}’s picture` : 'The two pictures'}</h4>
      <div className="el-sec-body">
        {shown.map(({ item, n }) => <ActivityPictureSettings key={item.id} label={`Picture ${versionLetter(n)}`} words={`Description of picture ${versionLetter(n)}`} picture={item.picture} about="" onChange={picture => setSpotPicture(editor, pos, n, picture)} />)}
      </div>
    </section>}
    <section className="el-sec" aria-label="The differences">
      <h4 className="el-sec-title">The differences</h4>
      <div className="el-sec-body">
        {!url ? <PHint>Add both pictures first. Then mark where picture B is different.</PHint> : <>
          <div className="el-field ca-pane-spot">
            <span className="el-label" aria-hidden="true">Press picture B wherever it is different</span>
            <SpotSurface label="Picture B" enabled points={Object.fromEntries(marks.map(d => [d.id, d]))} onMark={mark}>
              <img src={url} alt="" draggable={false} style={{ objectFit: b?.fit ?? 'cover', objectPosition: b?.position ?? '50% 50%' }} />
            </SpotSurface>
          </div>
          {marks.length > 0 && <PRows label="Their names">
            {marks.map((d, i) => <PRow key={d.id} n={i + 1} name="difference" onRemove={() => put(marks.filter(x => x.id !== d.id))}>
              <input value={d.label} aria-label={`Name of difference ${i + 1}`} onChange={e => put(marks.map(x => (x.id === d.id ? { ...x, label: e.target.value } : x)))} />
            </PRow>)}
          </PRows>}
          <PHint>{marks.length ? 'Another picture, or another fit, clears the marks.' : 'Learners look for these. Mark at least one.'}</PHint>
        </>}
      </div>
    </section>
  </>;
}
