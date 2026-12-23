import { createRoot } from 'react-dom/client';
import '../src/styles.css';
import { MiniPlayer } from '../src/minigames/MiniPlayer';
import { newMini, type MiniItem, type MiniKind } from '../src/minigames/model';

// One minigame on a page of its own, for test/minigames-player.mjs and for pictures.
// &recorded=ship|sheep gives these words a recording: a short tone, asked for by its id (window.miniAsked).
// ?game= &words=a:clue|b:clue &time= &lives= &shuffle=0 &rush=0 &sound=0 &seed= &fill=1 &start=1
/** A fifth of a second of sound, as a data URL. */
const tone = () => { const n = 1600, b = new DataView(new ArrayBuffer(44 + n * 2)), put = (at: number, s: string) => [...s].forEach((c, i) => b.setUint8(at + i, c.charCodeAt(0))); put(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); put(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, 8000, true); b.setUint32(28, 16000, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); put(36, 'data'); b.setUint32(40, n * 2, true); for (let i = 0; i < n; i++) b.setInt16(44 + i * 2, Math.sin(i / 3) * 9000, true); return 'data:audio/wav;base64,' + btoa(String.fromCharCode(...new Uint8Array(b.buffer))); };
const q = new URLSearchParams(location.search), game = newMini((q.get('game') as MiniKind) || 'bridge');
game.items = (q.get('words') ?? 'planet:The Earth is one.|butterfly:An insect with large, coloured wings|umbrella:You need it when it rains.|bridge:It takes you over a river.|library:You can borrow books here.|breakfast:The first meal of the day').split('|').map((x): MiniItem => { const [w, ...c] = x.split(':'); return { w, c: c.join(':') }; });
game.settings = { time: Number(q.get('time') ?? 0), lives: Number(q.get('lives') ?? 3), shuffle: q.get('shuffle') === '1', sound: q.get('sound') !== '0', rush: q.get('rush') !== '0' };
const sounds = q.get('recorded')?.split('|').map((say) => ({ say, audioId: say, by: 'voice' as const })); if (sounds) game.sounds = sounds;
const asked: string[] = []; Object.assign(window, { miniAsked: asked });
const log: unknown[] = []; Object.assign(window, { miniLog: log });
createRoot(document.getElementById('root')!).render(<div style={q.get('fill') ? { height: '100dvh' } : { maxWidth: 1100, margin: '0 auto', padding: 8 }}><MiniPlayer game={game} seed={q.get('seed') ?? 'a'} fill={!!q.get('fill')} start={!!q.get('start')} me="me" load={async (id) => { asked.push(id); return tone(); }} onAnswer={(a) => log.push(a)} onDone={(r) => log.push({ done: r })} /></div>);
