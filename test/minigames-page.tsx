import { createRoot } from 'react-dom/client';
import '../src/styles.css';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { MiniPlayer, type MiniPlayerProps } from '../src/minigames/MiniPlayer';
import { MiniSentenceFields, MiniSentenceNotes } from '../src/minigames/MiniSentenceFields';
import { MiniOptions, MiniWords } from '../src/minigames/MiniFields';
import { MiniSoundFields } from '../src/minigames/MiniSoundFields';
import { mergePlays, type MiniPlay } from '../src/minigames/rules';
import { MINI_GAMES, newMini, type MiniItem, type MiniKind } from '../src/minigames/model';
import { MINI_SETS, setGame } from '../src/minigames/sets';

// One minigame on a page of its own, for test/minigames-player.mjs and for pictures.
// &recorded=ship|sheep gives these words a recording: a short tone, asked for by its id (window.miniAsked).
// window.miniClock stands in for the time, for a picture of one moment.
// &set=0: the first of the game's ready-made sets, in place of the words. &look=young. &keep={"best":3}: any other setting.
// ?game= &words=a:clue|b:clue &time= &lives= &shuffle=0 &rush=0 &sound=0 &plays= &capitals=1 &seed= &fill=1 &start=1 &look=young
/** A fifth of a second of sound, as a data URL. */
const tone = () => { const n = 1600, b = new DataView(new ArrayBuffer(44 + n * 2)), put = (at: number, s: string) => [...s].forEach((c, i) => b.setUint8(at + i, c.charCodeAt(0))); put(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); put(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, 8000, true); b.setUint32(28, 16000, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); put(36, 'data'); b.setUint32(40, n * 2, true); for (let i = 0; i < n; i++) b.setInt16(44 + i * 2, Math.sin(i / 3) * 9000, true); return 'data:audio/wav;base64,' + btoa(String.fromCharCode(...new Uint8Array(b.buffer))); };
// media:pic-1f431 is a picture of that sign on a plain ground, -wide or -tall for another shape.
const drawn = (id: string) => { const m = /^pic-([0-9a-f]+)(-wide|-tall)?$/.exec(id); if (!m) return ''; const c = document.createElement('canvas'), n = parseInt(m[1], 16); c.width = m[2] === '-wide' ? 480 : m[2] ? 240 : 320; c.height = m[2] === '-tall' ? 360 : 280; const x = c.getContext('2d')!; x.fillStyle = `hsl(${(n * 47) % 360} 55% 86%)`; x.fillRect(0, 0, c.width, c.height); x.font = '190px "Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String.fromCodePoint(n), c.width / 2, c.height / 2 + 12); return c.toDataURL('image/png'); };
const q = new URLSearchParams(location.search), game = newMini((q.get('game') as MiniKind) || 'bridge');
game.items = (q.get('words') ?? 'planet:The Earth is one.|butterfly:An insect with large, coloured wings|umbrella:You need it when it rains.|bridge:It takes you over a river.|library:You can borrow books here.|breakfast:The first meal of the day').split('|').map((x): MiniItem => { const [w, ...c] = x.split(':'); return { w: w.replace(/~/g, '|'), c: c.join(':') }; });
if (q.get('items')) game.items = JSON.parse(q.get('items')!); // &items=[{w, c, p, cp, rich}]: words with formatting and pictures
game.settings = { time: Number(q.get('time') ?? 0), lives: Number(q.get('lives') ?? 3), shuffle: q.get('shuffle') === '1', sound: q.get('sound') !== '0', rush: q.get('rush') !== '0', ...(q.get('plays') ? { plays: Number(q.get('plays')) } : {}), ...(q.get('capitals') ? { capitals: true } : {}) };
const ready = MINI_SETS.filter((s) => s.game === game.game)[Number(q.get('set') ?? (['noughts', 'odd', 'missing', 'track'].includes(game.game) ? 0 : -1))];
if (ready && !q.get('words')) { const g = setGame(ready); game.items = g.items; game.settings = { ...game.settings, ...g.settings, shuffle: game.settings.shuffle, sound: game.settings.sound, time: game.settings.time, lives: game.settings.lives }; }
Object.assign(game.settings, JSON.parse(q.get('keep') ?? '{}')); if (q.get('items')) game.items = JSON.parse(q.get('items')!); if (q.get('look')) game.look = q.get('look') as 'young' | 'adult';
const sounds = q.get('recorded')?.split('|').map((say) => ({ say, audioId: say, by: 'voice' as const })); if (sounds) game.sounds = sounds;
const asked: string[] = []; Object.assign(window, { miniAsked: asked });
const log: unknown[] = []; Object.assign(window, { miniLog: log });
// &share=key&me=Mia&people=Mia,Ken: a copy several people play, each on a page of their own in the same browser. The
// play goes between the pages as it does between devices: a little late, and put together when two change it at once.
const share = q.get('share'), me = q.get('me') ?? 'me', kept = 'mini:' + share;
const readPlay = (): MiniPlay | null => JSON.parse(localStorage.getItem(kept) ?? 'null');
function Shared({ children }: { children: (p: Partial<MiniPlayerProps>) => ReactNode }) {
  const [play, setPlay] = useState(readPlay), base = useRef(play), [people, setPeople] = useState((q.get('people') ?? me).split(','));
  useEffect(() => {
    Object.assign(window, { miniPeople: (names: string[]) => setPeople(names), miniPlay: () => base.current });
    const hear = (e: StorageEvent) => { if (e.key !== kept) return; window.setTimeout(() => { base.current = readPlay(); setPlay(base.current); }, 40); };
    window.addEventListener('storage', hear); return () => window.removeEventListener('storage', hear);
  }, []);
  const onPlay = (mine: MiniPlay) => { const theirs = readPlay(), next = theirs ? mergePlays(base.current, mine, theirs) : mine; base.current = next; localStorage.setItem(kept, JSON.stringify(next)); setPlay(next); };
  return children({ saved: play, onPlay, me, people: people.map((n) => ({ id: n, name: n })) });
}
const only = (p: Partial<MiniPlayerProps>) => <MiniPlayer game={game} seed={q.get('seed') ?? 'a'} fill={!!q.get('fill')} clock={() => (window as { miniClock?: number }).miniClock ?? Date.now()} start={!!q.get('start')} me={me} load={async (id) => { asked.push(id); return drawn(id) || tone(); }} onAnswer={(a) => log.push(a)} onDone={(r) => log.push({ done: r })} {...p} />;
// &fields=1: what a teacher sets for a game about sounds or made of sentences, or for a quiz, at the width of the settings on the right.
function Fields() { const [g, set] = useState(game); Object.assign(window, { miniGame: g }); return <div style={{ width: 320, padding: 16 }}>{g.game === 'ladder' || g.game === 'double' ? <><MiniWords game={g} onChange={set} space="user:teacher1" /><MiniOptions game={g} onChange={set} /></> : MINI_GAMES.find((k) => k.k === g.game)?.group === 'sentences' ? <><MiniSentenceNotes game={g} /><MiniSentenceFields game={g} onChange={set} space="user:teacher1" /></> : <MiniSoundFields game={g} onChange={set} space="user:teacher1" />}</div>; }
createRoot(document.getElementById('root')!).render(<div style={q.get('fill') ? { height: '100dvh' } : { maxWidth: 1100, margin: '0 auto', padding: 8 }}>{q.get('fields') ? <Fields /> : share ? <Shared>{only}</Shared> : only({})}</div>);
