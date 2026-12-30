import { useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { tell } from '../lib/ask';
import { OverPage } from './AppError';
import { Loader } from './Loader';
import './later.css';

/** A window or a part of a page whose code is large and seldom needed at once (sharing, printing, an editor): it is
 *  fetched when it first opens, and after that it is there straight away. The page usually fetches it ahead, once it is
 *  still (lib/fetchAhead), so nobody waits for it; if they do, it says so. `inline`: a part of the page, which says that it is coming, or shows what it has of it already (`coming`). When it
 *  can't be fetched, the page stays as it is, the window closes and the teacher is told; opening it again tries again. */
export function later<P extends object>(load: () => Promise<ComponentType<P>>, inline = false, coming?: (p: P) => ReactNode) {
  let got: ComponentType<P> | null = null;
  function Part(p: P) {
    const [Now, setNow] = useState<ComponentType<P> | null>(() => got);
    const [failed, setFailed] = useState<unknown>(null);
    useEffect(() => {
      if (Now) return;
      let on = true;
      load().then((x) => { got = x; if (on) setNow(() => x); }, (e: unknown) => on && setFailed(e ?? new Error('Not loaded')));
      return () => { on = false; };
    }, [Now]);
    if (failed) throw failed;
    const own = !Now && coming?.(p);
    if (own) return <>{own}</>;
    return Now ? <Now {...p} /> : inline ? <Loader label="One moment" /> : createPortal(<div className="later-wait"><Loader label="One moment" /></div>, document.body);
  }
  return function Later(p: P): ReactNode {
    return (
      <OverPage onFail={() => {
        const { onClose, onBack } = p as { onClose?: () => void; onBack?: () => void };
        (onClose ?? onBack)?.();
        void tell('We couldn’t load this part of the page. Check your connection and try again. Your work is still here.');
      }}>
        <Part {...p} />
      </OverPage>
    );
  };
}
