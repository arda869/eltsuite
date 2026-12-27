import type { JSONContent } from '@tiptap/react';
import { allInWords, inWords } from '../../functions/emoji/teaching.js';
import { forGuest } from '../../functions/minigames/play.js';
import { ACTIVITY_LABELS, configFromNode, validateActivity } from '../communicative/model';
import { credit } from '../lib/brand';
import { lessonFonts } from '../lib/lessonStyle';
import { audioUrl } from '../lib/media';
import { miniNeeds } from '../minigames/MiniFields';
import { lookOf, MINI_SETTINGS, miniName, type MiniGame, type MiniLook } from '../minigames/model';
import { miniArt, shippedArt, type GameArt } from './gameArt';
import type { GameSource } from './gameSource';
import type { OfflineFile } from './export';
import { offlineHtml } from './html';
import { voicesFor } from './voices';
import { saidByComputers, type InLesson } from '../lib/saysIn';
import { saysOf } from '../../functions/minigames/play.js';
import { ASSET, type GamePackage } from './package';
import { CantDownload, face, FACE, fileNameOf, holder, inside, part } from './pack';
import { TABLE_GAMES } from './tableGames';

// Makes a game into one file that opens without the internet: the cover every downloaded file has, then the real game
// in its own look. It has only what a player needs, as a link to play has (forGuest): no notes and no other games.

type Holder = ReturnType<typeof holder>;
/** What couldn’t be put in the file. The game is made without it. */
type Lost = Set<string>;
const PLACE = new RegExp('^' + ASSET);

export async function makeGameFile(source: GameSource): Promise<OfflineFile> {
  const held = holder('This game has more than 200 MB of pictures and recordings. Use smaller ones, then download it again.'), lost: Lost = new Set();
  const made = source.table ? await table(source, held, lost) : await minigame(source, held, lost);
  const { voices, missing } = await voicesFor(made.says, held.embed, source.space);
  const { look, name, art, player, words } = made, title = inWords(source.title.trim()) || name, work = credit(), signed = work.by.split(' · Made with ELT Suite')[0];
  const data: GamePackage = {
    id: Math.random().toString(36).slice(2, 12), title, name, look, credit: work, art: made.key, made: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
    ...(made.mini ? { mini: { ...made.mini, title, look } } : { table: made.table }), voices,
  };
  const [js, css, faces] = await Promise.all([part(player + '.js'), part(player + '.css'), letters(look, title + work.by + words, !!made.table)]);
  const html = offlineHtml({
    data: allInWords(data), assets: held.assets, js, css, faces: faces.first, moreFaces: faces.rest,
    cover: { title, kicker: title === name ? '' : name, by: signed === 'Prepared' ? '' : signed, art: `<img src="${art.url}" alt="">`, style: look === 'young' ? 'young' : 'adult', colour: art.colour, what: 'game' },
  });
  return { name: fileNameOf(title, 'Game'), html, warnings: [...lost], silent: missing };
}

type Made = { look: MiniLook; name: string; art: GameArt; key: string; player: string; words: string; mini?: MiniGame; table?: JSONContent; says: InLesson[] };

async function minigame({ mini, title, space, usual }: GameSource, { embed }: Holder, lost: Lost): Promise<Made> {
  const game = { ...mini!, settings: { ...MINI_SETTINGS, ...mini!.settings } }, needs = miniNeeds(game);
  if (needs) throw new CantDownload(`This game isn’t ready to download yet. ${needs}`);
  // A picture or recording goes in the file and keeps the way a game names one: “media:” and its place there.
  const put = async (url: string, what: string, from = space) => { try { return (await embed(url, from)).replace(PLACE, ''); } catch (e) { if (e instanceof CantDownload) throw e; lost.add(what); return ''; } };
  const pictures = async (list?: string[]) => list && Promise.all(list.map(async (src) => { const at = src && (await put(src, 'one or more pictures')); return at && 'media:' + at; }));
  const items = await Promise.all(game.items.map(async (i) => ({ ...i, ...(i.p ? { p: await pictures(i.p) } : {}), ...(i.cp ? { cp: await pictures(i.cp) } : {}) })));
  const out = forGuest({ ...game, items } as MiniGame, title), look = lookOf(game, usual);
  if (miniNeeds(out)) throw new CantDownload('We couldn’t get this game’s pictures just now. Check your connection and try again. Your game is still here.');
  const own = new Map<string, string>();
  if (out.sounds) out.sounds = (await Promise.all(out.sounds.map(async (s) => ({ ...s, audioId: await put('media:' + s.audioId, 'one or more recordings') })))).filter((s) => s.audioId);
  await Promise.all(game.items.flatMap((i, n) => (['p', 'cp'] as const).flatMap((k) => (i[k] ?? []).map(async (src, m) => { const at = items[n][k]?.[m]; if (at) own.set(at, src.startsWith('media:') ? await audioUrl(space, src.slice(6)).catch(() => '') : src); }))));
  return {
    look, name: miniName(game.game), key: `${game.game}:${look}`, player: `minigame-${look === 'simple' ? 'simple' : '3d'}`, words: JSON.stringify(out), mini: out,
    // A word with a recording in the file has no need of the voice.
    says: saysOf(out).filter((x) => !out.sounds?.some((s) => s.say === x.text)).map((what) => ({ what })),
    art: await miniArt({ ...out, look }, look, async (src) => own.get(src) ?? src),
  };
}

