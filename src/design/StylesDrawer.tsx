import { useEffect, useMemo, useRef, useState } from 'react';
import { getDoc, getDocs, setDoc, updateDoc } from 'firebase/firestore';
import { useAuth } from '../lib/auth';
import { mediaDoc } from '../lib/media';
import { newId } from '../lib/tasks';
import { ask } from '../lib/ask';
import { useMyDocs, type SharedDoc } from '../lib/sharedDocs';
import { NSelect } from '../components/Select';
import { openMenuAt, type MenuItem } from '../components/ContextMenu';
import { UiIcon } from '../components/UiIcon';
import type { Ctx } from './Editor';
import { PagePreview } from './DzWindow';
import { clean, elsCol, ensureFont, FONTS, loadPicture, metaRef, pagesCol, saveMeta, storePicture, TEXT_STYLES, type DMeta, type DPage, type El, type Logo, type Palette, type TStyle, type TypePair } from './model';
import { addPages, saveAsNewDesign } from './saveCopy';
import { BASE_STYLES, canUnlock, copyTemplate, hasText, restyle, styleFrom, styleKey, styleProps, stylesOf, templateChanged, applyPair } from './styles';
import { Colour } from './Panels';

// Styles (D06): text styles, colour palettes, type pairs and logos, kept with the design. A design its
// owner shares as a team template offers its pages and these to everyone it is shared with. What is
// taken from a template is copied: changing the template later never changes a copy.

// Type pairs every design offers: a heading font and a body font that work together.
const PAIRS: TypePair[] = [
  { name: 'Worksheet', heading: 'Karla', body: 'Fraunces' },
  { name: 'Easy to read', heading: 'Atkinson Hyperlegible', body: 'Atkinson Hyperlegible' },
  { name: 'Young learners', heading: 'Fredoka', body: 'Andika' },
  { name: 'Classic', heading: 'Playfair Display', body: 'Lora' },
  { name: 'Modern', heading: 'Montserrat', body: 'Inter' },
];

// A map in the design's settings replaced whole, so a style taken away stays away.
async function replaceMeta(id: string, m: Partial<DMeta>) {
  try {
    await updateDoc(metaRef(id), clean(m) as Record<string, object>);
  } catch {
    await saveMeta(id, m as DMeta);
  }
}

// Pictures copied from one design's own media into another's, with the same ids.
async function copyMedia(from: string, to: string, ids: string[]) {
  for (const m of new Set(ids)) {
    const s = await getDoc(mediaDoc('doc:' + from, m));
    if (s.exists()) await setDoc(mediaDoc('doc:' + to, m), s.data());
  }
}

const styleCss = (s: TStyle): React.CSSProperties => ({
  fontFamily: `"${s.font ?? 'Fraunces'}"`,
  fontWeight: s.bold ? 700 : 400,
  fontStyle: s.italic ? 'italic' : undefined,
  textDecoration: s.underline ? 'underline' : undefined,
  textTransform: s.upper ? 'uppercase' : undefined,
  color: s.color,
  fontSize: Math.min(24, Math.max(13, (s.size ?? 20) * 0.45)),
  letterSpacing: s.ls ? s.ls / 2 : undefined,
});

// The colours a design uses, most used first.
function coloursOf(els: El[], accent: string): string[] {
  const n = new Map<string, number>();
  const add = (c?: string) => c && c !== 'none' && /^#[0-9a-f]{6}$/i.test(c) && n.set(c.toLowerCase(), (n.get(c.toLowerCase()) ?? 0) + 1);
  add(accent);
  for (const e of els) (add(e.color), add(e.fill), add(e.stroke));
  return [...n.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c).slice(0, 10);
}

