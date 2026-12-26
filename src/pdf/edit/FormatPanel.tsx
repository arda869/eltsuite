import { useEffect, useRef, useState } from 'react';
import { keyLabel } from '../../lib/keys';
import { INK_COLORS } from '../colours';
import { SHIPPED } from './fontChoice';
import { regap } from './gaps';
import { textOf, wordChanges } from './runs';
import { wasOf } from './scan';
import { CLASH, toggle } from './TextLayer';
import type { Align } from './blocks';
import type { TextEditing } from './useTextEditing';

// The controls for the block being changed. It stands on its own, so it can go in any side panel.

const Ic = ({ d, size = 17 }: { d: string; size?: number }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
const COLOURS = [...INK_COLORS.filter((c) => c.k !== 'amber'), { k: 'red', c: '#a4473b', label: 'Red' }, { k: 'green', c: '#3f7a4f', label: 'Green' }, { k: 'white', c: '#ffffff', label: 'White' }];
const ALIGN: { k: Align; label: string; d: string }[] = [
  { k: 'left', label: 'Align left', d: 'M4 6h16M4 10h10M4 14h16M4 18h8' },
  { k: 'center', label: 'Centre', d: 'M4 6h16M7 10h10M4 14h16M8 18h8' },
  { k: 'right', label: 'Align right', d: 'M4 6h16M10 10h10M4 14h16M12 18h8' },
  { k: 'justify', label: 'Justify', d: 'M4 6h16M4 10h16M4 14h16M4 18h16' },
];
const PROBLEM: Record<string, string> = {
  restricted: 'Whoever made this PDF has locked it, so its words can’t be changed. You can still add text boxes, highlights and comments on top.',
  encrypted: 'This PDF is protected with a password, so its words can’t be changed. You can still add text boxes, highlights and comments on top.',
  password: 'This PDF is protected with a password, so its words can’t be changed. You can still add text boxes, highlights and comments on top.',
  damaged: 'Part of this PDF is damaged, so we can’t change its words safely. You can still add text boxes, highlights and comments on top.',
};

export function FormatPanel({ te, onClose, onReadText, reading, onTextBox, onClean }: { onClean?: () => void; reading?: boolean; te: TextEditing; onClose: () => void; onReadText?: () => void; onTextBox?: () => void }) {
  const cur = te.near.includes(te.chosen?.page ?? -1) ? te.pages[te.chosen!.page] : undefined;
  const here = te.pages[te.cur];
  return (
    <aside className="pte-panel" aria-label="Edit text">
      <header><Ic d="M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 3L8 18.5zM14.5 6l3 3" /><h2>Edit text</h2><button type="button" className="ne-btn" aria-label="Close Edit text" data-tip="Close (Esc)" onClick={onClose}><Ic d="M6 6l12 12M18 6 6 18" /></button></header>
      {te.problem ? (
        <div className="pte-say" role="status">
          <p>{PROBLEM[te.problem] ?? 'We couldn’t read the words of this PDF just now. Check your connection and try again. Your PDF is safe.'}</p>
          {!PROBLEM[te.problem] && <button type="button" className="btn small-btn" onClick={te.setProblemAgain}>Try again</button>}
        </div>
      ) : te.block && te.draft ? <Paragraph te={te} /> : te.picture && cur ? <PictureControls te={te} /> : !here ? <p className="pte-lead" role="status">Finding the words on this page…</p>
        : here.kind === 'scan' && (!here.read || !here.blocks.length || (here.conf ?? 100) < POOR) ? (
          <div className="pte-say" role="status">
            {!here.read ? <p>{reading ? 'Reading the words on this scanned page… You can change them in a moment.' : 'This page is a scan: a picture of a page. Read the text first, then you can change its words.'}</p>
              : !here.blocks.length ? <p>We didn’t find any words on this page. To write something, put a text box on top.</p>
              : <p>We couldn’t read this page well. It may be faint, crooked, on its side, in handwriting, or in a language we can’t read yet. We read English best. Click a line to type it again, or put a text box on top.</p>}
            {onClean && (here.conf ?? 100) < POOR && <p>Clean up a scan makes a grey or crooked page clear.</p>}
            <span className="pte-row">{onReadText && !here.read && !reading && <button type="button" className="btn small-btn primary" onClick={onReadText}>Read the text</button>}{onClean && <button type="button" className="btn small-btn" onClick={onClean}>Clean up a scan</button>}{onTextBox && <button type="button" className="btn small-btn" onClick={onTextBox}>Add a text box</button>}</span>
          </div>
        ) : !here.blocks.length ? <p className="pte-lead">There are no words to change on this page.</p>
        : here.kind === 'scan' ? (
          <div className="pte-say">
            <p className="pte-lead">Click any line on this scanned page and type.</p>
            <p className="hint">The old words are covered with the colour of the paper, and yours are written on top in a font like theirs. Words you don’t change stay as they were scanned.{here.blocks.some((b) => b.scan?.unsure && !b.scanEdit) ? ' A dotted line shows words we may have read wrongly.' : ''}</p>
          </div>
        ) : <p className="pte-lead">Click any words on the page and type. If they get too long for their place, we make the letters a little smaller.</p>}
      {!te.problem && (here?.kind !== 'scan' || here.read) && (
        <footer>
          {te.edits.length > 0 && <button type="button" className="btn small-btn" onClick={() => void te.revert()}>Go back to the original</button>}
          <p className="hint">The PDF you uploaded is kept as it was, and people you share this file with may still be able to get it. {here?.kind === 'scan' ? 'On a scan, the old words are still in the picture, under the cover. ' : ''}Don’t use Edit text to hide private details.</p>
        </footer>
      )}
    </aside>
  );
}

const POOR = 50; // how surely a page was read, out of 100, before its lines are worth clicking
function Paragraph({ te }: { te: TextEditing }) {
  const b = te.block!, d = te.draft!, r = te.look()!;
  const [old, setOld] = useState<string | null>(null);
  const { original } = te;
  useEffect(() => { let live = true; setOld(null); void original(b.page, b.id).then((t) => live && setOld(t)).catch(() => {}); return () => { live = false; }; }, [b.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const [seen, setSeen] = useState('');
  const { scanned } = te;
  useEffect(() => { let live = true; setSeen(''); if (b.scan) void scanned().then((p) => live && setSeen(p)).catch(() => {}); return () => { live = false; }; }, [b.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const keep = (e: React.MouseEvent) => e.preventDefault();
  // Shown to one decimal place; the paragraph’s own spacing keeps its exact value.
  const spacing = +(d.lead / b.size).toFixed(2), short = (v: number) => v.toFixed(1), spaces = [spacing, +(b.lead / b.size).toFixed(2), 1, 1.2, 1.3, 1.5, 2].filter((v, i, l) => l.findIndex((x) => short(x) === short(v)) === i).sort((x, y) => x - y);
  const size = (by: number) => {
    const z = Math.max(4, by > 0 ? Math.floor(r.size + 1) : Math.ceil(r.size - 1)), [from, to] = te.range.current;
    te.dress({ z });
    if (from >= to || (from === 0 && to >= textOf(d.runs).length)) te.shape({ lead: (d.lead * z) / r.size });
  };
  const changes = old === null ? [] : wordChanges(old, textOf(b.edit?.gaps && b.edit.full ? regap(d.runs, b.edit.full, b.edit.gaps).full : d.runs));
  const note = te.made?.note, clash = te.made?.clash, none = te.made?.noLetters ?? [];
  return (
    <>
      {(clash || none.length > 0) && (
        <div className="pte-warn" role="status">
          <p>{none.length ? `None of our fonts has ${none.slice(0, 4).map((c) => `“${c}”`).join(', ')}. Take it out, and the rest is saved.` : CLASH[clash!]}</p>
          {!none.length && clash !== 'picture' && <button type="button" className="btn small-btn" onMouseDown={keep} onClick={() => void te.fit()}>Make it fit</button>}
        </div>
      )}
      {b.scan && seen && <><h3>On the page</h3><img className="pte-seen" src={seen} alt={`The scanned line: ${wasOf(b.scan)}`} />{b.scan.unsure && !b.scanEdit && <p className="hint">We may have read this line wrongly. Check it against the scan.</p>}</>}
      <h3>{b.scan ? 'This line' : 'This paragraph'}</h3>
      <select aria-label="Font" value={r.font ?? ''} onChange={(e) => te.dress({ f: e.target.value || undefined })}>
        <option value="">{b.scan ? 'Like the scan' : 'The page’s own font'}</option>
        {SHIPPED.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
      </select>
      <div className="pte-row">
        <span className="pte-size" role="group" aria-label="Size">
          <button type="button" aria-label="Smaller" onMouseDown={keep} onClick={() => size(-1)}><Ic d="M6 12h12" size={14} /></button>
          <output aria-label="Size">{+r.size.toFixed(1)}</output>
          <button type="button" aria-label="Bigger" onMouseDown={keep} onClick={() => size(1)}><Ic d="M6 12h12M12 6v12" size={14} /></button>
        </span>
        <span className="pte-btns" role="group" aria-label="Style">
          <button type="button" className={r.bold ? 'on' : ''} aria-pressed={r.bold} aria-label="Bold" data-tip={`Bold (${keyLabel('Mod+B')})`} onMouseDown={keep} onClick={() => toggle(te, 'b')}><b>B</b></button>
          <button type="button" className={r.italic ? 'on' : ''} aria-pressed={r.italic} aria-label="Italic" data-tip={`Italic (${keyLabel('Mod+I')})`} onMouseDown={keep} onClick={() => toggle(te, 'i')}><i>I</i></button>
          <button type="button" className={r.u ? 'on' : ''} aria-pressed={r.u} aria-label="Underline" data-tip={`Underline (${keyLabel('Mod+U')})`} onMouseDown={keep} onClick={() => toggle(te, 'u')}><u>U</u></button>
        </span>
      </div>
      <div className="pte-row pte-cols" role="group" aria-label="Colour">
        <button type="button" className={'pdf-sw ink' + (!r.colour ? ' on' : '')} aria-pressed={!r.colour} style={{ background: r.own }} aria-label="The page’s own colour" data-tip="The page’s own colour" onMouseDown={keep} onClick={() => te.dress({ c: undefined })} />
        {COLOURS.map((c) => <button key={c.k} type="button" className={'pdf-sw ink' + (r.colour === c.c ? ' on' : '')} aria-pressed={r.colour === c.c} style={{ background: c.c }} aria-label={c.label} data-tip={c.label} onMouseDown={keep} onClick={() => te.dress({ c: c.c })} />)}
      </div>
      {!b.scan && <><div className="pte-btns" role="radiogroup" aria-label="Alignment">
        {ALIGN.map((a) => <button key={a.k} type="button" role="radio" aria-checked={d.align === a.k} className={d.align === a.k ? 'on' : ''} aria-label={a.label} data-tip={a.label} onMouseDown={keep} onClick={() => te.shape({ align: a.k })}><Ic d={a.d} /></button>)}
      </div>
      <label className="pte-lines"><span>Space between lines</span><select value={spacing} onChange={(e) => te.shape({ lead: +e.target.value * b.size })}>{spaces.map((s) => <option key={s} value={s}>{short(s)}</option>)}</select></label></>}
      {note && <p className="pte-font" role="status">{note.missing.length ? `This PDF doesn’t have ${note.missing.length === 1 ? 'the letter' : 'the letters'} ${note.missing.slice(0, 4).map((c) => `“${c}”`).join(', ')} in its font. We’ve used a close match, ${note.to}, for this paragraph.` : `We’ve used ${note.to}, a close match for this PDF’s font.`}</p>}
      {(changes.length > 0 || b.edit || b.scanEdit) && (
        <>
          <h3>You changed</h3>
          <div className="pte-changed">
            {changes.slice(0, 5).map((c, i) => <p key={i}>{c.old && <del>{c.old}</del>} {c.now && <ins>{c.now}</ins>}</p>)}
            {changes.length > 5 && <p className="hint">and {changes.length - 5} more</p>}
            <button type="button" className="btn small-btn" onClick={te.putBack}><Ic d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11" size={14} /> {changes.length ? 'Put the old words back' : 'Put it back as it was'}</button>
          </div>
        </>
      )}
      <button type="button" className="btn link small pte-del" onClick={te.drop}>Delete this text</button>
    </>
  );
}

function PictureControls({ te }: { te: TextEditing }) {
  const p = te.picture!, page = te.chosen!.page, pick = useRef<HTMLInputElement>(null);
  return (
    <>
      <h3>This picture</h3>
      <p className="pte-lead">Drag it to move it. Drag a corner to make it bigger or smaller.</p>
      <div className="pte-row">
        <button type="button" className="btn small-btn" onClick={() => pick.current?.click()}>Replace</button>
        <button type="button" className="btn small-btn" onClick={() => te.dropPicture(p, page)}>Delete</button>
      </div>
      {p.edit && <button type="button" className="btn link small pte-del" onClick={te.putBack}>Put it back as it was</button>}
      <input ref={pick} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden aria-label="Choose a picture" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void te.replacePicture(p, page, f); }} />
    </>
  );
}
