import { useEffect, useRef, useState } from 'react';
import { LANGUAGES, saveLearnerLangs, saveMyLangs } from '../lib/langs';
import { tell } from '../lib/ask';
import { tr } from '../lib/terms';
import { UiIcon } from './UiIcon';
import { PickSheet } from './phone/PickSheet';

// A teacher marks them in Learners; a learner changes their own in Settings (`self`). The same chips and sheet for both.
type Who = { id: string; displayName: string; langs?: string[] };
const ABOUT = 'Dictionary entries in this class can have a translation in each language. Learners see their own.';
export const SELF = 'You see translations of words in these languages, when your teacher has added them.';

// The languages a learner speaks: on a phone they are ticked in a sheet, the class's own languages first.
export function Languages({ classId, learner, all, self, onClose }: { classId: string; learner: Who; all: Who[]; self?: boolean; onClose: () => void }) {
  const langs = learner.langs ?? [], used = [...new Set(all.flatMap((l) => l.langs ?? []))];
  const save = (next: string[]) => void (self ? saveMyLangs(classId, learner.id, next) : saveLearnerLangs(classId, learner.id, next, all)).catch(() => tell('We couldn’t save the languages. Try again.'));
  const flip = (v: string) => save(langs.includes(v) ? langs.filter((x) => x !== v) : [...langs, v]);
  return <PickSheet title={self ? 'Languages you speak' : `Languages ${learner.displayName.split(' ')[0]} speaks`} many find options={[...new Set([...used, ...LANGUAGES])].map((v) => ({ v, label: v }))} chosen={langs} onPick={flip} onClose={onClose}
    onOther={(t) => { const v = t.replace(/^./, (x) => x.toUpperCase()); if (!langs.includes(v)) save([...langs, v]); }} foot={self ? SELF : tr(ABOUT)} />;
}

// The languages a learner speaks, as chips. Used for translations in dictionary entries.
export function LangChips({ classId, learner, all, edits, self }: { classId: string; learner: Who; all: Who[]; edits: boolean; self?: boolean }) {
  const langs = learner.langs ?? [];
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  const used = [...new Set(all.flatMap((l) => l.langs ?? []))];
  const save = (next: string[]) => void (self ? saveMyLangs(classId, learner.id, next) : saveLearnerLangs(classId, learner.id, next, all)).catch(() => tell('We couldn’t save the languages. Try again.'));
  const add = (v: string) => {
    const t = v.trim().replace(/^./, (c) => c.toUpperCase());
    if (t && !langs.includes(t)) save([...langs, t]);
    setQ('');
  };
  const options = [...used.filter((u) => !LANGUAGES.includes(u)), ...LANGUAGES].filter((x) => !langs.includes(x) && x.toLowerCase().startsWith(q.trim().toLowerCase()));
  const top = [...used.filter((u) => !langs.includes(u)), ...options.filter((o) => !used.includes(o))].filter((x) => x.toLowerCase().startsWith(q.trim().toLowerCase())).slice(0, 8);
  return (
    <span className="lang-chips" ref={ref}>
      {langs.map((x) => (
        <span key={x} className="lang-chip">
          {x}
          {edits && <button type="button" aria-label={`Remove ${x}`} onClick={() => save(langs.filter((y) => y !== x))}>
            <UiIcon name="close" size={12} />
          </button>}
        </span>
      ))}
      {edits && <button type="button" className={'lang-add' + (langs.length ? '' : ' none')} onClick={() => setOpen((o) => !o)} aria-label={self ? 'Add a language' : `Add a language for ${learner.displayName}`} title={self ? undefined : 'Add a language they speak'}>
        {langs.length ? <UiIcon name="plus" size={14} /> : 'Add a language'}
      </button>}
      {open && (
        <span className="lang-pop">
          <input autoFocus value={q} placeholder="Language" onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => (e.key === 'Enter' && (e.preventDefault(), add(top[0] ?? q)), e.key === 'Escape' && setOpen(false))} aria-label="Language" />
          <span className="lang-opts">
            {top.map((o) => (
              <button key={o} type="button" className={used.includes(o) ? 'in-class' : ''} onClick={() => add(o)}>
                {o}
              </button>
            ))}
          </span>
          <span className="hint">{self ? SELF : tr(ABOUT)}</span>
        </span>
      )}
    </span>
  );
}
