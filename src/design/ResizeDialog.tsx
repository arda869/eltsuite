import { useMemo, useState } from 'react';
import { useAuth } from '../lib/auth';
import { newId } from '../lib/tasks';
import type { Ctx } from './Editor';
import { DzWindow, PagePreview } from './DzWindow';
import { MAX_SIDE, MIN_SIDE, RESIZE_SIZES, resizedCopy, type ResizedCopy } from './resize';
import { saveAsNewDesign } from './saveCopy';
import { fmtMm } from './units';
import type { Env } from './render';

// Make a resized copy (D01). The design stays as it is: the copy is a new file, the teacher's own and
// shared with no one, made only when they choose "Make the copy". Closing the window makes nothing.

type Choice = (typeof RESIZE_SIZES)[number]['k'] | 'custom';
const SHORT: Record<string, string> = { a4: 'A4', a4l: 'A4 landscape', a3: 'A3', square: 'Square', slide: 'Slide' };
const RULE_TEXT = { clip: 'Words would be cut off', outside: 'Goes past the edge of the page', 'min-text': 'Kept at the smallest text size' } as const;

export function ResizeDialog({ cx, measure, onClose }: { cx: Ctx; measure: Parameters<typeof resizedCopy>[2]['measure']; onClose: () => void }) {
  const { user, profile } = useAuth();
  const p = cx.page;
  const first = RESIZE_SIZES.find((s) => !(s.w === p.w && s.h === p.h))!;
  const [choice, setChoice] = useState<Choice>(first.k);
  const [cw, setCw] = useState(String(p.w));
  const [ch, setCh] = useState(String(p.h));
  const [scope, setScope] = useState<'all' | 'page'>(cx.pages.length > 1 ? 'all' : 'page');
  const [fill, setFill] = useState(false);
  const [minRaw, setMinRaw] = useState('12');
  const minText = Math.max(6, Math.min(72, Number(minRaw) || 12));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [made, setMade] = useState('');
  const size = choice === 'custom' ? { w: Math.round(Number(cw)), h: Math.round(Number(ch)) } : RESIZE_SIZES.find((s) => s.k === choice)!;
  const sizeOk = [size.w, size.h].every((n) => Number.isInteger(n) && n >= MIN_SIDE && n <= MAX_SIDE);
  const pages = scope === 'all' ? cx.pages : [p];
  const sizeName = choice === 'custom' ? `${size.w} × ${size.h} px` : SHORT[choice];
  // The copy as it would be made: worked out again whenever a choice changes, saved only on "Make the copy".
  const copy = useMemo<ResizedCopy | null>(() => {
    if (!sizeOk) return null;
    try {
      return resizedCopy(pages, cx.els, { w: size.w, h: size.h, minText, fill, newId: () => newId() + newId(), measure });
    } catch {
      return null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sizeOk, size.w, size.h, minText, fill, scope, cx.els, cx.pages, p.id]);
  const shown = copy ? copy.pages[scope === 'all' ? Math.max(0, cx.pages.indexOf(p)) : 0] : null;
  const env: Env = { imgs: cx.imgs, view: 'all', accent: cx.accent };
  const warnings = copy?.warnings ?? [];
  const toFix = warnings.filter((w) => w.rule !== 'min-text').length;
  const nameOf = (id: string) => {
    const e = copy?.els.find((x) => x.id === id);
    if (!e) return 'Something';
    const words = (e.text ?? '').trim().replace(/\s+/g, ' ');
    if (words) return `“${words.length > 40 ? words.slice(0, 39) + '…' : words}”`;
    return e.name || (e.t === 'image' ? 'A picture' : e.t === 'figure' ? 'A chart or map' : 'A shape');
  };
  const pageNo = (id: string) => (copy?.pages.findIndex((x) => x.id === id) ?? 0) + 1;
  const make = async () => {
    if (!copy || !user) return;
    setBusy(true);
    setError('');
    try {
      const title = `${cx.d.title || 'Design'} – ${sizeName}`;
      setMade(await saveAsNewDesign({ uid: user.uid, name: profile?.displayName || user.displayName || 'Teacher' }, title, { id: cx.d.id, meta: { ...cx.meta, accent: cx.accent, print: cx.print } }, copy));
    } catch {
      setError('We couldn’t make the copy just now. Check your connection and try again. Your design is unchanged.');
    } finally {
      setBusy(false);
    }
  };
  if (made)
    return (
      <DzWindow key="made" id="dz-resize-h" title="Your resized copy is ready" onClose={onClose} className="dz-small" actions={<><button type="button" className="btn" onClick={onClose}>Close</button><a className="btn primary" href={`/doc/${made}`} target="_blank" rel="noopener noreferrer">Open the copy</a></>}>
        <p className="dz-win-note">It’s a new design in My Files, only for you until you share it. This design is unchanged.</p>
        {toFix > 0 && <p className="dz-win-note">{toFix === 1 ? 'There is 1 thing to put right in it' : `There are ${toFix} things to put right in it`}. Open the copy and choose Check to find {toFix === 1 ? 'it' : 'them'}.</p>}
      </DzWindow>
    );
  return (
    <DzWindow
      id="dz-resize-h"
      title="Make a resized copy"
      sub="Everything is fitted to the new size, keeping its shape. This design stays as it is."
      onClose={onClose}
      busy={busy}
      className="dz-resize"
      status={error ? <p className="error" role="alert">{error}</p> : null}
      actions={<><button type="button" className="btn" onClick={onClose} disabled={busy}>Cancel</button><button type="button" className="btn primary" disabled={!copy || busy || !user} onClick={() => void make()}>{busy ? 'Making the copy…' : 'Make the copy'}</button></>}
    >
      <div className="dz-win-cols">
        <div className="dz-win-form">
          <fieldset className="dz-sizes">
            <legend>New size</legend>
            {RESIZE_SIZES.map((s) => (
              <label key={s.k} className={'dz-size' + (choice === s.k ? ' on' : '')}>
                <input type="radio" name="dz-size" checked={choice === s.k} onChange={() => setChoice(s.k)} />
                <span className="dz-size-shape" style={{ aspectRatio: `${s.w} / ${s.h}` }} aria-hidden="true" />
                <strong>{SHORT[s.k]}</strong>
                <small>{s.about}</small>
              </label>
            ))}
            <label className={'dz-size' + (choice === 'custom' ? ' on' : '')}>
              <input type="radio" name="dz-size" checked={choice === 'custom'} onChange={() => setChoice('custom')} />
              <span className="dz-size-shape custom" aria-hidden="true" />
              <strong>Your own size</strong>
              <small>In pixels</small>
            </label>
          </fieldset>
          {choice === 'custom' && (
            <div className="dz-nums">
              <label className="dz-num"><span>Width</span><input type="number" inputMode="numeric" min={MIN_SIDE} max={MAX_SIDE} value={cw} onChange={(e) => setCw(e.target.value)} aria-describedby="dz-custom-mm" /><em>px</em></label>
              <label className="dz-num"><span>Height</span><input type="number" inputMode="numeric" min={MIN_SIDE} max={MAX_SIDE} value={ch} onChange={(e) => setCh(e.target.value)} aria-describedby="dz-custom-mm" /><em>px</em></label>
              <p id="dz-custom-mm" className="hint">{sizeOk ? `${fmtMm(size.w)} × ${fmtMm(size.h)} mm when printed` : `Choose a size from ${MIN_SIDE} to ${MAX_SIDE} pixels.`}</p>
            </div>
          )}
          {cx.pages.length > 1 && (
            <fieldset className="dz-radios">
              <legend>Pages</legend>
              <label><input type="radio" name="dz-scope" checked={scope === 'all'} onChange={() => setScope('all')} /><span>All {cx.pages.length} pages</span></label>
              <label><input type="radio" name="dz-scope" checked={scope === 'page'} onChange={() => setScope('page')} /><span>Only page {cx.pages.indexOf(p) + 1}{p.name ? `, ${p.name}` : ''}</span></label>
            </fieldset>
          )}
          <label className="dz-check"><input type="checkbox" checked={fill} onChange={(e) => setFill(e.target.checked)} /><span>Take backgrounds to the new edges<small>A full-page picture is cropped to fit, never stretched. Bands of colour reach the edges they reached before.</small></span></label>
          <div className="dz-stack">
            <label className="dz-field dz-field-row"><span>Smallest text</span><input type="number" inputMode="numeric" min={6} max={72} value={minRaw} onChange={(e) => setMinRaw(e.target.value)} onBlur={() => setMinRaw(String(minText))} aria-describedby="dz-min-hint" /><em>px</em></label>
            <p id="dz-min-hint" className="hint">Words are never made smaller than this. A text box wraps them again instead.</p>
          </div>
        </div>
        <div className="dz-win-side">
          <figure className="dz-preview-box" aria-live="polite">
            {shown && copy ? <PagePreview page={shown} els={copy.els} env={env} max={260} label={`The copy of page ${cx.pages.indexOf(p) + 1}, ${sizeName}`} /> : <span className="hint">Choose a size to see the copy.</span>}
            {shown && <figcaption>{sizeName} · {fmtMm(shown.w)} × {fmtMm(shown.h)} mm</figcaption>}
          </figure>
          {copy && (
            <div className="dz-warn-list">
              {warnings.length ? (
                <>
                  <strong role="status">{warnings.length === 1 ? '1 thing to check in the copy' : `${warnings.length} things to check in the copy`}</strong>
                  <ul tabIndex={warnings.length > 5 ? 0 : undefined} aria-label="Things to check in the copy">
                    {warnings.map((w) => (
                      <li key={w.id + w.rule}>
                        {nameOf(w.id)}{pages.length > 1 ? `, page ${pageNo(w.page)}` : ''}: {RULE_TEXT[w.rule].toLowerCase()}
                        {w.lines?.length ? <small>Cut off: {w.lines.map((l) => `“${l}”`).join(' ')}</small> : null}
                      </li>
                    ))}
                  </ul>
                  <small>You can put them right in the copy. This design stays as it is.</small>
                </>
              ) : (
                <span role="status">Everything fits. Nothing will be cut off.</span>
              )}
            </div>
          )}
        </div>
      </div>
    </DzWindow>
  );
}
