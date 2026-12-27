import { PagesTab, type PagesProps } from './SidePanel';
import { Ic } from './ui';

// The pages on the left of a wide screen, where a lesson has its tasks. Adding pages and arranging them start here.
export function PagesPane({ pages, arranging, arrange }: { pages: PagesProps; /** Arrange pages is open. */ arranging: boolean; /** Only for whoever can change the pages. */ arrange?: () => void }) {
  return (
    <aside className="task-list pds-pages" aria-label="Pages">
      <header><h2>Pages</h2>{arrange && <button type="button" className="pds-ib" aria-label="Add pages" data-tip="Add pages" disabled={!!pages.busy} onClick={() => { if (!arranging) arrange(); }}><Ic n="plus" /></button>}</header>
      <div className="pds-pages-b"><PagesTab {...pages} /></div>
      {arrange && <footer><button type="button" className="btn pds-big" aria-pressed={arranging} onClick={arrange}>Arrange pages</button></footer>}
    </aside>
  );
}