export function StylesDrawer({ cx }: { cx: Ctx }) {
  const styles = stylesOf(cx.meta);
  const [editing, setEditing] = useState('');
  const [naming, setNaming] = useState<{ k: string; name: string } | null>(null);
  const [newName, setNewName] = useState('');
  const [error, setError] = useState('');
  const textSel = cx.sel.filter(hasText);
  const one = cx.sel.length === 1 && hasText(cx.sel[0]) ? cx.sel[0] : null;
  useEffect(() => void Object.values(styles).forEach((s) => s.font && void ensureFont(s.font)), [styles]);
  const fail = () => setError('We couldn’t save that just now. Check your connection and try again. Your design is still here.');

  const uses = (k: string) => cx.els.filter((e) => e.style === k);
  const pagesOf = (list: El[]) => new Set(list.map((e) => e.page)).size;

  // The style on the selected text, or a new box in that style.
  const use = (k: string) => {
    const s = styles[k];
    if (textSel.length) {
      const ps: Record<string, Partial<El>> = {};
      for (const e of textSel) {
        if (!canUnlock(e, cx.meta)) continue;
        const p: Partial<El> = { ...styleProps(s), style: k };
        if (e.t === 'text') p.h = cx.heightOf({ ...e, ...p } as El);
        ps[e.id] = p;
      }
      cx.patch(ps, 'style');
      cx.say(`${s.name} used on ${Object.keys(ps).length === 1 ? 'the selected text' : `${Object.keys(ps).length} text boxes`}.`);
      return;
    }
    const sample = TEXT_STYLES.find((t) => t.k === k)?.el.text ?? s.name;
    const w = Math.min(cx.page.w - 120, (s.size ?? 20) > 40 ? 620 : 460);
    const e = { t: 'text' as const, text: sample, align: 'left' as const, lh: 1.4, ...clean(styleProps(s)), style: k } as Partial<El>;
    const h = cx.heightOf({ ...e, w } as El);
    const sp = cx.spot(w, h);
    cx.add([{ ...e, ...sp, h }], { edit: true });
  };

  // A style changed: saved with the design, and every box that uses it changed as one step.
  const change = async (k: string, s: TStyle) => {
    setError('');
    const patches = restyle(cx.els, k, s, cx.heightOf);
    // The style as it was, so Undo puts the style back with the boxes that use it.
    const had = cx.meta.styles?.[k];
    const id = cx.d.id;
    const put = (v: TStyle | undefined) =>
      void getDoc(metaRef(id))
        .then((m) => {
          const rest = { ...((m.data() as DMeta | undefined)?.styles ?? {}) };
          if (v) rest[k] = clean(v);
          else delete rest[k];
          return replaceMeta(id, { styles: rest });
        })
        .catch(fail);
    try {
      await cx.setMeta({ styles: { ...(cx.meta.styles ?? {}), [k]: clean(s) } });
    } catch {
      return fail();
    }
    const n = Object.keys(patches).length;
    if (n) cx.patch(patches, 'restyle-' + k + '-' + Date.now(), { undo: () => put(had), redo: () => put(s) });
    const pages = new Set(Object.keys(patches).map((id) => cx.els.find((e) => e.id === id)?.page)).size;
    cx.say(n ? `${s.name} changed on ${n === 1 ? '1 box' : `${n} boxes`}, ${pages === 1 ? 'on 1 page' : `across ${pages} pages`}. Undo puts them back.` : `${s.name} saved.`);
    setEditing('');
  };

  const rename = async (k: string, name: string) => {
    if (!name.trim()) return setNaming(null);
    try {
      await cx.setMeta({ styles: { ...(cx.meta.styles ?? {}), [k]: { ...styles[k], name: name.trim().slice(0, 40) } } });
      setNaming(null);
    } catch {
      fail();
    }
  };

  const remove = async (k: string) => {
    const list = uses(k);
    const base = k in BASE_STYLES;
    const q = base
      ? `Put “${styles[k].name}” back as it was? ${list.length ? 'Boxes using it keep their look until you change the style again.' : ''} You can’t undo this.`
      : `Delete the style “${styles[k].name}”? ${list.length ? `The ${list.length === 1 ? 'box that uses it keeps' : `${list.length} boxes that use it keep`} their look but no longer follow a style. ` : ''}You can’t undo this.`;
    if (!(await ask(q.replace(/ {2,}/g, ' '), { ok: base ? 'Put it back' : 'Delete the style' }))) return;
    const rest = { ...(cx.meta.styles ?? {}) };
    delete rest[k];
    try {
      await replaceMeta(cx.d.id, { styles: rest });
    } catch {
      return fail();
    }
    if (!base && list.length) {
      const ps: Record<string, Partial<El>> = {};
      for (const e of list) ps[e.id] = { style: undefined };
      cx.patch(ps, 'unstyle');
    }
  };

  const saveNew = async () => {
    if (!one || !newName.trim()) return;
    const k = styleKey(newName.trim(), styles);
    try {
      await cx.setMeta({ styles: { ...(cx.meta.styles ?? {}), [k]: styleFrom(one, newName.trim().slice(0, 40)) } });
    } catch {
      return fail();
    }
    cx.patch({ [one.id]: { style: k } }, 'style');
    cx.say(`Saved the style “${newName.trim()}”.`);
    setNewName('');
  };

  const menu = (k: string, at: HTMLElement) => {
    const s = styles[k];
    const own = k in (cx.meta.styles ?? {});
    const items: MenuItem[] = [
      { label: 'Change the style…', icon: 'edit', onClick: () => setEditing(k) },
      { label: 'Match the selected text', icon: 'check', hint: one ? 'Every box with this style changes' : 'Select one text box first', disabled: !one, onClick: () => one && void change(k, { ...styleFrom(one, s.name) }) },
      { label: 'Rename…', icon: 'rename', onClick: () => setNaming({ k, name: s.name }) },
    ];
    if (!(k in BASE_STYLES)) items.push({ label: 'Delete the style', icon: 'trash', danger: true, onClick: () => void remove(k) });
    else if (own) items.push({ label: 'Put it back as it was', icon: 'videoUndo', onClick: () => void remove(k) });
    openMenuAt(at, items);
  };

  return (
    <div className="dz-st">
      <p className="dz-dr-note">A style changes every box that uses it, on every page, in one step. Undo puts them all back. Things a template fixes stay as they are.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <h3 className="dz-dr-h">Text styles</h3>
      <p className="dz-dr-note small">{textSel.length ? 'Choose a style for the selected text.' : 'Choose a style to add text in it, or select text first to give it a style.'}</p>
      <ul className="dz-st-list" aria-label="Text styles">
        {Object.entries(styles).map(([k, s]) => {
          const list = uses(k);
          return (
            <li key={k}>
              {naming?.k === k ? (
                <form className="dz-st-name" onSubmit={(e) => (e.preventDefault(), void rename(k, naming.name))}>
                  <label className="sr-only" htmlFor={'dz-st-n-' + k}>Name of the style</label>
                  <input id={'dz-st-n-' + k} autoFocus value={naming.name} maxLength={40} onChange={(e) => setNaming({ k, name: e.target.value })} onKeyDown={(e) => e.key === 'Escape' && (e.stopPropagation(), setNaming(null))} />
                  <button type="submit" className="btn small-btn primary">Save</button>
                </form>
              ) : (
                <button type="button" className="dz-st-use" style={styleCss(s)} onClick={() => use(k)} disabled={!cx.canEdit}>
                  {s.name}
                </button>
              )}
              <span className="dz-st-n">{list.length ? `${list.length === 1 ? '1 box' : `${list.length} boxes`}${pagesOf(list) > 1 ? `, ${pagesOf(list)} pages` : ''}` : 'Not used yet'}</span>
              {cx.canEdit && (
                <button type="button" className="dz-ib sm" aria-label={`More for the style ${s.name}`} onClick={(e) => menu(k, e.currentTarget)}>
                  <UiIcon name="more" />
                </button>
              )}
              {editing === k && <StyleForm cx={cx} s={s} count={list.filter((e) => !e.fixed).length} onSave={(n) => void change(k, n)} onCancel={() => setEditing('')} />}
            </li>
          );
        })}
      </ul>
      {cx.canEdit && (
        <form className="dz-st-new" onSubmit={(e) => (e.preventDefault(), void saveNew())}>
          <label className="dz-field">
            <span>Save the selected text as a style</span>
            <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder={one ? 'Name, like Question' : 'Select one text box first'} disabled={!one} maxLength={40} />
          </label>
          <button type="submit" className="btn dz-dr-btn" disabled={!one || !newName.trim()}>Save as a style</button>
        </form>
      )}
      <Palettes cx={cx} onFail={fail} />
      <Pairs cx={cx} onFail={fail} />
      <Logos cx={cx} onFail={fail} />
      <TeamKits cx={cx} />
    </div>
  );
}

