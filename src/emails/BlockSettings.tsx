import { PField, PHint, PSection, PSeg, PSelect } from '../editor/ElementPanel';
import { WinCloseIcon } from '../components/Window';
import { PICTURES } from '../../functions/emails/catalogue.js';
import { safeLink, type Block, type BlockType, type EmailDef, type Rule, type When } from '../../functions/emails/render.js';

// The right of the email editor: what the chosen block and chip do. Their words are written on the page.

export const KINDS: { k: BlockType; name: string; about: string }[] = [
  { k: 'text', name: 'Text', about: 'A paragraph.' },
  { k: 'heading', name: 'Heading', about: 'The large line at the top of an email.' },
  { k: 'subheading', name: 'Smaller heading', about: 'Starts a new part.' },
  { k: 'label', name: 'Small label', about: 'A few words in capitals, above a heading.' },
  { k: 'small', name: 'Small text', about: 'For notes, in grey.' },
  { k: 'button', name: 'Button', about: 'One thing to press.' },
  { k: 'picture', name: 'Picture', about: 'As wide as the email.' },
  { k: 'panel', name: 'Panel', about: 'Text on a tinted ground, to stand out.' },
  { k: 'list', name: 'List', about: 'Short points, one under another.' },
  { k: 'code', name: 'Code', about: 'Large letters to copy, such as an invitation code.' },
  { k: 'line', name: 'Line', about: 'Divides two parts.' },
  { k: 'footer', name: 'Footer', about: 'Small text at the very bottom.' },
];
export const kindName = (def: EmailDef, b: Block) => (b.type === 'part' ? def.parts?.find((p) => p.k === b.k)?.label ?? 'Part' : KINDS.find((k) => k.k === b.type)!.name);
// Blocks that are words in one style each: one can become another.
export const TEXTS: BlockType[] = ['text', 'heading', 'subheading', 'label', 'small', 'panel', 'code', 'footer'];

const TESTS: [string, string][] = [['filled', 'has something in it'], ['empty', 'is empty'], ['is', 'is'], ['not', 'isn’t'], ['has', 'contains']];
const named = (def: EmailDef, k: string) => def.chips.find((x) => x.k === k)?.label ?? 'something';
const isFact = (def: EmailDef, k: string) => !!def.facts?.some((f) => f.k === k);
/** “they’ll be an admin and Organisation is “Harbour””. */
export const whenWords = (def: EmailDef, w: When) => w.rules.map((r) => (isFact(def, r.k) ? def.facts!.find((f) => f.k === r.k)![r.op as 'yes' | 'no'] : `${named(def, r.k)} ${TESTS.find(([k]) => k === r.op)?.[1]}${r.v ? ` “${r.v}”` : ''}`)).join(w.any ? ' or ' : ' and ');

