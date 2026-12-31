import { useContext, useEffect, useRef } from 'react';
import { UNSAFE_NavigationContext } from 'react-router-dom';
import { ask } from './ask';
import { isHere } from './whichApp';

// While something here shouldn't be left by one press (an exam whose clock is running), every way to another page asks
// first: a link, the arrow at the top left, a notice, and a page that search opens. The phone's own Back has its own
// question (backStep.ts). A link that opens outside the page asks nothing, as it leaves nothing.

const pathOf = (to: unknown) => new URL(typeof to === 'string' ? to : (to as { pathname?: string }).pathname || location.pathname, location.href).pathname;

const words = { now: '' };
// “Leave the test? …”: the button says the same as the question.
const asked = (question: string) => ask(question, { ok: question.split('?')[0], cancel: 'Stay', stay: true });
/** For what leaves without going to another page, as signing out. */
export const mayLeave = async () => !words.now || asked(words.now);

export function useAskToLeave(on: boolean, question: string) {
  const { navigator } = useContext(UNSAFE_NavigationContext), said = useRef(question);
  said.current = question;
  useEffect(() => {
    if (!on) return;
    let going = false, asking = false;
    const first = (then: () => void) => {
      if (asking) return;
      asking = true;
      void asked(said.current).then((yes) => { asking = false; if (!yes) return; going = true; then(); going = false; });
    };
    const press = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.<HTMLAnchorElement>('a[href]');
      if (going || !a || a.target === '_blank' || a.hasAttribute('download') || e.ctrlKey || e.metaKey || e.shiftKey || !isHere(a) || a.pathname === location.pathname) return;
      e.preventDefault(); e.stopPropagation();
      first(() => a.click());
    };
    const push = navigator.push;
    navigator.push = (to, state, opts) => (going || pathOf(to) === location.pathname ? push.call(navigator, to, state, opts) : first(() => push.call(navigator, to, state, opts)));
    document.addEventListener('click', press, true);
    return () => { navigator.push = push; document.removeEventListener('click', press, true); };
  }, [on, navigator]);
  useEffect(() => { if (!on) return; words.now = question; return () => { words.now = ''; }; }, [on, question]);
}