function StyleForm({ cx, s, count, onSave, onCancel }: { cx: Ctx; s: TStyle; count: number; onSave: (s: TStyle) => void; onCancel: () => void }) {
  const [v, setV] = useState<TStyle>(s);
  const set = (p: Partial<TStyle>) => setV((o) => ({ ...o, ...p }));
  return (
    <form className="dz-st-form" onSubmit={(e) => (e.preventDefault(), onSave(v))} onKeyDown={(e) => e.key === 'Escape' && (e.stopPropagation(), onCancel())}>
      <p className="dz-st-sample" style={styleCss(v)}>{v.name}</p>
      <label className="dz-field">
        <span>Font</span>
        <NSelect value={v.font ?? 'Fraunces'} onChange={(e) => (void ensureFont(e.target.value), set({ font: e.target.value }))}>
          {FONTS.map((f) => <option key={f.f} value={f.f}>{f.f}</option>)}
        </NSelect>
      </label>
      <div className="dz-row">
        <label className="dz-field dz-st-size">
          <span>Size</span>
          <input type="number" min={6} max={400} value={v.size ?? 20} onChange={(e) => set({ size: Math.max(6, Math.min(400, Number(e.target.value) || 20)) })} />
        </label>
        <label className="dz-checkrow"><input type="checkbox" checked={!!v.bold} onChange={(e) => set({ bold: e.target.checked })} /> Bold</label>
        <label className="dz-checkrow"><input type="checkbox" checked={!!v.italic} onChange={(e) => set({ italic: e.target.checked })} /> Italic</label>
        <label className="dz-checkrow"><input type="checkbox" checked={!!v.upper} onChange={(e) => set({ upper: e.target.checked })} /> Capitals</label>
      </div>
      <Colour label="Colour" value={v.color ?? '#262420'} onChange={(c) => set({ color: c })} accent={cx.accent} />
      <div className="dz-cm-acts">
        <button type="button" className="btn small-btn" onClick={onCancel}>Cancel</button>
        <button type="submit" className="btn small-btn primary">{count ? `Save and change ${count === 1 ? '1 box' : `${count} boxes`}` : 'Save the style'}</button>
      </div>
    </form>
  );
}

