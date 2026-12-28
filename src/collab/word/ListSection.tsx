import type { Editor } from '@tiptap/react';
import { useEffect, useState } from 'react';
import { PCheck, PSection } from '../../editor/ElementPanel';
import { listLabel, parseListStart } from '../../lib/listLabel';
import type { Layout } from '../documentLayout';
import { BULLETS, HEAD_SCHEMES, LIST_TYPES, numbersOf, SCHEMES, schemeType, type Scheme } from '../numbering';
import { Pick } from '../paneFields';
import { listNow, setBullet, setHeadNum, setListStart, setNumbering } from './listStyles';
import type { ListType } from '../../lib/listLabel';

// Bullets and numbering in a document's pane: there when the cursor is in a list, or in a heading.
export function ListSection({ editor, layout, setLayout, canEdit }: { editor: Editor; layout: Layout; setLayout: (p: Partial<Layout>) => void; canEdit: boolean }) {
  const list = listNow(editor), head = editor.state.selection.$from.parent, inHead = head.type.name === 'heading' && canEdit;
  if (!list && !inHead) return null;
  return (
    <>
      {list && !list.ordered && <PSection title="Bullets">
        <div className="text-tools" role="radiogroup" aria-label="Bullet">
          {BULLETS.map((b) => { const on = (list.bullet || 'disc') === b.k; return <button key={b.k} type="button" role="radio" aria-checked={on} aria-label={b.label} data-tip={b.label} className={'tool tp-bullet' + (on ? ' on' : '')} onClick={() => setBullet(editor, b.k)}>{b.mark}</button>; })}
        </div>
      </PSection>}
      {list?.ordered && <PSection title="Numbering">
        <Pick label="Numbers" value={list.scheme ?? list.type} options={[...LIST_TYPES.map((t) => [t.k, t.label] as [string, string]), ...SCHEMES.map((s) => [s.k, s.label + ' (levels)'] as [string, string])]} set={(v) => setNumbering(editor, v as Scheme | ListType)} />
        <StartAt label="First number" value={list.start} type={list.scheme ? schemeType(list.scheme, 0) : list.type} disabled={list.follow} set={(start, listType) => setListStart(editor, { start, ...(list.scheme ? {} : { listType }) })} />
        <PCheck on={list.follow} disabled={!list.canFollow} set={(on) => setListStart(editor, on ? { follow: true } : { follow: false, start: 1 })}>Continue from the previous list</PCheck>
      </PSection>}
      {inHead && <PSection title="Heading numbers">
        <Pick label="Number the headings" value={layout.headNumbers ?? ''} options={[['', 'No numbers'], ...HEAD_SCHEMES.map((s) => [s.k, s.label] as [string, string])]} set={(v) => setLayout({ headNumbers: v || null })} />
        {layout.headNumbers && <>
          <PCheck on={head.attrs.headNum !== 'off'} set={(on) => setHeadNum(editor, on ? null : 'off')}>Number this heading</PCheck>
          {head.attrs.headNum !== 'off' && <StartAt label="Start again at" type="1" empty value={head.attrs.headNum ? Number(head.attrs.headNum) : null} now={numbersOf(editor.state.doc, layout.headNumbers).heads.get(editor.state.selection.$from.before())?.label} set={(n) => setHeadNum(editor, String(n))} clear={() => setHeadNum(editor, null)} />}
        </>}
      </PSection>}
    </>
  );
}
// Where numbers start: 4, d or iv. Left empty, where that is allowed, they go on.
function StartAt({ label, value, type, disabled, empty, now, set, clear }: { label: string; value: number | null; type: string; disabled?: boolean; empty?: boolean; now?: string; set: (n: number, type: ListType) => void; clear?: () => void }) {
  const cur = value === null ? '' : listLabel(value, type), [v, setV] = useState(cur);
  useEffect(() => setV(cur), [cur]);
  const apply = () => {
    if (v === cur) return;
    if (!v.trim() && empty) return clear?.();
    const p = parseListStart(v, type);
    if (p) set(p.start, p.listType); else setV(cur);
  };
  return (
    <label className="el-field"><span className="el-label">{label}</span>
      <input className="tp-start" aria-label={label} value={v} disabled={disabled} placeholder={empty ? `Continues${now ? ` (${now})` : ''}` : '1'} onChange={(e) => setV(e.target.value)} onBlur={apply} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); apply(); } }} />
    </label>
  );
}
