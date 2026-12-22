import type { JSONContent } from '@tiptap/react';
import { useEffect, useRef } from 'react';
import { CardField } from './CardEditor';
import { cellPicture, cellTools, type GridColumn } from './ItemGrid';
import { boardSpecialLabel, type ActivityItem, type ActivityPicture } from './model';
import { StartFinishArt } from './startFinish';

// The items as cards: the same card editor as the table's cells, a card for each item. Words with
// their marks and, where the field can hold one, a picture (src/communicative/CardEditor.tsx).

export function ItemCards({ columns, items, noun, onChange, onPicture, onRemove, removable, fixed, addLabel, onAdd, canAdd = true, letters = false }: {
  columns: GridColumn[]; items: ActivityItem[]; noun: string;
  onChange: (row: number, key: string, text: string, doc: JSONContent | null) => void;
  onPicture: (row: number, key: 'picture' | 'matchPicture', picture: ActivityPicture | undefined) => void;
  onRemove: (row: number) => void; removable: boolean; fixed: (row: number) => boolean;
  addLabel: string; onAdd: () => void; canAdd?: boolean;
  /** Cards are versions (cue cards): A, B, C in place of 1, 2, 3. */ letters?: boolean;
}) {
  const fields = columns.filter(c => c.rich);
  // Words there when the cards open (a lesson opened again) wait to make their editors until they come near the
  // screen; empty fields and cards added later make theirs at once.
  const opening = useRef(true); useEffect(() => { opening.current = false; }, []);
  return <div className="cv">
    <div className="cv-grid" role="list" aria-label={`${noun[0].toUpperCase()}${noun.slice(1)}s`}>
      {items.map((item, r) => {
        const special = item.special === 'start' || item.special === 'finish' ? item.special : null;
        const place = `${noun} ${r + 1}`;
        return <div key={item.id} role="listitem" className={`cv-card ${special ? 'sf-sq sf-' + special : ''} ${fields.length > 1 ? 'cv-many' : ''}`} aria-label={place}>
          {special ? <StartFinishArt special={special} /> : <span className="cv-n" aria-hidden="true">{letters ? String.fromCharCode(65 + (r % 26)) : r + 1}</span>}
          {special && <span className="sf-word">{boardSpecialLabel(item)}</span>}
          {fields.map((col, n) => {
            const tools = cellTools(col, item)!;
            return <div key={col.key} className={`cv-field ${n ? 'cv-more' : 'cv-main'}`}>
              {(n > 0 || fields.length > 1) && <span className="cv-label">{col.label}</span>}
              <CardField lazy={opening.current && !!(col.get(item) ?? '').trim()} tools={tools} name={place} label={`${col.label}, ${place}`} placeholder={special ? (special === 'start' ? 'Everyone starts here' : 'First here wins') : col.placeholder}
                doc={special ? null : col.doc?.(item) ?? null} text={special && col.key === 'title' ? ((item.title ?? '').trim() && !/^(start|finish)$/i.test(item.title.trim()) ? item.title : '') : col.get(item)}
                onChange={(doc, text) => onChange(r, col.key, special && col.key === 'title' ? (text || boardSpecialLabel(item)) : text, special ? null : doc)}
                picture={tools === 'card' ? cellPicture(col, item) : undefined}
                onPicture={tools === 'card' && col.picture ? p => onPicture(r, col.picture!, p) : undefined} />
            </div>;
          })}
          {removable && !fixed(r) && <button type="button" className="cv-x" tabIndex={-1} aria-label={`Delete ${place}`} title={`Delete ${place}`} onClick={() => onRemove(r)}>×</button>}
        </div>;
      })}
    </div>
    {canAdd && <button type="button" className="btn dashed cv-add" onClick={onAdd}>{addLabel}</button>}
  </div>;
}