// ------------------------------------------------------------------ colours

function Palettes({ cx, onFail }: { cx: Ctx; onFail: () => void }) {
  const used = useMemo(() => coloursOf(cx.els, cx.accent), [cx.els, cx.accent]);
  const [name, setName] = useState('');
  const palettes = cx.meta.palettes ?? [];
  const paint = (c: string) => {
    if (!cx.sel.length) return cx.setAccent(c);
    const ps: Record<string, Partial<El>> = {};
    for (const e of cx.sel) {
      if (e.t === 'text' || e.t === 'label' || e.t === 'path') ps[e.id] = { color: c };
      else if (e.t === 'shape') ps[e.id] = e.text && (!e.fill || e.fill === 'none') ? { color: c } : { fill: c };
      else if (e.t === 'lines') ps[e.id] = { stroke: c };
    }
    if (Object.keys(ps).length) cx.patch(ps, 'colour');
  };
  const save = async () => {
    try {
      await cx.setMeta({ palettes: [...palettes, { name: name.trim().slice(0, 40), colours: used }] });
      setName('');
      cx.say('Palette saved.');
    } catch {
      onFail();
    }
  };
  const remove = async (p: Palette) => {
    if (!(await ask(`Delete the palette “${p.name}”? The colours on your pages stay as they are. You can’t undo this.`, { ok: 'Delete the palette' }))) return;
    await cx.setMeta({ palettes: palettes.filter((x) => x !== p) }).catch(onFail);
  };
  const row = (colours: string[], label: string) => (
    <div className="dz-st-sw" role="group" aria-label={label}>
      {colours.map((c) => (
        <button key={c} type="button" style={{ background: c }} onClick={() => paint(c)} disabled={!cx.canEdit} aria-label={cx.sel.length ? `Colour the selected things ${c}` : `Use ${c} as the accent colour`} data-tip={c} />
      ))}
    </div>
  );
  return (
    <>
      <h3 className="dz-dr-h">Colour palettes</h3>
      <p className="dz-dr-note small">{cx.sel.length ? 'Choose a colour for the selected things.' : 'Choose a colour to make it the accent colour, or select things first to colour them.'}</p>
      <div className="dz-st-pal">
        <strong>In this design</strong>
        {row(used, 'Colours in this design')}
      </div>
      {palettes.map((p, i) => (
        <div key={p.name + i} className="dz-st-pal">
          <strong>{p.name}</strong>
          {row(p.colours, p.name)}
          {cx.canEdit && <button type="button" className="btn link small" onClick={() => void remove(p)}>Delete</button>}
        </div>
      ))}
      {cx.canEdit && (
        <form className="dz-st-new" onSubmit={(e) => (e.preventDefault(), name.trim() && void save())}>
          <label className="dz-field">
            <span>Save this design’s colours as a palette</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name, like Unit 4" maxLength={40} />
          </label>
          <button type="submit" className="btn dz-dr-btn" disabled={!name.trim()}>Save the palette</button>
        </form>
      )}
    </>
  );
}

