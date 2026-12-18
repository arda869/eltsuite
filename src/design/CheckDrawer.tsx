import { useDeferredValue, useMemo } from 'react';
import type { Ctx } from './Editor';
import type { El } from './model';
import { checkDesign, contrastFix, readingOrderFix, safeFix, SAFE_MM, type Check, type Rule } from './checks';

// Check before printing (D04): words cut off, missing or blurry pictures, things off the page or too
// near its edge, words that are hard to read, pictures with no description and words read out of
// order. Each warning takes you to the thing; some can be put right here. Decoration is listed apart:
// screen readers skip it.

const TITLE: Record<Rule, string> = {
  clip: 'Words are cut off',
  'missing-picture': 'A picture is missing',
  'empty-frame': 'An empty picture frame',
  'low-res': 'Blurry when printed',
  'off-page': 'Off the page',
  'outside-safe': 'Too near the edge',
  contrast: 'Hard to read',
  'no-alt': 'No description',
  'reading-order': 'Read in a different order',
};

export const nameOf = (e: El | undefined) => {
  if (!e) return 'Something';
  const words = (e.text ?? '').trim().replace(/\s+/g, ' ');
  if (words) return `“${words.length > 36 ? words.slice(0, 35) + '…' : words}”`;
  if (e.name?.trim()) return e.name.trim();
  return e.t === 'image' ? (e.img ? 'A picture' : 'A picture frame') : e.t === 'art' ? 'A person or thing' : e.t === 'figure' ? 'A chart or map' : e.t === 'qr' ? 'A QR code' : 'A shape';
};

function detail(c: Check, safe: number) {
  switch (c.rule) {
    case 'clip':
      return `Cut off: ${(c.lines ?? []).map((l) => `“${l}”`).join(' ')}. Make the box bigger or the words smaller.`;
    case 'missing-picture':
      return 'We can’t find this picture. Add it again, or delete the frame.';
    case 'empty-frame':
      return 'It prints as an empty space. Add a picture, or delete the frame.';
    case 'low-res':
      return `${c.ppi} dots per inch at this size. Make it smaller, or use a bigger picture (150 or more).`;
    case 'off-page':
      return 'Part of it is outside the page, so it won’t print.';
    case 'outside-safe':
      return `Printers may cut it off. Keep things ${safe} mm inside the edge.`;
    case 'contrast':
      return `The words and what’s behind them are too alike (${c.ratio} to 1).`;
    case 'no-alt':
      return 'Say what it shows, for screen readers, or mark it as decoration.';
    case 'reading-order':
      return 'A screen reader reads the words in a different order from how they look.';
  }
}

export function CheckDrawer({ cx }: { cx: Ctx }) {
  const els = useDeferredValue(cx.els);
  const safe = cx.print.safe ?? SAFE_MM;
  const picture = (id: string) => (cx.imgs.has(id) ? 'ok' : cx.failed.has(id) ? 'missing' : 'loading') as 'ok' | 'loading' | 'missing';
  const { checks, decorative } = useMemo(() => checkDesign(cx.pages, els, { measure: cx.measure, picture, safeMm: safe }), [cx.pages, els, safe, cx.imgs, cx.failed, cx.measure]); // eslint-disable-line react-hooks/exhaustive-deps
  const byId = useMemo(() => new Map(els.map((e) => [e.id, e])), [els]);
  const fix = (c: Check): { label: string; run: () => void } | null => {
    const e = byId.get(c.el);
    const page = cx.pages.find((p) => p.id === c.page);
    if (!e || !page || !cx.canEdit) return null;
    if (c.rule === 'outside-safe' && !e.locked) return { label: 'Move it inside', run: () => cx.patch({ [e.id]: safeFix(e, page, safe) }) };
    if (c.rule === 'contrast') {
      const p = contrastFix(e, els, page);
      return p ? { label: p.fill ? 'Give it a white box' : p.color === '#ffffff' ? 'Make the words white' : 'Make the words dark', run: () => cx.patch({ [e.id]: p }) } : null;
    }
    if (c.rule === 'reading-order') return { label: 'Put them in reading order', run: () => cx.patch(readingOrderFix(els.filter((x) => x.page === page.id))) };
    if (c.rule === 'no-alt') return { label: 'Mark as decoration', run: () => cx.patch({ [e.id]: { decorative: true } }) };
    return null;
  };
  const pages = cx.pages.map((p, i) => ({ p, i, list: checks.filter((c) => c.page === p.id) })).filter((x) => x.list.length);
  return (
    <div className="dz-check-dr">
      <p className="dz-check-sum" role="status">
        {checks.length ? (checks.length === 1 ? '1 thing to look at before you print or share.' : `${checks.length} things to look at before you print or share.`) : 'Nothing to put right. It’s ready to print and share.'}
      </p>
      <label className="dz-check dz-grey">
        <input type="checkbox" checked={cx.grey} onChange={(e) => cx.setGrey(e.target.checked)} />
        <span>See it in greyscale<small>As it prints on a black and white printer.</small></span>
      </label>
      {pages.map(({ p, i, list }) => (
        <section key={p.id} className="dz-check-page" aria-label={`Page ${i + 1}`}>
          <h3>Page {i + 1}{p.name ? ` · ${p.name}` : ''}</h3>
          <ul>
            {list.map((c) => {
              const e = byId.get(c.el);
              const f = fix(c);
              return (
                <li key={c.key} className={'dz-warn r-' + c.rule}>
                  <button type="button" className="dz-warn-go" onClick={() => cx.reveal(c.el)} aria-label={`${TITLE[c.rule]}: ${nameOf(e)}. Show it on the page`}>
                    <strong>{TITLE[c.rule]}</strong>
                    <span className="dz-warn-what">{nameOf(e)}</span>
                    <span className="dz-warn-why">{detail(c, safe)}</span>
                  </button>
                  {f && <button type="button" className="btn small-btn" onClick={f.run}>{f.label}</button>}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {decorative.length > 0 && (
        <section className="dz-check-page dz-deco" aria-label="Decoration">
          <h3>Decoration</h3>
          <p className="hint">Screen readers skip these. Change it in a picture’s settings.</p>
          <ul>
            {decorative.map((e) => (
              <li key={e.id}><button type="button" className="dz-warn-go" onClick={() => cx.reveal(e.id)}><span className="dz-warn-what">{nameOf(e)}</span><span className="dz-warn-why">Page {cx.pages.findIndex((p) => p.id === e.page) + 1}</span></button></li>
            ))}
          </ul>
        </section>
      )}
      <p className="hint">The safe area is {safe} mm from the edge. You can change it in the page’s settings, under Margins and guides.</p>
    </div>
  );
}
