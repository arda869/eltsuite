import { useEffect, useMemo, useRef, useState } from 'react';
import { newId } from '../lib/tasks';
import type { Ctx } from './Editor';
import { DzWindow, PagePreview } from './DzWindow';
import { autoBind, bulkOrder, fieldsOf, isLink, keyColumn, longestRow, parseTable, pictureKey, reviewRows, rowPage, toTable, type Binding, type Picture, type Table } from './bulk';
import { clippedLines } from './textFit';
import { addPages } from './saveCopy';
import { blobOf, storePicture, type DPage, type El } from './model';
import type { Env } from './render';

// Make in bulk (D05): a CSV file or a table pasted from a spreadsheet, one copy of this page for each
// row. Columns fill the text and picture frames chosen. Every cell is kept as text, even one starting
// with "=". Rows that need attention can be put right here; rows already made are never changed.

const STATE = { ready: 'Ready', attention: 'Needs attention', made: 'Made' } as const;
// The most rows read at once: each card is a page of its own, so a very long table is made in parts.
export const MAX_ROWS = 200;

export function BulkDialog({ cx, onClose }: { cx: Ctx; onClose: () => void }) {
  // The page the cards are made from: this page, or the one this card was made from.
  const template: DPage = cx.pages.find((p) => p.id === cx.page.bulk?.from) ?? cx.page;
  const tplEls = useMemo(() => cx.els.filter((e) => e.page === template.id), [cx.els, template.id]);
  const fields = useMemo(() => fieldsOf(tplEls), [tplEls]);
  const [text, setText] = useState('');
  const [table, setTable] = useState<Table>({ head: [], rows: [] });
  const [binding, setBinding] = useState<Binding>({});
  const [key, setKey] = useState('');
  const [files, setFiles] = useState<Map<string, { file: File; img?: HTMLImageElement }>>(() => new Map());
  const [failedLinks, setFailedLinks] = useState<Set<string>>(() => new Set());
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [leftOut, setLeftOut] = useState(0);
  const csvIn = useRef<HTMLInputElement>(null);
  const picsIn = useRef<HTMLInputElement>(null);
  const urls = useRef<string[]>([]);
  // Pictures already stored with the design, so trying again after a failure doesn't store them twice.
  const kept = useRef(new Map<File | string, Picture>());
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  // Reading the table: columns tied to fields by name where they match.
  const read = (t: string) => {
    setText(t);
    const all = toTable(parseTable(t));
    const tb = { ...all, rows: all.rows.slice(0, MAX_ROWS) };
    setLeftOut(all.rows.length - tb.rows.length);
    setTable(tb);
    const b = autoBind(fields, tplEls, tb.head);
    setBinding(b);
    setKey(keyColumn(fields, b));
  };
  const addFiles = (list: FileList | null) => {
    if (!list) return;
    const next = new Map(files);
    for (const f of [...list].filter((x) => x.type.startsWith('image/'))) {
      const img = new Image();
      const entry: { file: File; img?: HTMLImageElement } = { file: f };
      img.onload = () => setFiles((m) => new Map(m).set(pictureKey(f.name), { ...entry, img }));
      img.src = URL.createObjectURL(f);
      urls.current.push(img.src);
      next.set(pictureKey(f.name), entry);
    }
    setFiles(next);
  };

  const made = useMemo(() => new Set(cx.pages.filter((p) => p.bulk?.from === template.id).map((p) => p.bulk!.key)), [cx.pages, template.id]);
  const pictureState = (cell: string) => (isLink(cell) ? (failedLinks.has(cell.trim()) ? 'missing' : 'ok') : files.has(pictureKey(cell)) ? 'ok' : 'missing');
  // A picture for the preview: one added here, drawn from the file.
  const previewPic = (cell: string): Picture | null => {
    const f = files.get(pictureKey(cell));
    return f?.img ? { img: 'bulk:' + pictureKey(cell), iw: f.img.naturalWidth, ih: f.img.naturalHeight } : null;
  };
  const trial = (row: number) => rowPage(template, cx.els, table, row, binding, { newId: () => 'try' + newId(), picture: previewPic, measure: cx.measure, key });
  const review = useMemo(
    () => (table.rows.length ? reviewRows(table, fields, binding, { key, picture: pictureState, made, clip: (row) => trial(row).els.flatMap((e) => clippedLines(e, template, cx.measure)) }) : []),
    [table, fields, binding, key, made, files, failedLinks, cx.measure], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const counts = { ready: review.filter((r) => r.state === 'ready').length, attention: review.filter((r) => r.state === 'attention').length, made: review.filter((r) => r.state === 'made').length };
  const longest = table.rows.length ? longestRow(table, binding) : -1;
  const preview = useMemo(() => (longest >= 0 && key ? trial(longest) : null), [longest, table, binding, key, files, cx.els]); // eslint-disable-line react-hooks/exhaustive-deps
  const env: Env = useMemo(() => {
    const imgs = new Map(cx.imgs);
    files.forEach((f, k) => f.img && imgs.set('bulk:' + k, f.img));
    return { imgs, view: 'all', accent: cx.accent };
  }, [cx.imgs, files, cx.accent]);
  const setCell = (row: number, col: number, v: string) => setTable((t) => ({ ...t, rows: t.rows.map((r, i) => (i === row ? r.map((c, j) => (j === col ? v : c)) : r)) }));

  const make = async () => {
    const rows = review.filter((r) => r.state === 'ready');
    if (!rows.length) return;
    setBusy(rows.length === 1 ? 'Making the card…' : `Making ${rows.length} cards…`);
    setError('');
    setNote('');
    try {
      // Pictures first: each one stored once with the design, from a file added here or a web link.
      const stored = new Map<string, Picture>();
      const bad = new Set<string>();
      for (const r of rows)
        for (const f of fields.filter((x) => x.kind === 'picture' && binding[x.id])) {
          const cell = (table.rows[r.row][table.head.indexOf(binding[f.id])] ?? '').trim();
          const k = isLink(cell) ? cell : pictureKey(cell);
          if (!cell || stored.has(k) || bad.has(k)) continue;
          try {
            const source = isLink(cell) ? cell : files.get(k)!.file;
            let pic = kept.current.get(source);
            if (!pic) {
              const p = await storePicture(cx.d.id, typeof source === 'string' ? await blobOf(source) : source);
              pic = { img: p.id, iw: p.w, ih: p.h };
              kept.current.set(source, pic);
            }
            stored.set(k, pic);
          } catch {
            bad.add(k);
          }
        }
      if (bad.size) {
        setFailedLinks((s) => new Set([...s, ...[...bad].filter(isLink)]));
        setError(`We couldn’t get ${bad.size === 1 ? 'one picture' : `${bad.size} pictures`}. Those rows now need attention: add the picture as a file, or change the cell. Nothing was added yet.`);
        return;
      }
      const pages: DPage[] = [];
      const els: El[] = [];
      for (const r of rows) {
        const card = rowPage(template, cx.els, table, r.row, binding, { newId: () => newId() + newId(), picture: (cell) => stored.get(isLink(cell) ? cell.trim() : pictureKey(cell)) ?? null, measure: cx.measure, key });
        pages.push(card.page);
        els.push(...card.els);
      }
      // The cards follow the page they were made from, in their rows' order; other pages keep their place.
      const all = [...cx.pages, ...pages];
      const order = bulkOrder(all, template.id, (p) => p.bulk?.row ?? 0).map((id, i) => ({ id, order: i }));
      const at = new Map(order.map((o) => [o.id, o.order]));
      for (const p of pages) p.order = at.get(p.id)!;
      // The template remembers which column fills each field, for next time.
      const names: Record<string, Partial<El>> = {};
      for (const f of fields) if (binding[f.id] && tplEls.find((e) => e.id === f.id)?.field !== binding[f.id]) names[f.id] = { field: binding[f.id] };
      await addPages(cx.d.id, pages, els, order);
      if (Object.keys(names).length) cx.patch(names, 'bulk');
      setNote(`${pages.length === 1 ? '1 card made' : `${pages.length} cards made`}, after page ${cx.pages.indexOf(template) + 1}.${counts.attention ? ' Put the other rows right, then make them too.' : ''}`);
    } catch {
      setError('We couldn’t make the cards just now. Check your connection and try again. Nothing was added.');
    } finally {
      setBusy('');
    }
  };

  const keyCols = [...new Set(fields.filter((f) => f.kind === 'text' && binding[f.id]).map((f) => binding[f.id]))];
  const attention = review.filter((r) => r.state === 'attention');
  return (
    <DzWindow
      id="dz-bulk-h"
      title="Make in bulk"
      sub={`One copy of ${template.name ? `“${template.name}”` : `page ${cx.pages.indexOf(template) + 1}`} for each row of a table. Rows already made are never changed.`}
      onClose={onClose}
      busy={!!busy}
      className="dz-bulk"
      status={note || error ? <>{note && <p role="status">{note}</p>}{error && <p className="error" role="alert">{error}</p>}</> : null}
      actions={<><button type="button" className="btn" onClick={onClose} disabled={!!busy}>{counts.made ? 'Close' : 'Cancel'}</button><button type="button" className="btn primary" disabled={!counts.ready || !!busy} onClick={() => void make()}>{busy || (counts.ready === 1 ? 'Make 1 card' : counts.ready ? `Make ${counts.ready} cards` : 'Make the cards')}</button></>}
    >
      {!fields.length ? (
        <p className="dz-win-note">This page has no text or picture frames to fill. Add some text and a picture frame, then try again.</p>
      ) : (
        <div className="dz-win-cols">
          <div className="dz-win-form">
            <fieldset>
              <legend>Your table</legend>
              <label className="dz-field">
                <span>Paste from a spreadsheet, or a CSV</span>
                <textarea className="dz-bulk-paste" rows={5} value={text} spellCheck={false} placeholder={'word, definition, picture\napple, A round fruit., apple.jpg'} onChange={(e) => read(e.target.value)} />
              </label>
              <div className="dz-win-row">
                <button type="button" className="btn" onClick={() => csvIn.current?.click()}>Choose a CSV file</button>
                <button type="button" className="btn" onClick={() => picsIn.current?.click()}>Add pictures</button>
                <input ref={csvIn} type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" hidden aria-label="A CSV file" onChange={(e) => (e.target.files?.[0] && void e.target.files[0].text().then(read), (e.target.value = ''))} />
                <input ref={picsIn} type="file" accept="image/*" multiple hidden aria-label="Pictures for the cards" onChange={(e) => (addFiles(e.target.files), (e.target.value = ''))} />
              </div>
              <p className="hint">{files.size ? `${files.size} ${files.size === 1 ? 'picture' : 'pictures'} added. ` : ''}The first row names the columns. A picture cell names a picture you add (apple.jpg, or just apple) or is a web link.</p>
              {leftOut > 0 && <p className="hint" role="status">That table has {table.rows.length + leftOut} rows. We make {MAX_ROWS} cards at a time, so the first {MAX_ROWS} are here. Make them, then paste the rest.</p>}
            </fieldset>
            {table.head.length > 0 && (
              <fieldset>
                <legend>What goes where</legend>
                {fields.map((f) => (
                  <label key={f.id} className="dz-field dz-field-row">
                    <span>{f.kind === 'picture' ? 'Picture' : 'Text'}: {f.name}</span>
                    <select value={binding[f.id] ?? ''} onChange={(e) => {
                      const b = { ...binding };
                      if (e.target.value) b[f.id] = e.target.value;
                      else delete b[f.id];
                      setBinding(b);
                      if (!key || !Object.values(b).includes(key)) setKey(keyColumn(fields, b));
                    }}>
                      <option value="">Leave as it is</option>
                      {table.head.map((h) => <option key={h} value={h}>{h}</option>)}
                    </select>
                  </label>
                ))}
                <label className="dz-field dz-field-row">
                  <span>Each card is named by</span>
                  <select value={key} onChange={(e) => setKey(e.target.value)}>
                    {!key && <option value="">Choose a column</option>}
                    {keyCols.map((h) => <option key={h} value={h}>{h}</option>)}
                  </select>
                </label>
              </fieldset>
            )}
          </div>
          <div className="dz-win-side">
            <figure className="dz-preview-box">
              {preview ? <PagePreview page={preview.page} els={preview.els} env={env} max={240} label={`The card for row ${longest + 1}, the longest`} /> : <span className="hint">Paste a table to see a card.</span>}
              {preview && <figcaption>The longest row: row {longest + 1}{preview.page.name ? `, “${preview.page.name}”` : ''}</figcaption>}
            </figure>
            {attention.length > 0 && (
              <div className="dz-warn-list">
                <strong>{attention.length === 1 ? '1 row needs attention' : `${attention.length} rows need attention`}</strong>
                <ul>{attention.slice(0, 6).map((r) => <li key={r.row}>Row {r.row + 1}{r.key ? ` (${r.key})` : ''}: {r.reasons[0]}</li>)}</ul>
                <small>{attention.length > 6 ? `And ${attention.length - 6} more. ` : ''}Put them right in the table below. The other rows can be made now.</small>
              </div>
            )}
          </div>
        </div>
      )}
      {table.rows.length > 0 && (
        <div className="dz-bulk-rows">
          <p className="dz-bulk-sum" role="status">{counts.ready} ready · {counts.attention} {counts.attention === 1 ? 'needs' : 'need'} attention · {counts.made} made</p>
          <div className="dz-bulk-scroll">
            <table>
              <thead><tr><th scope="col">Row</th>{table.head.map((h) => <th key={h} scope="col">{h}</th>)}<th scope="col">Status</th></tr></thead>
              <tbody>
                {review.map((r) => (
                  <tr key={r.row} className={'s-' + r.state}>
                    <th scope="row">{r.row + 1}</th>
                    {table.rows[r.row].map((c, j) => (
                      <td key={j} data-label={table.head[j]}><input value={c} disabled={r.state === 'made' || !!busy} aria-label={`Row ${r.row + 1}, ${table.head[j]}`} onChange={(e) => setCell(r.row, j, e.target.value)} /></td>
                    ))}
                    <td className="dz-bulk-state"><span className={'dz-chip ' + r.state}>{STATE[r.state]}</span>{r.reasons.length > 0 && <small>{r.reasons.join(' ')}</small>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </DzWindow>
  );
}