// ------------------------------------------------------------------ type pairs

function Pairs({ cx, onFail }: { cx: Ctx; onFail: () => void }) {
  const mine = cx.meta.pairs ?? [];
  const [h, setH] = useState('Karla');
  const [b, setB] = useState('Fraunces');
  useEffect(() => void [...PAIRS, ...mine].forEach((p) => (void ensureFont(p.heading), void ensureFont(p.body))), [mine]);
  const apply = async (p: TypePair, everywhere: boolean) => {
    await Promise.all([ensureFont(p.heading), ensureFont(p.body)]);
    const ps = applyPair(everywhere ? cx.els : cx.here, p, cx.heightOf);
    const n = Object.keys(ps).length;
    if (n) cx.patch(ps, 'pair-' + Date.now());
    cx.say(n ? `${p.name} used on ${n === 1 ? '1 text box' : `${n} text boxes`}. Undo puts them back.` : 'There’s no text to change.');
  };
  const save = async () => {
    try {
      await cx.setMeta({ pairs: [...mine, { name: `${h} and ${b}`, heading: h, body: b }] });
    } catch {
      onFail();
    }
  };
  const remove = async (p: TypePair) => {
    if (!(await ask(`Delete the type pair “${p.name}”? Your text keeps its fonts. You can’t undo this.`, { ok: 'Delete the pair' }))) return;
    await cx.setMeta({ pairs: mine.filter((x) => x !== p) }).catch(onFail);
  };
  return (
    <>
      <h3 className="dz-dr-h">Type pairs</h3>
      <p className="dz-dr-note small">Headings take the first font, everything else the second.</p>
      <ul className="dz-st-pairs" aria-label="Type pairs">
        {[...mine, ...PAIRS].map((p, i) => (
          <li key={p.name + i}>
            <span className="dz-st-pair">
              <strong style={{ fontFamily: `"${p.heading}"` }}>{p.name}</strong>
              <span style={{ fontFamily: `"${p.body}"` }}>{p.heading === p.body ? p.body : `${p.heading} and ${p.body}`}</span>
            </span>
            <button
              type="button"
              className="dz-ib sm"
              disabled={!cx.canEdit}
              aria-label={`Use ${p.name}`}
              onClick={(e) => openMenuAt(e.currentTarget, [
                { label: 'Use on this page', icon: 'fitPage', onClick: () => void apply(p, false) },
                { label: 'Use on every page', icon: 'board', onClick: () => void apply(p, true) },
                ...(i < mine.length ? [{ label: 'Delete the pair', icon: 'trash', danger: true, onClick: () => void remove(p) }] : []),
              ])}
            >
              <UiIcon name="more" />
            </button>
          </li>
        ))}
      </ul>
      {cx.canEdit && (
        <form className="dz-st-new dz-st-pairf" onSubmit={(e) => (e.preventDefault(), void save())}>
          <label className="dz-field">
            <span>Headings</span>
            <NSelect value={h} onChange={(e) => setH(e.target.value)}>{FONTS.map((f) => <option key={f.f}>{f.f}</option>)}</NSelect>
          </label>
          <label className="dz-field">
            <span>Everything else</span>
            <NSelect value={b} onChange={(e) => setB(e.target.value)}>{FONTS.map((f) => <option key={f.f}>{f.f}</option>)}</NSelect>
          </label>
          <button type="submit" className="btn dz-dr-btn">Save the pair</button>
        </form>
      )}
    </>
  );
}

