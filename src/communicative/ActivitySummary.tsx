// A short summary inside the task (tracker 4.07, board 10): Find someone who, surveys and cue cards show
// one header (what it is, how it's set up, Preview, Edit and •••) and, away from editing, the items as
// learners will read them, in two columns, with the useful language at the foot. Editing puts the items
// first, then the settings, then what is left to do.
import type { NodeViewProps } from '@tiptap/react';
import type { ReactNode } from 'react';
import { Grip } from '../editor/nodes';
import { useImageSrc } from '../editor/PackNode';
import { Chevron } from '../components/Chevron';
import { UiIcon } from '../components/UiIcon';
import { openMenuAt } from '../components/ContextMenu';
import './activitySummary.css';
import { ACTIVITY_LABELS, plainText, type ActivityConfig, type ActivityIssue, type ActivityItem, type ActivityKind } from './model';
import { itemHasContent, itemWord, summaryChips } from './summary';

const KIND_ICON: Partial<Record<ActivityKind, string>> = { findSomeone: 'groups', survey: 'poll', cue: 'pick' };
/** How many items show before “and 4 more”. */
const SHOWN = 8;

type HeaderProps = {
  c: ActivityConfig; issues: ActivityIssue[]; active: boolean; editor: NodeViewProps['editor']; getPos: NodeViewProps['getPos'];
  ideas?: ReactNode; onPreview: (paper: boolean) => void; onEdit: () => void; onDone: () => void; onRemove: () => void;
};

/** One header for the activity, the same at rest and while editing (board 10, 1 and 2). */
export function SummaryHeader({ c, issues, active, editor, getPos, ideas, onPreview, onEdit, onDone, onRemove }: HeaderProps) {
  const more = (el: HTMLElement) => openMenuAt(el, [{ label: 'Delete', icon: 'trash', danger: true, onClick: onRemove }]);
  const editable = editor.isEditable;
  return <div className="ca-sum-head" contentEditable={false}>
    <Grip editor={editor} getPos={getPos} />
    <span className="ca-sum-icon" aria-hidden="true"><UiIcon name={KIND_ICON[c.kind] ?? 'task'} size={16} /></span>
    <span className="block-label ca-sum-name">{ACTIVITY_LABELS[c.kind]}</span>
    <span className="ca-sum-chips">{summaryChips(c).map(chip => <span key={chip}>{chip}</span>)}{!active && issues.length > 0 && <span className="warm" title={issues[0].message}>{issues.length === 1 ? 'One thing to finish' : `${issues.length} things to finish`}</span>}</span>
    {/* The actions never open the card by accident: the summary under them does that. */}
    <span className="ca-sum-actions" onMouseDown={event => event.stopPropagation()}>
      {ideas}
      {active ? <>
        <button type="button" className="btn small-btn" onClick={() => onPreview(false)}><UiIcon name="present" size={14} />Preview on screen</button>
        <button type="button" className="btn small-btn" onClick={() => onPreview(true)}><UiIcon name="print" size={14} />Preview on paper</button>
        {editable && <button type="button" className="btn small-btn icon-only" aria-label={`More for this ${ACTIVITY_LABELS[c.kind].toLowerCase()}`} aria-haspopup="menu" onClick={event => more(event.currentTarget)}><UiIcon name="more" size={16} /></button>}
        <button type="button" className="btn small-btn primary ca-sum-done" onClick={onDone}>Done</button>
      </> : <>
        <button type="button" className="btn small-btn" aria-haspopup="menu" onClick={event => openMenuAt(event.currentTarget, [{ label: 'Preview on screen', icon: 'present', onClick: () => onPreview(false) }, { label: 'Preview on paper', icon: 'print', onClick: () => onPreview(true) }])}><UiIcon name="videoEye" size={14} />Preview<Chevron /></button>
        {editable && <button type="button" className="btn small-btn" onClick={onEdit}><UiIcon name="edit" size={14} />Edit</button>}
        {editable && <button type="button" className="btn small-btn icon-only" aria-label={`More for this ${ACTIVITY_LABELS[c.kind].toLowerCase()}`} aria-haspopup="menu" onClick={event => more(event.currentTarget)}><UiIcon name="more" size={16} /></button>}
      </>}
    </span>
  </div>;
}

function ItemPicture({ classId, item }: { classId: string; item: ActivityItem }) {
  const src = useImageSrc(classId, item.picture?.src ?? '');
  return src ? <img className="ca-sum-pic" src={src} alt={item.picture?.alt ?? ''} style={{ objectFit: item.picture?.fit ?? 'cover', objectPosition: item.picture?.position ?? '50% 50%' }} /> : null;
}

const CARD_TYPES: Record<string, string> = { character: 'Character', information: 'Information', secret: 'Secret objective', opinion: 'Opinion', problem: 'Problem' };

/** What learners will see, at rest (board 10, 3 and 4). Before there are any items, how to add them. */
export function SummaryBody({ c, classId, ideas = 0, editable = true }: { c: ActivityConfig; classId: string; ideas?: number; editable?: boolean }) {
  const items = c.items.filter(itemHasContent);
  const shown = items.slice(0, SHOWN);
  if (!items.length) return <div className="ca-sum-body"><p className="ca-sum-empty">Nothing written yet.{editable ? ` Choose Edit to add your ${itemWord(c.kind)}${ideas ? ', or start from Ideas from the Resource Hub' : ''}.` : ''}</p></div>;
  const useful = (c.settings.useful ?? '').split(/\n+|\s+·\s+/).map(line => line.trim()).filter(Boolean);
  return <div className="ca-sum-body">
    <ol className={`ca-sum-items ca-sum-${c.kind}`}>{shown.map((item, n) => {
      const text = c.kind === 'cue' ? plainText(item.content) : '';
      return <li key={item.id}>
        <span className="ca-sum-n">{n + 1}</span>
        {item.picture?.src && <ItemPicture classId={classId} item={item} />}
        <span className="ca-sum-words">
          {item.title.trim() ? <span className="ca-sum-title">{item.title}</span> : !item.picture?.src && <span className="ca-sum-title ca-sum-quiet">A picture or sound, no words</span>}
          {c.kind === 'survey' && !!item.options?.length && <small>{item.options.join(' · ')}</small>}
          {c.kind === 'cue' && <small>{[CARD_TYPES[item.cardType ?? 'character'], text && text !== item.title ? text : ''].filter(Boolean).join(' · ')}</small>}
        </span>
      </li>;
    })}</ol>
    {items.length > SHOWN && <p className="ca-sum-more">and {items.length - SHOWN} more</p>}
    {useful.length > 0 && <p className="ca-sum-useful"><b>Useful language</b><span>{useful.join(' · ')}</span></p>}
  </div>;
}
