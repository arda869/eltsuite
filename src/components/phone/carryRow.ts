import { carry } from '../../lib/touch';
import { heldMenu, LIFT } from '../../pages/timetable/liftCard';
import './carry-row.css';

/** A row of a list held for a moment is picked up and put down between two others: a line shows where. Held still, it
    opens the menu of its •••. The box round the rows has ref={mayCarry}. `onto`: the rows it can go between. */
export function carryRow(e: React.PointerEvent<HTMLElement>, o: { name: string; onto: string; /** Not this one: it stays where it is. */ within?: Element | null; drop: (place: HTMLElement, after: boolean) => void }) {
  if (e.pointerType !== 'touch' || (e.target as Element).closest('input, textarea, [aria-haspopup]')) return;
  const card = document.createElement('div');
  card.className = 'carry-row';
  card.textContent = o.name;
  let was: HTMLElement | null = null, after = false;
  const line = (el: HTMLElement | null, y: number) => {
    if (was && was !== el) was.removeAttribute('data-put');
    was = el;
    if (!el) return;
    const r = el.getBoundingClientRect();
    after = y > r.top + r.height / 2;
    el.setAttribute('data-put', after ? 'after' : 'before');
  };
  carry(e, { hold: LIFT, card, menu: heldMenu(e.currentTarget), onto: o.onto, within: o.within, move: (place, _x, y) => line(place, y), drop: (place) => { line(null, 0); if (place) o.drop(place, after); } });
}

/** The `order` of a thing put at `at` in a list (which no longer has it), and any others whose own has to change with it. */
export function ordersAt<T extends { id: string; order: number }>(list: T[], at: number): { order: number; others: { id: string; order: number }[] } {
  const a = list[at - 1]?.order, b = list[at]?.order;
  if (a === undefined) return { order: b === undefined ? 0 : b - 1, others: [] };
  if (b === undefined) return { order: a + 1, others: [] };
  if (b - a > 1e-6) return { order: (a + b) / 2, others: [] };
  // Two with the same place: they are all numbered again.
  return { order: at, others: list.map((x, i) => ({ id: x.id, order: i < at ? i : i + 1 })).filter((x, i) => x.order !== list[i].order) };
}
