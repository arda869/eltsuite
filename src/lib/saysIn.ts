import type { JSONContent } from '@tiptap/react';
import { saysOf } from '../../functions/minigames/play.js';
import { computerCount } from '../communicative/computerPlayer';
import { FISH_COMPUTERS, fishSpoken } from '../communicative/goFish';
import { gridSpoken } from '../communicative/gridgame/game';
import { configFromNode } from '../communicative/model';
import { wayOfSettings } from '../communicative/way';
import { saidEitherSide } from '../flash/study';
import type { MiniGame } from '../minigames/model';
import { canSay, type ToSay } from './aiVoice';
import { defSays, dictationSays, ipaSays, pairSays } from './sayWhat';

// Everything in a lesson that the AI voice says: what a downloaded file has to carry (src/offline/voices.ts). own: the
// id of the teacher's recording of the same words, which is heard instead.
export type InLesson = { what: ToSay; own?: string };

/* eslint-disable @typescript-eslint/no-explicit-any */
export function saysIn(content: JSONContent | null | undefined): InLesson[] {
  const out: InLesson[] = [], add = (what: ToSay, own?: string) => { if (canSay(what)) out.push({ what, ...(own ? { own } : {}) }); };
  const walk = (n: JSONContent) => {
    const a: Record<string, any> = n.attrs ?? {};
    if (n.type === 'ipa' && a.listen === 'voice') add(ipaSays(a.say ?? '', a.text ?? '', a.accent));
    if (n.type === 'pq' && a.kind === 'dictation') add(dictationSays(a.data ?? {}, a.data?.say ?? a.data?.sentence));
    if (n.type === 'pq' && a.kind === 'pairs') for (const it of a.data?.items ?? []) if (it?.say?.trim() && (it.options ?? []).length > 1) add(pairSays(a.data, it));
    if (n.type === 'flashDeck' && a.deck?.cards) for (const what of saidEitherSide(a.deck.cfg, a.deck.cards)) add(what);
    if (n.type === 'miniGame' && a.mini) { const g = a.mini as MiniGame; for (const what of saysOf(g)) add(what, g.sounds?.find((s) => s.say === what.text)?.audioId); }
    if (n.type === 'communicativeActivity' && ['goFish', 'ships', 'secretPicture'].includes(a.kind)) for (const x of saidByComputers(n)) add(x.what, x.own);
    // A definition is a mark: a word written in two styles is still one word.
    let word = '', about: any = null;
    const end = () => { if (word && about) add(defSays(word, about)); word = ''; about = null; };
    for (const c of n.content ?? []) {
      const data = c.marks?.find((m) => m.type === 'definition')?.attrs?.data;
      if (!data || JSON.stringify(data) !== JSON.stringify(about)) end();
      if (data) { about = data; word += c.text ?? ''; }
      walk(c);
    }
    end();
  };
  if (content) walk(content);
  return out;
}

/** What the computer players say in a game a learner plays on their own, each in a voice of its own. */
export function saidByComputers(node: JSONContent): InLesson[] {
  const c = configFromNode(node, 'own');
  if (wayOfSettings(c.kind, c.settings) !== 'own') return [];
  const fish = c.kind === 'goFish', texts = fish ? fishSpoken(c) : gridSpoken(c);
  return Array.from({ length: fish ? computerCount(c.settings.computers ?? FISH_COMPUTERS) : 1 }, (_, voice) => texts.map((text) => ({ what: { text, voice }, own: c.settings.sounds?.find((s) => s.voice === voice && s.say === text)?.audioId }))).flat();
}
