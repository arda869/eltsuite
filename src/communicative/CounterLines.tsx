import { useState } from 'react';
import { counterCols, counterLabel, counterLines, lineKey } from './counters';
import type { ActivityConfig, ActivitySettings } from './model';
import { CounterEnd, CounterRoad } from './startFinish';
import './games.css';

// Draw the board's lines: choose a space, then another, to join them or take the line away.
export function LineDrawer({ config: c, update }: { config: ActivityConfig; update: (patch: Partial<ActivitySettings>) => void }) {
  const [from, setFrom] = useState('');
  const cols = counterCols(c), rows = Math.max(1, Math.ceil(c.items.length / cols)), lines = counterLines(c);
  const index = (id: string) => c.items.findIndex(i => i.id === id), at = (n: number) => ({ x: n % cols + .5, y: Math.floor(n / cols) + .5 });
  const choose = (id: string) => {
    if (!from) { setFrom(id); return; }
    if (from === id) { setFrom(''); return; }
    const key = lineKey(from, id), now = new Set(lines.map(([a, b]) => lineKey(a, b)));
    if (now.has(key)) now.delete(key); else now.add(key);
    update({ counterLines: [...now] }); setFrom('');
  };
  return <div className="ct-draw" style={{ ['--ct-cols' as string]: cols }}>
    <span className="hint" role="status">{from ? `Choose another space to join it to space ${index(from) + 1}. If a line already joins them, it’s removed.` : 'Choose two spaces to join them with a line. Choose them again to remove the line.'}</span>
    <div className="ct-board">
      <svg className="ct-lines pa-ct-lines" viewBox={`0 0 ${cols} ${rows}`} preserveAspectRatio="none" aria-hidden="true"><CounterRoad lines={lines.map(([a, b]) => [at(index(a)), at(index(b))])} /></svg>
      {c.items.map((item, n) => <button type="button" key={item.id} className={`ct-space ${item.special ?? ''} ${from === item.id ? 'on' : ''}`} style={{ gridColumn: n % cols + 1, gridRow: Math.floor(n / cols) + 1 }} aria-pressed={from === item.id} aria-label={`Space ${n + 1}: ${counterLabel(item) || 'empty'}. Joined to ${lines.filter(([a, b]) => a === item.id || b === item.id).map(([a, b]) => index(a === item.id ? b : a) + 1).join(', ') || 'no spaces'}.`} onClick={() => choose(item.id)}>
        {item.special === 'start' || item.special === 'finish' ? <CounterEnd item={item} special={item.special} /> : <><b className="ct-n" aria-hidden="true">{n + 1}</b><span className="ct-text">{counterLabel(item) || '…'}</span></>}
      </button>)}
    </div>
    <span className="hint">{lines.length} {lines.length === 1 ? 'line' : 'lines'}.</span>
  </div>;
}
