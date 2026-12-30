import { useEffect, useRef, type InputHTMLAttributes } from 'react';
import { afterDrawn } from '../typing/after';
import type { Offer } from './engine';
import { rest } from './cut';
import { announce, became, brainFor, showsKey, usedKey, wake, type Writer } from './live';
import { fitTo, showIn } from './show';
import './predict.css';

type Live = { offer: Offer; before: string; text: string };
// A task's title, with predictive typing. The box is a plain input, so the suggestion lies over it, letter for letter,
// and is never part of what is in it.
export function TitleField({ writer, ...props }: InputHTMLAttributes<HTMLInputElement> & { /** null where nothing is predicted. */ writer: () => Writer | null }) {
  const input = useRef<HTMLInputElement>(null), over = useRef<HTMLSpanElement>(null), same = useRef<HTMLSpanElement>(null), ghost = useRef<HTMLSpanElement>(null);
  const live = useRef<Live | null>(null), was = useRef<string | null>(null), took = useRef(false), thinking = useRef<(() => void) | null>(null);
  const hide = () => { thinking.current?.(); thinking.current = null; if (live.current) announce(null); live.current = null; if (ghost.current) ghost.current.dataset.none = ''; };
  const brainNow = () => { const w = writer(); return { w, brain: w && brainFor(w.uid) }; };
  const typed = (e: InputEvent) => {
    const el = input.current!, { w, brain } = brainNow(), before = el.value, old = live.current;
    if (!w || !brain || e.isComposing || !/^insert(Text|CompositionText)$/.test(e.inputType) || el.selectionStart !== before.length || el.selectionEnd !== before.length) return hide();
    thinking.current?.(); live.current = null;
    if (old) {
      const left = rest(old.text, old.before, before);
      if (left) { live.current = { ...old, before, text: left }; same.current!.textContent = before; showIn(ghost.current!, left, showsKey(brain)); announce(live.current); }
      else became(brain, old.offer, left === '' ? 'typed' : 'not');
    }
    if (!live.current) { ghost.current!.dataset.none = ''; if (old) announce(null); }
    // What to say next, and where, once the letter is there to see.
    thinking.current = afterDrawn(() => { thinking.current = null; hands.current.think(); });
  };
  const think = () => {
    const el = input.current, { w, brain } = brainNow(), old = live.current;
    if (!el || !w || !brain || document.activeElement !== el) return;
    const before = el.value;
    if (el.selectionStart !== before.length || el.selectionEnd !== before.length) return;
    if (w.names) brain.p.setNames(w.names);
    const offer = brain.p.offer(before, w.ctx);
    if (!offer || (old && !(offer.text.length > old.text.length && offer.text.startsWith(old.text)))) return;
    // The same letters in the same place, so the suggestion begins where they end.
    const css = getComputedStyle(el), o = over.current!;
    for (const k of ['font', 'letterSpacing', 'textTransform', 'padding', 'borderWidth', 'borderStyle', 'boxSizing', 'lineHeight', 'height'] as const) o.style[k] = css[k];
    const box = el.getBoundingClientRect(), inside = el.parentElement!.getBoundingClientRect(), zoom = el.offsetWidth ? box.width / el.offsetWidth : 1;
    o.style.left = (box.left - inside.left) / zoom + 'px'; o.style.top = (box.top - inside.top) / zoom + 'px';
    same.current!.textContent = before;
    const g = ghost.current!, row = el.parentElement!, aid = row.querySelector<HTMLElement>(':scope > .aid-row');
    showIn(g, offer.text, showsKey(brain));
    const text = fitTo(g, offer.text, (aid?.offsetWidth ? aid.getBoundingClientRect().left : row.getBoundingClientRect().right) - 8);
    if (!text) return hide();
    live.current = { offer, before, text };
    announce(live.current);
  };
  const key = (e: KeyboardEvent) => {
    took.current = false;
    // Tab straight after a letter: what it takes is worked out now.
    if (thinking.current && !e.isComposing && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'Tab' || e.key === 'Escape')) { thinking.current(); thinking.current = null; think(); }
    if (!live.current || e.isComposing || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || (e.key !== 'Tab' && e.key !== 'Escape')) return;
    const { brain } = brainNow(), { offer, text } = live.current, el = input.current!;
    if (!brain) return;
    e.preventDefault(); e.stopPropagation(); hide();
    if (e.key === 'Escape') { became(brain, offer, 'escape'); return; }
    took.current = true; became(brain, { ...offer, text }, 'took'); usedKey(brain);
    // A step of its own for the box's Undo: moving the cursor ends what was being typed.
    const at = el.value.length;
    el.setSelectionRange(0, 0); el.setSelectionRange(at, at);
    document.execCommand('insertText', false, text);
    hide();
  };
  const hands = useRef({ typed, key, think }); hands.current = { typed, key, think };
  useEffect(() => {
    const el = input.current!, onType = (e: Event) => hands.current.typed(e as InputEvent), onKey = (e: KeyboardEvent) => hands.current.key(e);
    const onUp = (e: KeyboardEvent) => { if (e.key === 'Tab' && took.current) { took.current = false; e.stopPropagation(); } };
    // On the box itself, before the lesson's own keys for Tab and Escape.
    el.addEventListener('input', onType); el.addEventListener('keydown', onKey); el.addEventListener('keyup', onUp); el.addEventListener('mousedown', hide);
    return () => { el.removeEventListener('input', onType); el.removeEventListener('keydown', onKey); el.removeEventListener('keyup', onUp); el.removeEventListener('mousedown', hide); hide(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <>
    <input {...props} ref={input}
      onFocus={(e) => { props.onFocus?.(e); const w = writer(); if (w) wake(w.uid); was.current = e.currentTarget.value; }}
      onSelect={(e) => { props.onSelect?.(e); const el = e.currentTarget; if (live.current && (el.selectionStart !== el.value.length || el.selectionEnd !== el.value.length)) hide(); }}
      onBlur={(e) => {
        props.onBlur?.(e); hide();
        const { w, brain } = brainNow(), now = e.currentTarget.value;
        if (w && brain && now.trim() && was.current !== null && was.current !== now) brain.learn(now, w.ctx);
        was.current = null;
      }} />
    <span className="pt-over" ref={over} aria-hidden="true"><span><span className="pt-same" ref={same} /><span className="pt-ghost" data-none="" ref={ghost} /></span></span>
  </>;
}
