import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { PCheck, PSeg } from '../editor/ElementPanel';
import { registerElement } from '../editor/elementKinds';
import { newId } from '../lib/tasks';
import { MiniStage } from './Stage';
import { DEMO_ITEMS, GAME_THEME, MINI_GAMES, MINI_THEMES, miniName, type MiniAttrs, type MiniItem } from './model';

// MOCK-UP (stage 1). A minigame inside a task. Click it to select it; its settings are in the
// right-hand pane (the slot is in TaskPane). Every change is kept as it is made.

function Pane({ a, set }: { a: MiniAttrs; set: (p: Partial<MiniAttrs>) => void }) {
  const row = (i: number, p: Partial<MiniItem>) => set({ items: a.items.map((x, j) => (j === i ? { ...x, ...p } : x)) });
  const stop = (e: React.KeyboardEvent) => e.stopPropagation();
  return (
    <div className="mg-pane" role="group" aria-label="Minigame settings">
      <h2>Minigame</h2>
      <section>
        <h3>Game</h3>
        <div className="mg-games" role="radiogroup" aria-label="Game">
          {MINI_GAMES.map((g) => <button key={g.k} type="button" role="radio" aria-checked={a.game === g.k} onClick={() => set({ game: g.k, theme: undefined })}>{g.name}<small>{g.line}</small></button>)}
        </div>
        <p className="mg-note">Change the game whenever you like. Your words stay.</p>
      </section>
      <section>
        <h3>Theme</h3>
        <div className="mg-themes" role="radiogroup" aria-label="Theme">
          {MINI_THEMES.map((t) => <button key={t.k} type="button" role="radio" aria-checked={(a.theme || GAME_THEME[a.game]) === t.k} onClick={() => set({ theme: t.k })}><i style={{ background: t.swatch }} />{t.name}</button>)}
        </div>
      </section>
      <section>
        <h3>Words and clues</h3>
        <div className="mg-rows">
          {a.items.map((x, i) => (
            <div key={i}>
              <input aria-label={`Word ${i + 1}`} value={x.w} placeholder="Word" onKeyDown={stop} onChange={(e) => row(i, { w: e.target.value })} />
              <input aria-label={`Clue ${i + 1}`} value={x.c} placeholder="Clue" onKeyDown={stop} onChange={(e) => row(i, { c: e.target.value })} />
            </div>
          ))}
          <button type="button" className="mg-add" onClick={() => set({ items: [...a.items, { w: '', c: '' }] })}>Add a word</button>
        </div>
      </section>
      <section>
        <h3>Play</h3>
        <div className="mg-two">
          <PSeg label="Time" value={a.time} options={[['off', 'Off'], ['1', '1 min'], ['2', '2 min']]} set={(time) => set({ time })} />
          <PSeg label="Lives" value={a.lives} options={[['off', 'Off'], ['3', '3'], ['5', '5']]} set={(lives) => set({ lives })} />
        </div>
      </section>
      <section>
        <h3>Share by link</h3>
        <PCheck on={a.link} set={(link) => set({ link })}>Anyone with the link can play</PCheck>
        {a.link && (
          <>
            <div className="mg-link"><input readOnly aria-label="Link" value="eltsuite.com/g/k7m2xq" /><button type="button">Copy link</button></div>
            <p className="mg-note">Players type a first name or a nickname. We keep the name, the score and the time, for 90 days. Turn this off and the link stops working.</p>
            <table className="mg-results">
              <thead><tr><th>Played 14 times</th><th>Score</th><th>Time</th></tr></thead>
              <tbody>
                <tr><td>Mia</td><td>8 of 8</td><td>1:12</td></tr>
                <tr><td>Leo</td><td>7 of 8</td><td>1:40</td></tr>
                <tr><td>Sara</td><td>6 of 8</td><td>2:00</td></tr>
              </tbody>
            </table>
            <p className="mg-note">Hardest word: luggage (5 of 14 got it).</p>
          </>
        )}
      </section>
      <section>
        <h3>On paper</h3>
        <p className="mg-note" style={{ marginTop: 0 }}>A game can’t be printed. The worksheet shows a QR code that opens it.</p>
      </section>
    </div>
  );
}

function MiniGameView({ node, updateAttributes, editor, getPos }: NodeViewProps) {
  const a = node.attrs as MiniAttrs;
  const [slot, setSlot] = useState<Element | null>(null);
  // Chosen: the editor's selection is this game. Read from the editor, so it holds while the element is lifted.
  const [selected, setSelected] = useState(false);
  useEffect(() => {
    const look = () => { try { const at = getPos(); const sel = editor.state.selection as { node?: unknown; from: number }; setSelected(!!sel.node && sel.from === at); } catch { setSelected(false); } };
    look();
    editor.on('transaction', look);
    return () => { editor.off('transaction', look); };
  }, [editor, getPos]);
  useEffect(() => { setSlot(selected ? document.querySelector('.mg-pane-slot') : null); }, [selected]);
  return (
    <NodeViewWrapper className={'block-node mg-node' + (selected ? ' is-selected' : '')} contentEditable={false}>
      <div className={slot ? 'mg-on' : undefined}><MiniStage game={a.game} items={a.items} time={a.time} lives={a.lives} theme={a.theme} /></div>
      {slot && createPortal(<Pane a={a} set={(p) => updateAttributes(p)} />, slot)}
    </NodeViewWrapper>
  );
}

export const MiniGameNode = Node.create({
  name: 'miniGame',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes: () => ({ id: { default: null }, game: { default: 'anagram' }, items: { default: DEMO_ITEMS }, time: { default: '2' }, lives: { default: '3' }, link: { default: false }, theme: { default: null } }),
  parseHTML: () => [{ tag: 'div[data-mini-game]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-mini-game': '' })],
  addNodeView: () => ReactNodeViewRenderer(MiniGameView),
});

export const newMiniGame = (game = 'anagram') => ({ type: 'miniGame', attrs: { id: 'g' + newId(), game, items: DEMO_ITEMS, time: '2', lives: '3', link: false } });

// Its name on the element's grip. Its settings are in the right-hand pane, so it has no window of its own.
registerElement('miniGame', { name: (n) => miniName(String(n.attrs.game)) });