export function Condition({ def, when, onChange }: { def: EmailDef; when?: When; onChange: (w: When | undefined) => void }) {
  const up = (s: string) => s[0].toUpperCase() + s.slice(1);
  // Something true or not is one plain choice; a chip has a second choice after it.
  const list: [string, string][] = [...(def.facts ?? []).flatMap((f) => [[f.k + ':yes', up(f.yes)], [f.k + ':no', up(f.no)]] as [string, string][]), ...def.chips.map((c) => [c.k, c.label] as [string, string])];
  const fresh = (v: string): Rule => { const [k, op = 'filled'] = v.split(':'); return { k, op }; };
  if (!when) return <><PHint>Everyone who gets this email sees this block.</PHint><button type="button" className="btn small-btn em-start" onClick={() => onChange({ rules: [fresh(list[0][0])] })}>Show this only if…</button></>;
  const set = (i: number, r: Rule) => onChange({ ...when, rules: when.rules.map((x, n) => (n === i ? r : x)) });
  return (
    <div className="em-rules" role="group" aria-label="Show this block only if">
      {when.rules.map((r, i) => (
        <div key={i} className="em-rule">
          <PSelect label={i ? (when.any ? 'or' : 'and') : 'Show this block only if'} aria={`Condition ${i + 1}: what`} value={isFact(def, r.k) ? `${r.k}:${r.op}` : r.k} options={list} set={(k) => set(i, fresh(k))} />
          <button type="button" className="icon-btn em-x" aria-label={`Remove condition ${i + 1}`} data-tip="Remove" onClick={() => onChange(when.rules.length > 1 ? { ...when, rules: when.rules.filter((_, n) => n !== i) } : undefined)}><WinCloseIcon /></button>
          {!isFact(def, r.k) && <PSelect label="" aria={`Condition ${i + 1}: how`} value={r.op} options={TESTS} set={(op) => set(i, ['is', 'not', 'has'].includes(op) ? { k: r.k, op, v: r.v ?? '' } : { k: r.k, op })} />}
          {['is', 'not', 'has'].includes(r.op) && <PField label="" aria={`Condition ${i + 1}: words`} value={r.v ?? ''} set={(v) => set(i, { ...r, v })} />}
        </div>
      ))}
      {when.rules.length > 1 && <PSeg label="Which must be true" value={when.any ? 'any' : 'all'} options={[['all', 'All of them'], ['any', 'Any of them']]} set={(v) => onChange({ rules: when.rules, ...(v === 'any' ? { any: true } : {}) })} />}
      {when.rules.length < 10 && <button type="button" className="el-add" onClick={() => onChange({ ...when, rules: [...when.rules, fresh(list[0][0])] })}>+ Add another condition</button>}
    </div>
  );
}

export function BlockSettings({ def, b, put }: { def: EmailDef; b: Block; put: (b: Block) => void }) {
  const kind = KINDS.find((k) => k.k === b.type), part = b.type === 'part' ? def.parts?.find((p) => p.k === b.k) : undefined;
  const own = b.type === 'picture' && !PICTURES.some((p) => p.src === b.src);
  return (
    <>
      <PSection title={kindName(def, b)}>
        {TEXTS.includes(b.type) ? <PSelect label="Style" value={b.type} options={TEXTS.map((t) => [t, KINDS.find((k) => k.k === t)!.name] as const)} set={(type) => put({ ...b, type })} /> : <PHint>{part ? `${part.about ?? ''} ELT Suite writes this part each time. You can move it, and choose when it shows.` : kind!.about}</PHint>}
        {b.type === 'button' && <>
          <PSelect label="Goes to" value={b.l ?? '-'} options={[...(def.links ?? []).map((l) => [l.k, l.label] as const), ['-', 'A web address']]} set={(l) => put(l === '-' ? { id: b.id, type: b.type, when: b.when, runs: b.runs, u: '' } : { id: b.id, type: b.type, when: b.when, runs: b.runs, l })} />
          {b.l === undefined && <><PField label="Web address" value={b.u ?? ''} placeholder="https://" set={(u) => put({ ...b, u: u.trim() })} />{!safeLink(b.u) && <PHint>Write the whole address, starting with https://. The button shows when it has somewhere to go.</PHint>}</>}
        </>}
        {b.type === 'picture' && <>
          <PSelect label="Picture" value={own ? '-' : b.src!} options={[...PICTURES.map((p) => [p.src, p.label] as const), ['-', 'From a web address']]} set={(src) => put(src === '-' ? { ...b, src: '', alt: '' } : { ...b, src, alt: PICTURES.find((p) => p.src === src)!.alt })} />
          {own && <PField label="Web address of the picture" value={b.src ?? ''} placeholder="https://" set={(src) => put({ ...b, src: src.trim() })} />}
          <PField label="What the picture shows" area rows={2} value={b.alt ?? ''} set={(alt) => put({ ...b, alt })} />
          <PHint>Read aloud to people who can’t see the picture, and shown when pictures are off.</PHint>
        </>}
      </PSection>
      <PSection title="When it shows"><Condition def={def} when={b.when} onChange={(when) => put({ ...b, when })} /></PSection>
    </>
  );
}
