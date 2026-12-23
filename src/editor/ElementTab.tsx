import { useEffect, useRef, type ReactNode } from 'react';
import { frontElementTab, setElementFloats, setElementPaneOpener, setElementTabHost, useElementTab } from './elementTab';
import './element-tab.css';

/** The right-hand pane with tabs: its own content (`first`), and the chosen element's settings.
 * The element's tab opens when an element is chosen and goes when none is. `quiet`: the pane's own
 * content stays in front (while teaching live) until the teacher asks for the element's settings. */
export function ElementTabs({ first, quiet = false, off = false, also, children }: { first: string; quiet?: boolean; /** A second tab of the pane's own (a document's comments). With one, the tabs always show. */ also?: { name: string; on: boolean; pick: (on: boolean) => void; children: ReactNode }; /** The pane isn't showing (closed, or a narrow screen): no tab here. */ off?: boolean; children?: ReactNode }) {
  const tab = useElementTab();
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    setElementTabHost(off ? null : host.current);
    return () => setElementTabHost(null);
  }, [off]);
  // A newly chosen element brings its tab forward.
  const was = useRef<string | null>(null);
  useEffect(() => {
    if (tab.name !== null && was.current === null && !quiet) frontElementTab(true);
    was.current = tab.name;
  }, [tab.name, quiet]);
  const has = tab.name !== null && !off, tabs = has || (!!also && !off);
  const shown = has && tab.front;
  const keep = (e: React.MouseEvent) => e.preventDefault();
  // The arrow keys go from tab to tab, as in every row of tabs.
  const keys = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    const all = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('[role=tab]')], next = all[(all.indexOf(document.activeElement as HTMLButtonElement) + step + all.length) % all.length];
    e.preventDefault(); next?.focus(); next?.click();
  };
  const second = !shown && !!also?.on;
  const one = (id: string, name: string, on: boolean, run: () => void) => <button type="button" role="tab" id={'el-tab-' + id} aria-selected={on} aria-controls={'el-tabpanel-' + id} tabIndex={on ? 0 : -1} className={on ? 'on' : ''} onMouseDown={keep} onClick={run}>{name}</button>;
  return (
    <div className={'el-tabbed' + (has ? ' has-el' : '')}>
      {tabs && (
        <div className="el-tabs" role="tablist" aria-label="Settings" onKeyDown={keys}>
          {one('first', first, !shown && !second, () => { frontElementTab(false); also?.pick(false); })}
          {has && one('el', tab.name!, shown, () => frontElementTab(true))}
          {also && one('also', also.name, second, () => { frontElementTab(false); also.pick(true); })}
        </div>
      )}
      <div className="el-tab-rest" id="el-tabpanel-first" role={tabs ? 'tabpanel' : undefined} aria-labelledby={tabs ? 'el-tab-first' : undefined} hidden={shown || second}>{children}</div>
      {also && <div className="el-tab-rest" id="el-tabpanel-also" role="tabpanel" aria-labelledby="el-tab-also" hidden={!second}>{also.children}</div>}
      <div className="el-tab-host" id="el-tabpanel-el" role="tabpanel" aria-labelledby="el-tab-el" ref={host} hidden={!shown} />
    </div>
  );
}

/** Says how the pane is opened while the teacher has it closed (the bar's “Settings” does it). Draws nothing. */
export function ElementPaneOpener({ open, floats = false }: { open: (() => void) | null; /** No pane on this page just now, on a wide screen: the settings stand at the right by themselves. */ floats?: boolean }) {
  const ref = useRef(open); ref.current = open;
  const has = !!open;
  useEffect(() => {
    if (!has) return;
    setElementPaneOpener(() => ref.current?.());
    return () => setElementPaneOpener(null);
  }, [has]);
  useEffect(() => {
    setElementFloats(floats);
    return () => setElementFloats(false);
  }, [floats]);
  return null;
}