// ------------------------------------------------------------------ logos

function LogoPic({ design, logo }: { design: string; logo: Logo }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let on = true;
    loadPicture(design, logo.img).then((im) => on && setSrc(im.src), () => {});
    return () => void (on = false);
  }, [design, logo.img]);
  return <span className="dz-st-logo">{src ? <img src={src} alt="" /> : null}</span>;
}

function Logos({ cx, onFail }: { cx: Ctx; onFail: () => void }) {
  const logos = cx.meta.logos ?? [];
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const add = (l: Logo) => {
    const w = Math.min(220, l.w);
    const h = Math.round((w * l.h) / l.w);
    cx.add([{ t: 'image', img: l.img, iw: l.w, ih: l.h, name: l.name, ...cx.spot(w, h) }], { select: true });
  };
  const upload = async (f: File) => {
    setBusy(true);
    try {
      const p = await storePicture(cx.d.id, f);
      await cx.setMeta({ logos: [...logos, { name: f.name.replace(/\.[a-z0-9]+$/i, '').slice(0, 40) || 'Logo', img: p.id, w: p.w, h: p.h }] });
      cx.say('Logo added.');
    } catch {
      onFail();
    } finally {
      setBusy(false);
    }
  };
  const remove = async (l: Logo) => {
    if (!(await ask(`Take “${l.name}” out of the logos? Pages that show it keep it. You can’t undo this.`, { ok: 'Take it out' }))) return;
    await cx.setMeta({ logos: logos.filter((x) => x !== l) }).catch(onFail);
  };
  return (
    <>
      <h3 className="dz-dr-h">Logos</h3>
      {!logos.length && <p className="dz-dr-note small">No logos yet. Add your school’s logo and it’s here to put on any page.</p>}
      <ul className="dz-st-logos" aria-label="Logos">
        {logos.map((l, i) => (
          <li key={l.img + i}>
            <button type="button" className="dz-st-logob" onClick={() => add(l)} disabled={!cx.canEdit} aria-label={`Put ${l.name} on the page`}>
              <LogoPic design={cx.d.id} logo={l} />
              <span>{l.name}</span>
            </button>
            {cx.canEdit && <button type="button" className="btn link small" onClick={() => void remove(l)}>Take out</button>}
          </li>
        ))}
      </ul>
      {cx.canEdit && (
        <>
          <button type="button" className="btn dz-dr-btn" onClick={() => file.current?.click()} disabled={busy}>{busy ? 'Uploading…' : 'Add a logo…'}</button>
          <input ref={file} type="file" accept="image/*" hidden onChange={(e) => (e.target.files?.[0] && void upload(e.target.files[0]), (e.target.value = ''))} />
        </>
      )}
    </>
  );
}

// ------------------------------------------------------------------ team templates

type Team = { d: SharedDoc; meta: DMeta; pages: DPage[]; els: El[] };

