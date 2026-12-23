import { createRoot } from 'react-dom/client';
import '../src/styles.css';
import { MiniPlayer } from '../src/minigames/MiniPlayer';
import { newMini, type MiniItem, type MiniKind } from '../src/minigames/model';

// One minigame on a page of its own, for test/minigames-player.mjs and for pictures.
// ?game= &words=a:clue|b:clue &time= &lives= &shuffle=0 &rush=0 &sound=0 &seed= &fill=1 &start=1
const q = new URLSearchParams(location.search), game = newMini((q.get('game') as MiniKind) || 'bridge');
game.items = (q.get('words') ?? 'planet:The Earth is one.|butterfly:An insect with large, coloured wings|umbrella:You need it when it rains.|bridge:It takes you over a river.|library:You can borrow books here.|breakfast:The first meal of the day').split('|').map((x): MiniItem => { const [w, ...c] = x.split(':'); return { w, c: c.join(':') }; });
game.settings = { time: Number(q.get('time') ?? 0), lives: Number(q.get('lives') ?? 3), shuffle: q.get('shuffle') === '1', sound: q.get('sound') !== '0', rush: q.get('rush') !== '0' };
const log: unknown[] = []; Object.assign(window, { miniLog: log });
createRoot(document.getElementById('root')!).render(<div style={q.get('fill') ? { height: '100dvh' } : { maxWidth: 1100, margin: '0 auto', padding: 8 }}><MiniPlayer game={game} seed={q.get('seed') ?? 'a'} fill={!!q.get('fill')} start={!!q.get('start')} onAnswer={(a) => log.push(a)} onDone={(r) => log.push({ done: r })} /></div>);
