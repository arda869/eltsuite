import { useMemo, useRef, useState } from 'react';
import { Window } from '../components/Window';
import { Chevron } from '../components/Chevron';
import { UiIcon } from '../components/UiIcon';
import { APP_COLOUR, groupsOf } from './catalogue';
import { TemplatePage } from './Preview';
import { miniName } from '../minigames/model';
import type { StartTemplate } from './types';
import './start-pages.css';

const tint = (t: StartTemplate) => ({ ['--app' as string]: APP_COLOUR[t.app] });

// More templates: every template of an app in its groups on the left, and the chosen one's first page,
// large, on the right. On a phone the page opens in place of the list.

export function TemplateBrowser({ list, makeLabel, menu, onMake, onClose }: {
  list: StartTemplate[];
  /** “Make this lesson” */
  makeLabel: (t: StartTemplate) => string;
  /** Making opens a menu first (a lesson's type). */
  menu?: (t: StartTemplate) => boolean;
  onMake: (t: StartTemplate, el: HTMLElement) => void;
  onClose: () => void;
}) {
  const groups = useMemo(() => groupsOf(list), [list]);
  const [group, setGroup] = useState('');
  const [on, setOn] = useState(list[0]);
  const [looking, setLooking] = useState(false); // on a phone: the page, not the list
  const side = useRef<HTMLDivElement>(null);
  const shown = groups.filter((g) => !group || g.name === group);
  const pickGroup = (g: string) => {
    setGroup(g);
    const first = groups.find((x) => x.name === g)?.items[0];
    if (first && on.group !== g) setOn(first);
  };
  return (
    <Window size="xl" steady title="More templates" onClose={onClose} className={'mk-win' + (looking ? ' looking' : '')} bodyClassName="wn-split mk-win-b"
      actions={<>
        <button type="button" className="btn ghost mk-back" onClick={() => setLooking(false)}><UiIcon name="back" size={16} /> All templates</button>
        <button type="button" className="btn primary" aria-haspopup={menu?.(on) ? 'menu' : undefined} onClick={(e) => onMake(on, e.currentTarget)}>{makeLabel(on)}{menu?.(on) && <Chevron />}</button>
      </>}>
      <div className="mk-list">
        <div className="mk-groups" role="group" aria-label="Kinds of template">
          {['', ...groups.map((g) => g.name)].map((g) => <button key={g} type="button" aria-pressed={group === g} onClick={() => pickGroup(g)}>{g || 'All'}</button>)}
        </div>
        {shown.map((g) => (
          <section key={g.name} aria-label={g.name}>
            <h3>{g.name}</h3>
            <div className="mk-grid">
              {g.items.map((t) => (
                <button key={t.app + t.id} type="button" className="mk-card" style={tint(t)} aria-pressed={t.id === on.id && t.app === on.app} onDoubleClick={(e) => !menu?.(t) && onMake(t, e.currentTarget)} onClick={() => { setOn(t); setLooking(true); side.current?.scrollTo(0, 0); }}>
                  <span className="mk-tile"><TemplatePage t={t} /></span>
                  <b>{t.name}</b>
                  <span className="mk-about">{t.about}</span>
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
      <div className="mk-look" ref={side} style={tint(on)}>
        <div className="mk-look-t" aria-live="polite"><h3>{on.name}</h3><p>{on.about}. {on.app === 'pdf' ? 'Print it, or write on it here.' : on.app === 'minigames' ? `Your words open in ${miniName(on.game)}. You can change the words or the game afterwards.` : on.app === 'maps' || on.app === 'charts' ? 'You can move or change everything on the map or chart.' : 'You can change anything you like afterwards.'}</p></div>
        <div className="mk-look-p"><TemplatePage key={on.app + on.id} t={on} /></div>
      </div>
    </Window>
  );
}