// What a card has that its game uses. The rest stays with the teacher.
const CARD = ['activityItemId', 'title', 'match', 'picture', 'howMany', 'accepted'];
async function table({ table: node, space, usual }: GameSource, { embed }: Holder, lost: Lost): Promise<Made> {
  const c = configFromNode(node!, 'own'), kind = c.kind, problem = validateActivity(c)[0]?.message;
  if (!TABLE_GAMES[kind]) throw new CantDownload('This activity needs more than one person, so it can’t be downloaded as a game.');
  if (problem) throw new CantDownload(`This game isn’t ready to download yet. ${problem}`);
  const look = c.settings.look ?? usual ?? 'adult';
  const cards = await Promise.all((node!.content ?? []).map(async (card) => {
    const attrs = Object.fromEntries(CARD.filter((k) => card.attrs?.[k] !== undefined).map((k) => [k, card.attrs![k]])), src = attrs.picture?.src as string | undefined;
    if (src) try { attrs.picture = { ...attrs.picture, src: await embed(src, space) }; } catch (e) { if (e instanceof CantDownload) throw e; lost.add('one or more pictures'); delete attrs.picture; }
    return { type: card.type, attrs, ...(attrs.title ? {} : { content: card.content }) };
  }));
  const sounds = (await Promise.all((c.settings.sounds ?? []).map(async (s) => { try { return { ...s, audioId: (await embed('media:' + s.audioId, space)).replace(PLACE, '') }; } catch (e) { if (e instanceof CantDownload) throw e; lost.add('one or more recordings'); return null; } }))).filter((s) => !!s);
  const { tableArt } = await import('./tableArt'), art = await shippedArt(tableArt(kind, look));
  const out: JSONContent = { type: node!.type, attrs: { id: node!.attrs?.id, kind, settings: { ...node!.attrs?.settings, look, sounds } }, content: cards };
  return { look, name: ACTIVITY_LABELS[kind], key: `${kind}:${look}`, player: `table-${look === 'simple' ? 'simple' : '3d'}`, words: JSON.stringify(out), art, table: out, says: saidByComputers(out).filter((x) => !x.own) };
}

/** Only the letters this game is written in: those of its cover first. */
async function letters(look: MiniLook, words: string, cards: boolean) {
  const all = lessonFonts().match(FACE) ?? [], of = (name: string) => all.filter((f) => f.includes(name));
  const fraunces = face('Fraunces', '/fonts/Fraunces.ttf', 'font-weight:100 900'), karla = face('Karla', '/fonts/Karla.ttf', 'font-weight:100 900'), young = look === 'young';
  const playpen = of('Playpen').filter((f) => (f.includes('vietnamese') ? /[\u0102\u0103\u0110\u0111\u0128\u0129\u0168-\u01b0\u1ea0-\u1ef9]/.test(words) : f.includes('latin-ext') ? /[\u0100-\u024f\u1e00-\u1eff]/.test(words) : true));
  // Phonemes are written in letters of their own.
  const ipa = /[\u0250-\u02af\u02c8\u02cc\u02d0]|"ipa"/.test(words) ? of('Lesson IPA').map((f) => f.replace('Lesson IPA', 'Noto Sans')) : [];
  const [first, rest] = await Promise.all([inside(young ? [...playpen, karla] : [fraunces, karla]), inside([...(look === 'simple' ? [] : [face('"Lilita One"', '/fonts/lilita/LilitaOne-Regular.ttf')]), ...(young && cards ? [fraunces] : []), ...ipa])]);
  return { first, rest };
}
