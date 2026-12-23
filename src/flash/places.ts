import type { Field, FlashConfig } from '../lib/flash';
import { CLASS_FIELD, rolesOf, wordy } from './sides';

// Where a card keeps each thing: its word, meaning, example, picture, sound, pronunciation and word
// class. A set that has no place for one gets it the first time it is used, on the side it belongs to;
// nothing a set already has is moved or renamed.

export type Part = 'word' | 'meaning' | 'example' | 'ipa' | 'pic' | 'audio' | 'class';

export function placeOf(cfg: FlashConfig, part: Part): string | undefined {
  const r = rolesOf(cfg);
  if (part === 'word') return r.target ?? cfg.fields.find(wordy)?.id;
  if (part === 'meaning') return r.meaning;
  if (part === 'example') return r.example;
  if (part === 'ipa') return r.ipa ?? cfg.fields.find((f) => f.type === 'ipa')?.id;
  if (part === 'audio') return r.audio;
  if (part === 'class') return cfg.fields.find((f) => f.id === CLASS_FIELD || (f.type === 'text' && /^(word class|part of speech)$/i.test(f.name)))?.id;
  return cfg.fields.find((f) => f.type === 'image')?.id;
}

const NEW: Record<Part, Field> = {
  word: { id: 'word', name: 'Word', type: 'text' },
  meaning: { id: 'meaning', name: 'Meaning', type: 'text' },
  example: { id: 'example', name: 'Example', type: 'text' },
  ipa: { id: 'ipa', name: 'Pronunciation', type: 'ipa' },
  pic: { id: 'pic', name: 'Picture', type: 'image' },
  audio: { id: 'audio', name: 'Recording', type: 'audio' },
  class: { id: CLASS_FIELD, name: 'Word class', type: 'text' },
};

export function withPlace(cfg: FlashConfig, part: Part): { cfg: FlashConfig; id: string } {
  const has = placeOf(cfg, part);
  if (has) return { cfg, id: has };
  const base = NEW[part];
  let id = base.id;
  for (let n = 2; cfg.fields.some((f) => f.id === id); n++) id = base.id + n;
  // The word's own side takes how it sounds and its picture; the other side takes what it means.
  const word = placeOf(cfg, 'word');
  const wordSide = word && cfg.back.includes(word) && !cfg.front.includes(word) ? 'back' : 'front';
  const side = part === 'word' || part === 'ipa' || part === 'pic' || part === 'audio' ? wordSide : wordSide === 'front' ? 'back' : 'front';
  return {
    id,
    cfg: {
      ...cfg,
      fields: [...cfg.fields, { ...base, id }],
      [side]: [...cfg[side], id],
      ...(part === 'example' ? { roles: { ...(cfg.roles ?? {}), example: id } } : {}),
    },
  };
}

/** The set's other fields, which have no place of their own on a row. */
export const extraFields = (cfg: FlashConfig): Field[] => {
  const own = new Set((['word', 'meaning', 'example', 'ipa', 'pic', 'audio', 'class'] as Part[]).map((p) => placeOf(cfg, p)));
  return cfg.fields.filter((f) => !own.has(f.id));
};
