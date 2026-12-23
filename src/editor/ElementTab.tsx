import { useEffect, useRef, type ReactNode } from 'react';
import { frontElementTab, setElementFloats, setElementPaneOpener, setElementTabHost, useElementTab } from './elementTab';
import './element-tab.css';

/** The right-hand pane with tabs: its own content (`first`), and the chosen element's settings.
 * The element's tab opens when an element is chosen and goes when none is. `quiet`: the pane's own
 * content stays in front (while teaching live) until the teacher asks for the element's settings. */
export function ElementTabs({ first, quiet = false, off = false, children }: { first: string; quiet?: boolean; /** The pane isn't showing (closed, or a narrow screen): no tab here. */ off?: boolean; children?: ReactNode }) {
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
  const has = tab.name !== null && !off;
  const shown = has && tab.front;
  const keep = (e: React.MouseEvent) => e.preventDefault();
  return (
    <div className={'el-tabbed' + (has ? ' has-el' : '')}>
      {has && (
        <div className="el-tabs" role="tablist" aria-label="Settings">
          <button type="button" role="tab" id="el-tab-first" aria-selected={!shown} aria-controls="el-tabpanel-first" className={shown ? '' : 'on'} onMouseDown={keep} onClick={() => frontElementTab(false)}>{first}</button>
          <button type="button" role="tab" id="el-tab-el" aria-selected={shown} aria-controls="el-tabpanel-el" className={shown ? 'on' : ''} onMouseDown={keep} onClick={() => frontElementTab(true)}>{tab.name}</button>
        </div>
      )}
      <div className="el-tab-rest" id="el-tabpanel-first" role={has ? 'tabpanel' : undefined} aria-labelledby={has ? 'el-tab-first' : undefined} hidden={shown}>{children}</div>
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
