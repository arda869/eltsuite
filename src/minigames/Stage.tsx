import './minigames.css';
import { GAME_THEME, miniName, type MiniGameKind, type MiniItem, type MiniTheme } from './model';

// MOCK-UP (stage 1). One frame for every game: it keeps its shape and everything inside is sized from
// it, so the whole game always fits and nothing scrolls. Each game is shown at a still moment.

const WIDE = ['AAA.........BBB', '.##.###.###.##.', '.#...........#.', '...##.#.#.##...', '.#...........#.', '.##.###.###.##.', 'CCC.........DDD'];
const TALL = ['AAA.BBB', '.#...#.', '...#...', '.#.#.#.', '.......', '.#.#.#.', '...#...', '.#...#.', 'CCC.DDD'];

function Maze({ map, words, me, chasers, cls }: { map: string[]; words: string[]; me: [number, number]; chasers: [number, number][]; cls: string }) {
  const cols = map[0].length, rows = map.length;
  const at = (x: number, y: number, w = 1) => ({ left: `${(x / cols) * 100}%`, top: `${(y / rows) * 100}%`, width: `${(w / cols) * 100}%`, height: `${(1 / rows) * 100}%` });
  return (
    <div className={'mg-maze ' + cls} style={{ ['--cols' as string]: cols, ['--rows' as string]: rows }}>
      {map.flatMap((row, y) => [...row].map((ch, x) => (ch === '#' ? <i key={x + '.' + y} className="mg-wall" style={at(x, y)} /> : null)))}
      {['A', 'B', 'C', 'D'].map((z, i) => {
        const y = map.findIndex((r) => r.includes(z));
        return <span key={z} className="mg-zone" style={at(map[y].indexOf(z), y, 3)}><b>{words[i]}</b></span>;
      })}
      {chasers.map(([x, y], i) => <i key={i} className="mg-chaser" style={at(x, y)} />)}
      <i className="mg-me" style={at(me[0], me[1])} />
    </div>
  );
}

export function MiniStage({ game, items, time = '2', lives = '3', theme }: { game: MiniGameKind; items: MiniItem[]; time?: string; lives?: string; theme?: MiniTheme }) {
  const list = items.filter((i) => i.w.trim());
  const it = list[0] ?? { w: 'word', c: 'Your clue' };
  const others = list.slice(1).map((i) => i.w);
  const pick = (n: number) => [...others, 'word', 'words', 'clue'].slice(0, n);
  const letters = [...it.w];
  const placed = Math.min(3, Math.max(1, letters.length - 2));
  const rest = letters.slice(placed).map((l, i) => ({ l, i })).sort((a, b) => ((a.i * 7 + 3) % 5) - ((b.i * 7 + 3) % 5));
  const prompt = game === 'remember' ? 'Which words did you see?' : it.c;
  return (
    <div className="mg-wrap">
      <div className={'mg-frame mg-g-' + game + ' mg-t-' + (theme || GAME_THEME[game])} role="group" aria-label={miniName(game)}>
        <div className="mg-top">
          <span className="mg-kicker">{miniName(game)}</span>
          <span className="mg-chips">
            {game !== 'remember' && <span className="mg-chip">3 of {Math.max(list.length, 3)}</span>}
            <span className="mg-chip mg-score">120</span>
            {lives !== 'off' && game !== 'anagram' && game !== 'remember' && <span className="mg-lives" aria-label="2 lives left">{Array.from({ length: Number(lives) }, (_, i) => <i key={i} className={i < 2 ? 'on' : ''} />)}</span>}
          </span>
        </div>
        {time !== 'off' && <div className="mg-clock" role="timer" aria-label="42 seconds left"><i /></div>}
        <p className="mg-prompt">{prompt}</p>
        <div className="mg-play">
          {game === 'anagram' && (
            <div className="mg-ana">
              <div className="mg-slots">{letters.map((l, i) => <span key={i} className={'mg-slot' + (i < placed ? ' full' : i === placed ? ' next' : '')}>{i < placed ? l : ''}</span>)}</div>
              <div className="mg-tiles">{rest.map(({ l, i }) => <button key={i} type="button" className="mg-tile" tabIndex={-1}>{l}</button>)}</div>
              <span className="mg-hint">Tap a letter or type it.</span>
            </div>
          )}
          {game === 'popup' && (
            <div className="mg-holes">
              {[pick(1)[0], '', it.w, '', pick(2)[1], ''].map((w, i) => (
                <span key={i} className={'mg-hole' + (w ? ' up' : '')}>
                  <kbd>{i + 1}</kbd>
                  {w && <b className="mg-card">{w}</b>}
                  <i className="mg-ledge" />
                </span>
              ))}
            </div>
          )}
          {game === 'maze' && (
            <>
              <Maze cls="wide" map={WIDE} words={[pick(1)[0], it.w, pick(2)[1], pick(3)[2]]} me={[7, 3]} chasers={[[4, 0], [10, 6]]} />
              <Maze cls="tall" map={TALL} words={[pick(1)[0], it.w, pick(2)[1], pick(3)[2]]} me={[3, 4]} chasers={[[3, 0], [6, 6]]} />
              <span className="mg-pad" aria-hidden="true"><i className="u" /><i className="l" /><i className="r" /><i className="d" /></span>
            </>
          )}
          {game === 'remember' && (
            <div className="mg-grid">
              {[it.w, 'airport', pick(1)[0], pick(2)[1], 'suitcase', pick(3)[2], 'customs', pick(4)[3], pick(5)[4], 'timetable', pick(6)[5], 'guide'].map((w, i) => (
                <button key={i} type="button" tabIndex={-1} className={'mg-word' + ([0, 3, 7].includes(i) ? ' on' : '')}>{w}</button>
              ))}
            </div>
          )}
        </div>
        {game === 'remember' && <div className="mg-foot"><span>3 of 8 chosen</span><button type="button" className="mg-go" tabIndex={-1}>Check</button></div>}
        {game === 'anagram' && <div className="mg-foot"><button type="button" className="mg-quiet" tabIndex={-1}>Skip this word</button><button type="button" className="mg-go" tabIndex={-1} disabled>Check</button></div>}
      </div>
    </div>
  );
}