// The team templates the teacher can see: designs shared with them (or their own) that their owner
// has made a team template.
function useTeamTemplates(cx: Ctx): Team[] | null {
  const { user } = useAuth();
  const { mine, withMe } = useMyDocs(user?.uid);
  const list = useMemo(() => (mine && withMe ? [...mine, ...withMe].filter((d, i, all) => d.kind === 'design' && d.teamTemplate && d.id !== cx.d.id && all.findIndex((x) => x.id === d.id) === i).slice(0, 24) : null), [mine, withMe, cx.d.id]);
  const [got, setGot] = useState<Team[] | null>(null);
  const ids = list?.map((d) => d.id).join() ?? null;
  useEffect(() => {
    if (!list) return;
    let on = true;
    void Promise.all(
      list.map(async (d) => {
        try {
          const [m, p, e] = await Promise.all([getDoc(metaRef(d.id)), getDocs(pagesCol(d.id)), getDocs(elsCol(d.id))]);
          const meta = (m.data() as DMeta) ?? {};
          if (!meta.template) return null;
          return { d, meta, pages: p.docs.map((x) => ({ id: x.id, ...(x.data() as Omit<DPage, 'id'>) })).sort((a, b) => a.order - b.order), els: e.docs.map((x) => ({ id: x.id, ...(x.data() as Omit<El, 'id'>) })) } as Team;
        } catch {
          return null;
        }
      }),
    ).then((all) => on && setGot(all.filter(Boolean) as Team[]));
    return () => void (on = false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids]);
  return list && !list.length ? [] : got;
}

// The kit of a template added to this design (copied, so it stays as it is).
async function takeKit(cx: Ctx, t: Team) {
  const own = cx.meta;
  const styles = { ...(t.meta.styles ?? {}), ...(own.styles ?? {}) };
  const names = (l: { name: string }[] = []) => new Set(l.map((x) => x.name));
  const palettes = [...(own.palettes ?? []), ...(t.meta.palettes ?? []).filter((p) => !names(own.palettes).has(p.name))];
  const pairs = [...(own.pairs ?? []), ...(t.meta.pairs ?? []).filter((p) => !names(own.pairs).has(p.name))];
  const imgs = new Set((own.logos ?? []).map((l) => l.img));
  const logos = [...(own.logos ?? []), ...(t.meta.logos ?? []).filter((l) => !imgs.has(l.img))];
  await copyMedia(t.d.id, cx.d.id, (t.meta.logos ?? []).map((l) => l.img));
  await cx.setMeta({ styles, palettes, pairs, logos });
}

function TeamKits({ cx }: { cx: Ctx }) {
  const list = useTeamTemplates(cx);
  const [busy, setBusy] = useState('');
  const kits = (list ?? []).filter((t) => t.meta.styles || t.meta.palettes?.length || t.meta.pairs?.length || t.meta.logos?.length);
  if (!kits.length || !cx.canEdit) return null;
  const take = async (t: Team) => {
    setBusy(t.d.id);
    try {
      await takeKit(cx, t);
      cx.say(`Added the styles, colours and logos from “${t.meta.template?.name || t.d.title}”.`);
    } catch {
      cx.say('We couldn’t add them just now. Try again.');
    } finally {
      setBusy('');
    }
  };
  return (
    <>
      <h3 className="dz-dr-h">From your team</h3>
      <p className="dz-dr-note small">They’re copied into this design. Later changes to the template don’t change them.</p>
      <ul className="dz-st-kits">
        {kits.map((t) => (
          <li key={t.d.id}>
            <strong>{t.meta.template?.name || t.d.title}</strong>
            <span>{[t.meta.styles && `${Object.keys(t.meta.styles).length} styles`, t.meta.palettes?.length && `${t.meta.palettes.length} palettes`, t.meta.logos?.length && `${t.meta.logos.length} logos`].filter(Boolean).join(', ')}</span>
            <button type="button" className="btn small-btn" onClick={() => void take(t)} disabled={!!busy}>{busy === t.d.id ? 'Adding…' : 'Add to this design'}</button>
          </li>
        ))}
      </ul>
    </>
  );
}

export function TeamTemplates({ cx }: { cx: Ctx }) {
  const { user, profile } = useAuth();
  const list = useTeamTemplates(cx);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [made, setMade] = useState<{ id: string; title: string } | null>(null);
  const [imgs, setImgs] = useState(new Map<string, CanvasImageSource>());
  // The pictures each template's first page shows.
  useEffect(() => {
    if (!list?.length) return;
    let on = true;
    const need = list.flatMap((t) => t.els.filter((e) => e.page === t.pages[0]?.id && e.t === 'image' && e.img).map((e) => [t.d.id, e.img!] as const));
    void Promise.all(need.map(([d, id]) => loadPicture(d, id).then((im) => [id, im] as const, () => null))).then((got) => {
      if (!on) return;
      const m = new Map<string, CanvasImageSource>();
      for (const g of got) if (g) m.set(g[0], g[1]);
      setImgs(m);
    });
    return () => void (on = false);
  }, [list]);
  const from = cx.meta.from;
  const source = from && list?.find((t) => t.d.id === from.file);

  const usePages = async (t: Team) => {
    setBusy(t.d.id);
    setError('');
    try {
      const at = cx.pages.indexOf(cx.page) + 1;
      const c = copyTemplate(t.pages, t.els, { newId: () => newId() + newId(), order: at });
      await copyMedia(t.d.id, cx.d.id, c.media);
      const order = [...cx.pages.slice(0, at), ...c.pages, ...cx.pages.slice(at)].map((p, i) => ({ id: p.id, order: i }));
      c.pages.forEach((p) => (p.order = order.find((o) => o.id === p.id)!.order));
      await addPages(cx.d.id, c.pages, c.els, order);
      await takeKit(cx, t);
      await cx.setMeta({ from: { file: t.d.id, title: t.meta.template?.name || t.d.title, at: Date.now() } });
      cx.say(`Added ${c.pages.length === 1 ? '1 page' : `${c.pages.length} pages`} from “${t.meta.template?.name || t.d.title}”. They’re yours to change.`);
      cx.goPage(c.pages[0].id);
    } catch {
      setError('We couldn’t add those pages just now. Check your connection and try again. Your design is unchanged.');
    } finally {
      setBusy('');
    }
  };

  const copy = async (t: Team) => {
    setBusy('copy-' + t.d.id);
    setError('');
    try {
      const c = copyTemplate(t.pages, t.els, { newId: () => newId() + newId() });
      const title = t.meta.template?.name || t.d.title;
      const id = await saveAsNewDesign(
        { uid: user?.uid ?? '', name: profile?.displayName || user?.displayName || 'Someone' },
        title,
        { id: t.d.id, meta: { ...t.meta, template: undefined, from: { file: t.d.id, title, at: Date.now() } } },
        c,
      );
      setMade({ id, title });
    } catch {
      setError('We couldn’t make the copy just now. Check your connection and try again.');
    } finally {
      setBusy('');
    }
  };

  return (
    <>
      <h3 className="dz-dr-h">Your team’s templates</h3>
      {cx.meta.template && (
        <p className="dz-dr-note">This design is a team template. Colleagues it’s shared with can use its pages and styles. What they make is their own: changing this design doesn’t change their copies.</p>
      )}
      {from && (
        <p className="dz-dr-note" data-testid="dz-from">
          Pages here came from “{from.title}”.
          {source && templateChanged(from, source.meta.template) ? ' The template has changed since. Your pages stay as they are. Add its pages again to see what’s new.' : ''}
        </p>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      {made && (
        <p className="dz-dr-note" role="status">
          “{made.title}” is a new design in My Files, only for you.{' '}
          <a href={`/doc/${made.id}`} target="_blank" rel="noopener noreferrer">Open the copy</a>
        </p>
      )}
      {list === null ? (
        <p className="dz-dr-note small">One moment…</p>
      ) : !list.length ? (
        <p className="dz-dr-note small">No team templates yet. When a colleague shares a design with you as a team template, it appears here.</p>
      ) : (
        <ul className="dz-team" aria-label="Your team’s templates">
          {list.map((t) => {
            const name = t.meta.template?.name || t.d.title;
            const fixed = t.els.filter((e) => e.fixed).length;
            return (
              <li key={t.d.id}>
                {t.pages[0] && <PagePreview page={t.pages[0]} els={t.els} env={{ imgs, view: 'all', accent: t.meta.accent ?? cx.accent }} max={120} label={`First page of ${name}`} />}
                <div className="dz-team-t">
                  <strong>{name}</strong>
                  <span>{[t.meta.template?.about, `${t.pages.length === 1 ? '1 page' : `${t.pages.length} pages`}, from ${t.d.ownerName}`].filter(Boolean).join('. ')}</span>
                  {fixed > 0 && <span className="dz-team-fixed"><UiIcon name="lock" /> {fixed === 1 ? '1 thing stays' : `${fixed} things stay`} as the template has it</span>}
                  <div className="dz-cm-acts">
                    <button type="button" className="btn small-btn primary" onClick={() => void usePages(t)} disabled={!cx.canEdit || !!busy}>{busy === t.d.id ? 'Adding…' : 'Add its pages here'}</button>
                    {!cx.learnerUser && <button type="button" className="btn small-btn" onClick={() => void copy(t)} disabled={!!busy}>{busy === 'copy-' + t.d.id ? 'Making the copy…' : 'Make my own copy'}</button>}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
