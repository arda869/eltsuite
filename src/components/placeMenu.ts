// Where a menu opened by right-click goes: 4 px right of and below the pointer. It flips to the
// left or above only when it would leave the window, and never sits closer than 8 px to an edge.
export const POINTER_GAP = 4;
const EDGE = 8;

// A menu's own size. On screen it is a little smaller while it opens.
export const menuSize = (el: HTMLElement) => ({ width: el.offsetWidth, height: el.offsetHeight });

export function placeAtPointer(at: { x: number; y: number }, size: { width: number; height: number }, win = { w: window.innerWidth, h: window.innerHeight }) {
  const flip = (p: number, len: number, room: number) => {
    if (p + POINTER_GAP + len <= room - EDGE) return p + POINTER_GAP;
    if (p - POINTER_GAP - len >= EDGE) return p - POINTER_GAP - len;
    return Math.max(EDGE, room - EDGE - len);
  };
  return { left: flip(at.x, size.width, win.w), top: flip(at.y, size.height, win.h) };
}
