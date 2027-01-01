import { UiIcon } from './UiIcon';
import { useBackCloses } from '../lib/touch';
import { onPhone } from '../lib/useMedia';
import { PickSheet } from './phone/PickSheet';
import { Chevron } from './Chevron';
import { useHeldHeight } from './heldHeight';
import { useLeaving } from '../lib/leaving';
import React, { Fragment, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import './class-pick.css';

// A drop-down in the app's own style, in place of the browser's: the choice with a chevron, and
// a list under it with a tick by the current one. Arrow keys, Enter and Escape work.

export type Option<T extends string> = { v: T; label: string; hint?: string; icon?: string; /** A picture before the words, such as a class’s cover (ClassPick.tsx). */ pic?: React.ReactNode; /** The first of a part of its own: a thin line, and these words when there are any. */ part?: string; /** It can’t be chosen; its hint says why. */ off?: boolean };

// The page that the button is in: the lesson pane can be in a window of its own (LivePopout.ts).
const homeOf = (el: HTMLElement | null) => el?.ownerDocument ?? document;
const viewOf = (el: HTMLElement | null) => homeOf(el).defaultView ?? window;

// On a phone the choices come up from the bottom, in the sheet everything else comes in.
const inSheet = (trigger: HTMLElement | null) => !!trigger && trigger.ownerDocument === document && onPhone();

// Keep the menu in the same visual workspace so local light/dark palettes apply.
// A modal takes priority so its menu stays above the modal scrim.
const menuHost = (trigger: HTMLElement | null) =>
  trigger?.closest('dialog, [role="dialog"]') ?? trigger?.closest('.dz, .vx, .sx') ?? homeOf(trigger).body;

// search: type to narrow the list (a combobox); on by default for long lists.
export function Select<T extends string>({ value, options: all, onChange, label, placeholder = 'Choose…', className = '', disabled, search, id, triggerProps, caption, listWidth = 200 }: { value: T; options: Option<T>[]; onChange: (v: T) => void; label: string; placeholder?: string; className?: string; disabled?: boolean; search?: boolean; id?: string; triggerProps?: React.ButtonHTMLAttributes<HTMLButtonElement>; /** The list’s least width, for long words under a narrow button. */ listWidth?: number; /** Shown on the button in place of the chosen value (a small bar's “Size”). The list still marks the chosen one. */ caption?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const typing = search ?? all.length > 7;
  const options = typing && q.trim() ? all.filter((o) => `${o.label} ${o.hint ?? ''}`.toLowerCase().includes(q.trim().toLowerCase())) : all;
  const [hi, setHi] = useState(0);
  const btn = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState({ left: 0, top: 0, width: 0, up: false, bottom: 0 });
  const cur = all.find((o) => o.v === value);
  const uid = useId().replace(/:/g, '');
  // Touch screens: the list opens without the keyboard; tap the find box to type.
  const touch = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
  const typed = useRef({ s: '', at: 0 });
  useLayoutEffect(() => {
    if (!open || !btn.current || inSheet(btn.current)) return;
    const r = btn.current.getBoundingClientRect(), view = viewOf(btn.current);
    const width = Math.min(Math.max(r.width, listWidth), view.innerWidth - 16);
    // As wide as it will be before it is measured, or its words wrap and it seems taller than it is.
    if (list.current) list.current.style.width = width + 'px';
    const box = list.current, end = box?.classList.contains('has-parts') && box.scrollHeight > box.clientHeight + 1 ? [...box.querySelectorAll<HTMLElement>('.sel-o')].filter((o) => o.offsetTop + o.offsetHeight <= box.clientHeight).at(-1) : null;
    if (box && end) box.style.maxHeight = end.offsetTop + end.offsetHeight + 5 + 'px';
    const h = list.current?.offsetHeight ?? 200;
    const up = r.bottom + 6 + h > view.innerHeight - 8 && r.top > h + 14;
    // Opening upwards, the list keeps its bottom by the button, so typing to find does not leave it floating.
    setAt({ left: Math.max(8, Math.min(r.left, view.innerWidth - width - 8)), top: up ? r.top - 6 - h : r.bottom + 6, width, up, bottom: view.innerHeight - r.top + 6 });
  }, [open]);
  useHeldHeight(list, open && at.width);
  useLeaving(list, open);
  const sheet = open && inSheet(btn.current);
  useBackCloses(open && !sheet, () => setOpen(false));
  useEffect(() => {
    if (!open) return setQ('');
    if (inSheet(btn.current)) return;
    const view = viewOf(btn.current);
    setHi(Math.max(0, options.findIndex((o) => o.v === value)));
    const down = (e: MouseEvent) => !list.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node) && setOpen(false);
    const away = (e?: Event) => {
      if(e&&list.current?.contains(e.target as Node))return;
      const r=btn.current?.getBoundingClientRect();if(!r)return;
      if(r.bottom<0||r.top>view.innerHeight)return setOpen(false);
      const h=list.current?.offsetHeight??200,width=Math.min(Math.max(r.width,listWidth),view.innerWidth-16);
      const up=r.bottom+6+h>view.innerHeight-8&&r.top>h+14;
      setAt({left:Math.max(8,Math.min(r.left,view.innerWidth-width-8)),top:up?r.top-6-h:r.bottom+6,width,up,bottom:view.innerHeight-r.top+6});
    };
    // The on-screen keyboard changes the height only: that keeps the list open.
    const w0 = view.innerWidth;
    const resized = () => view.innerWidth !== w0 && setOpen(false);
    view.document.addEventListener('mousedown', down);
    view.addEventListener('scroll', away, true);
    view.addEventListener('resize', resized);
    return () => (view.document.removeEventListener('mousedown', down), view.removeEventListener('scroll', away, true), view.removeEventListener('resize', resized));
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const pick = (v: T) => !all.find((o) => o.v === v)?.off && (onChange(v), setOpen(false), btn.current?.focus());
  // The highlighted choice stays in sight as the arrow keys move.
  useEffect(() => {
    const menu = list.current, option = menu?.querySelector<HTMLElement>('.sel-o.hi');
    if (!open || !menu || !option) return;
    // Scroll only the options, not the surrounding lesson editor.
    const row = option.getBoundingClientRect(), bounds = menu.getBoundingClientRect();
    if (row.top < bounds.top) menu.scrollTop -= bounds.top - row.top;
    else if (row.bottom > bounds.bottom) menu.scrollTop += row.bottom - bounds.bottom;
    // Keyboard focus follows the highlighted option; the trigger remains a button.
    if(!typing&&!touch&&!mouse.current)option.focus({preventScroll:true});
  }, [open, hi, typing, touch]);
  const mouse = useRef(false);
  const key = (e: React.KeyboardEvent) => {
    const n = options.length;
    const move = (to: number) => (e.preventDefault(), (mouse.current = false), open ? setHi(Math.max(0, Math.min(n - 1, to))) : setOpen(true));
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) return setOpen(true);
      mouse.current = false;
      setHi((h) => (h + 1) % Math.max(1, n));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) return setOpen(true);
      mouse.current = false;
      setHi((h) => (h - 1 + n) % Math.max(1, n));
    } else if (open && (e.key === 'Home' || e.key === 'PageUp') && !((e.target as HTMLElement).tagName === 'INPUT' && e.key === 'Home')) move(e.key === 'Home' ? 0 : hi - 6);
    else if (open && (e.key === 'End' || e.key === 'PageDown') && !((e.target as HTMLElement).tagName === 'INPUT' && e.key === 'End')) move(e.key === 'End' ? n - 1 : hi + 6);
    else if (e.key === 'Enter' || (e.key === ' ' && !((e.target as HTMLElement).tagName === 'INPUT') && !typed.current.s)) {
      e.preventDefault();
      if (open && options[hi]) pick(options[hi].v);
      else setOpen(true);
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      btn.current?.focus();
    } else if (e.key === 'Tab' && open) {
      // The choices live in a portal, away from the trigger in DOM order.
      // Continue through the fields beside the trigger when leaving the menu.
      const trigger = btn.current;
      const scope = trigger?.closest('dialog, [role="dialog"]') ?? homeOf(trigger);
      const fields = Array.from(scope.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, [tabindex], [contenteditable="true"]'))
        .filter((field) => field.tabIndex >= 0 && !field.matches(':disabled') && !field.closest('[inert]') && !list.current?.contains(field) && field.getClientRects().length > 0 && getComputedStyle(field).visibility !== 'hidden');
      const index = trigger ? fields.indexOf(trigger) : -1;
      const next = fields[index + (e.shiftKey ? -1 : 1)];
      setOpen(false);
      if (next) {
        e.preventDefault();
        next.focus();
      }
    }
    else if (!typing && e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
      // Short lists: type the first letters to jump, as in the browser's own drop-down.
      const now = Date.now();
      typed.current = { s: (now - typed.current.at < 700 ? typed.current.s : '') + e.key.toLowerCase(), at: now };
      const q2 = typed.current.s;
      const i = options.findIndex((o) => o.label.toLowerCase().startsWith(q2));
      if (i < 0 || options[i].off) return;
      e.preventDefault();
      if (open) setHi(i);
      else onChange(options[i].v);
    }
  };
  return (
    <>
      <button {...triggerProps} ref={btn} id={id} type="button" className={'sel ' + className + (open ? ' open' : '')} aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? uid + '-list' : undefined} aria-label={label} disabled={disabled} onClick={() => setOpen((o) => !o)} onKeyDown={key}>
        {!caption && cur?.icon && <UiIcon name={cur.icon} size={16} />}<span className={'sel-v' + (cur || caption ? '' : ' empty')}>{caption ?? cur?.label ?? placeholder}</span>
        <Chevron open={open} className="sel-chev" />
      </button>
      {sheet && <PickSheet title={label} options={all} chosen={[value]} find={typing} listId={uid + '-list'} onClose={() => setOpen(false)} onPick={(v) => pick(v as T)} />}
      {open && !sheet &&
        createPortal(
          <div ref={list} className={'sel-list' + (at.up ? ' up' : '') + (all.some((o) => o.part !== undefined) ? ' has-parts' : '')} onKeyDown={e=>{if(!e.defaultPrevented)key(e);}} onMouseMove={() => (mouse.current = true)} style={at.up ? { left: at.left, bottom: at.bottom, top: 'auto', width: at.width } : { left: at.left, top: at.top, width: at.width }}>
            {typing && (
              <input className="sel-q" type="search" role="combobox" aria-expanded="true" aria-controls={uid + '-list'} aria-autocomplete="list" aria-activedescendant={options[hi] ? `${uid}-o${hi}` : undefined} autoFocus={!touch} autoComplete="off" enterKeyHint="done" value={q} placeholder="Type to find…" aria-label={`Find in ${label}`} onChange={(e) => (setQ(e.target.value), setHi(0))} onKeyDown={key} />
            )}
            {typing && !options.length && <span className="sel-none">Nothing matches.</span>}
            <div id={uid + '-list'} role="listbox" aria-label={label}>
            {options.map((o, i) => (<Fragment key={o.v}>
              {o.part !== undefined && <span className={'sel-part' + (o.part ? '' : ' is-line')} aria-hidden="true">{o.part}</span>}
              <button id={`${uid}-o${i}`} type="button" tabIndex={-1} role="option" aria-selected={o.v === value} aria-disabled={o.off || undefined} data-value={o.v} aria-label={o.pic ? o.label : undefined} aria-description={o.pic ? o.hint : undefined} className={'sel-o' + (o.pic ? ' has-pic' : '') + (i === hi ? ' hi' : '') + (o.v === value ? ' on' : '')} onMouseMove={() => mouse.current && i !== hi && setHi(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(o.v)}>
                {o.pic ?? <span className="sel-tick" aria-hidden="true">
                  {o.icon ? <UiIcon name={o.icon} size={16} /> : o.v === value && (
                    <svg width="12" height="12" viewBox="0 0 12 12">
                      <path d="M2.5 6.3 5 8.7 9.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )}
                </span>}
                <span className="sel-t">
                  {o.label}
                  {o.hint && <span className="hint">{o.hint}</span>}
                </span>
              {(o.icon || o.pic) && o.v === value && <span className="sel-choice-check" aria-hidden="true">{o.pic ? <UiIcon name="check" size={16} /> : '✓'}</span>}
              </button>
            </Fragment>))}
            </div>
          </div>,
          menuHost(btn.current),
        )}
    </>
  );
}

// Several choices at once: ticks beside each, the list stays open while you choose.
// none: when set, nothing ticked is allowed and shows this; otherwise nothing ticked means all.
// onCreate: a box at the end of the list adds a new choice, ticked at once.
export function MultiSelect<T extends string>({ value, options, onChange, label, all = 'Any', none, foot = 'Teachers can choose any you tick.', className = '', onCreate, createLabel = 'New…' }: { value: T[]; options: Option<T>[]; onChange: (v: T[]) => void; label: string; all?: string; none?: string; foot?: string; className?: string; onCreate?: (name: string) => Promise<T>; createLabel?: string }) {
  const uid = useId().replace(/:/g, '');
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [fresh, setFresh] = useState('');
  const make = async () => {
    const n = fresh.trim();
    if (!n || !onCreate) return;
    const found = options.find((o) => o.label.toLowerCase() === n.toLowerCase());
    const id = found ? found.v : await onCreate(n);
    setFresh('');
    if (!value.includes(id)) onChange([...value, id]);
  };
  const btn = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const shownOptions = query.trim() ? options.filter(o => `${o.label} ${o.hint ?? ''}`.toLowerCase().includes(query.trim().toLowerCase())) : options;
  const [at, setAt] = useState({ left: 0, top: 0, width: 0, up: false, bottom: 0 });
  useLayoutEffect(() => {
    if (!open || !btn.current || inSheet(btn.current)) return;
    const r = btn.current.getBoundingClientRect(), view = viewOf(btn.current);
    const h = list.current?.offsetHeight ?? 200;
    const width = Math.min(Math.max(r.width, 220), view.innerWidth - 16);
    const up = r.bottom + 6 + h > view.innerHeight - 8 && r.top > h + 14;
    setAt({ left: Math.max(8, Math.min(r.left, view.innerWidth - width - 8)), top: up ? r.top - 6 - h : r.bottom + 6, width, up, bottom: view.innerHeight - r.top + 6 });
  }, [open]);
  useHeldHeight(list, open && at.width);
  useLeaving(list, open);
  const sheet = open && inSheet(btn.current);
  useBackCloses(open && !sheet, () => setOpen(false));
  // Keys: ↑ ↓ Home End move between the choices, Space or Enter ticks, Escape or Tab closes.
  const opts = () => Array.from(list.current?.querySelectorAll<HTMLElement>('.sel-o') ?? []);
  const openWith = (i: number) => (setOpen(true), window.setTimeout(() => opts().at(i)?.focus(), 0));
  const btnKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') (e.preventDefault(), openWith(e.key === 'ArrowDown' ? 0 : -1));
    else if (!open && (e.key === 'Backspace' || e.key === 'Delete') && value.length > (none === undefined ? 1 : 0)) {
      e.preventDefault();
      onChange(value.slice(0, -1));
    }
  };
  const listKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Tab') {
      // The options live in a portal. Move to the next field beside the trigger,
      // rather than tabbing through the detached list or returning to the trigger.
      const trigger = btn.current;
      const scope = trigger?.closest('dialog, [role="dialog"]') ?? homeOf(trigger);
      const fields = Array.from(scope.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, [tabindex], [contenteditable="true"]'))
        .filter((field) => field.tabIndex >= 0 && !field.matches(':disabled') && !field.closest('[inert]') && !list.current?.contains(field) && field.getClientRects().length > 0 && getComputedStyle(field).visibility !== 'hidden');
      const index = trigger ? fields.indexOf(trigger) : -1;
      const next = fields[index + (e.shiftKey ? -1 : 1)];
      setOpen(false);
      if (next) {
        e.preventDefault();
        next.focus();
      }
      return;
    }
    const l = opts();
    const i = l.indexOf(homeOf(btn.current).activeElement as HTMLElement);
    const go = (j: number) => (e.preventDefault(), l[(j + l.length) % l.length]?.focus());
    if ((e.target as HTMLElement).tagName === 'INPUT') {
      if (e.key === 'ArrowUp') go(-1);
      else if (e.key === 'ArrowDown' && l.length) go(0);
      else if (e.key === 'Escape') (e.preventDefault(), e.stopPropagation(), setOpen(false), btn.current?.focus());
      return;
    }
    if (e.key === 'ArrowDown') go(i + 1);
    else if (e.key === 'ArrowUp') go(i - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(-1);
    else if (e.key === 'Escape') (e.preventDefault(), e.stopPropagation(), setOpen(false), btn.current?.focus());
  };
  useEffect(() => {
    if (!open) return;
    if (inSheet(btn.current)) return;
    const view = viewOf(btn.current);
    setQuery('');
    const down = (e: MouseEvent) => !list.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node) && setOpen(false);
    // Escape anywhere closes the list only, not the window it is in.
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && (e.preventDefault(), e.stopPropagation(), setOpen(false), btn.current?.focus());
    const away = (e?: Event) => !(e && list.current?.contains(e.target as Node)) && setOpen(false);
    view.document.addEventListener('mousedown', down);
    view.document.addEventListener('keydown', esc, true);
    view.addEventListener('scroll', away, true);
    return () => (view.document.removeEventListener('mousedown', down), view.document.removeEventListener('keydown', esc, true), view.removeEventListener('scroll', away, true));
  }, [open]);
  const shown = none !== undefined && value.length === 0 ? none : none === undefined && (value.length === 0 || value.length === options.length) ? all : options.filter((o) => value.includes(o.v)).map((o) => o.label).join(', ');
  const flip = (v: T) => {
    const next = value.includes(v) ? value.filter((x) => x !== v) : options.map((o) => o.v).filter((x) => x === v || value.includes(x));
    if (next.length || none !== undefined) onChange(next); // without none, at least one stays chosen
  };
  return (
    <>
      <button ref={btn} type="button" className={'sel ' + className + (open ? ' open' : '')} aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? uid + '-list' : undefined} aria-label={label} onClick={(e) => (open ? setOpen(false) : e.detail === 0 ? openWith(0) : setOpen(true))} onKeyDown={btnKey}>
        <span className="sel-v">{value.length && !(none === undefined && value.length === options.length) ? <span className="sel-multi-values">{options.filter(o=>value.includes(o.v)).slice(0,2).map(o=><span className="sel-token" key={o.v}>{o.label}</span>)}{value.length>2&&<span className="sel-token">+{value.length-2}</span>}</span> : shown}</span>
        <Chevron open={open} className="sel-chev" />
      </button>
      {sheet && <PickSheet title={label} many options={options} chosen={none === undefined && !value.length ? options.map((o) => o.v) : value} find={options.length > 7} listId={uid + '-list'} foot={foot} onClose={() => setOpen(false)} onPick={(v) => flip(v as T)}
        clear={value.length ? { label: none === undefined ? 'Use any' : 'Clear selections', run: () => onChange([]) } : undefined}>
        {onCreate && <input className="pick-new" value={fresh} placeholder={createLabel} aria-label={createLabel} maxLength={40} enterKeyHint="done" onChange={(e) => setFresh(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); void make(); } }} />}
      </PickSheet>}
      {open && !sheet &&
        createPortal(
          <div ref={list} className={'sel-list' + (at.up ? ' up' : '')} onKeyDown={listKey} style={at.up ? { left: at.left, bottom: at.bottom, top: 'auto', width: at.width } : { left: at.left, top: at.top, width: at.width }}>
            {options.length > 7 && <input className="sel-q" type="search" role="searchbox" aria-label={`Find in ${label}`} aria-controls={uid + '-list'} autoComplete="off" value={query} placeholder="Type to find…" onChange={e=>setQuery(e.target.value)} />}
            {shownOptions.length === 0 && <span className="sel-none">Nothing matches.</span>}
            <div id={uid + '-list'} role="listbox" aria-multiselectable="true" aria-label={label}>
            {shownOptions.map((o) => {
              const on = (none === undefined && value.length === 0) || value.includes(o.v);
              return (
                <button key={o.v} type="button" role="option" aria-selected={on} className={'sel-o multi' + (on ? ' on' : '')} onMouseDown={(e) => e.preventDefault()} onClick={() => flip(o.v)}>
                  <span className={'sel-box' + (on ? ' on' : '')} aria-hidden="true">
                    {on && (
                      <svg width="10" height="10" viewBox="0 0 12 12">
                        <path d="M2.5 6.3 5 8.7 9.5 3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    )}
                  </span>
                  <span className="sel-t">
                    {o.label}
                    {o.hint && <span className="hint">{o.hint}</span>}
                  </span>
                </button>
              );
            })}
            {value.length > 0 && <button type="button" role="option" aria-selected="false" className="sel-o sel-clear" onMouseDown={e=>e.preventDefault()} onClick={()=>onChange([])}>{none === undefined ? 'Use any' : 'Clear selections'}</button>}
            </div>
            {onCreate && (
              <input className="sel-q sel-new" value={fresh} placeholder={createLabel} aria-label={createLabel} maxLength={40} onChange={(e) => setFresh(e.target.value)} enterKeyHint="done" onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), e.stopPropagation(), void make())} />
            )}
            {foot && <span className="sel-foot hint">{foot}</span>}
          </div>,
          menuHost(btn.current),
        )}
    </>
  );
}

// The browser's <select>, drawn as our own drop-down: the same props and <option> children,
// so any select in the app can use it as it is. onChange gets { target: { value } } as before.
type NOpt = { v: string; label: string; disabled?: boolean; group?: string };
const textOf = (n: React.ReactNode): string =>
  typeof n === 'string' || typeof n === 'number' ? String(n) : Array.isArray(n) ? n.map(textOf).join('') : n && typeof n === 'object' && 'props' in (n as object) ? textOf((n as React.ReactElement<{ children?: React.ReactNode }>).props.children) : '';
function optionsOf(children: React.ReactNode, out: NOpt[] = [], group?: string): NOpt[] {
  React.Children.forEach(children, (c) => {
    if (!React.isValidElement(c)) return;
    const el = c as React.ReactElement<{ value?: string | number; children?: React.ReactNode; disabled?: boolean; label?: string }>;
    if (el.type === 'option') out.push({ v: String(el.props.value ?? textOf(el.props.children)), label: textOf(el.props.children), disabled: el.props.disabled, group });
    else optionsOf(el.props.children, out, el.type === 'optgroup' ? el.props.label : group);
  });
  return out;
}
export function NSelect({ value, defaultValue, onChange, children, disabled, className, title, id, ...rest }: React.SelectHTMLAttributes<HTMLSelectElement> & { 'aria-label'?: string }) {
  const all = optionsOf(children);
  const [own, setOwn] = useState(String(defaultValue ?? all[0]?.v ?? ''));
  const wrap = useRef<HTMLSpanElement>(null);
  const [labelFromField, setLabelFromField] = useState('');
  useLayoutEffect(() => {
    if (rest['aria-label'] || title) return;
    const field = wrap.current?.closest('label');
    if (!field) return;
    const copy = field.cloneNode(true) as HTMLLabelElement;
    copy.querySelectorAll('.nsel, input, textarea, button').forEach((node) => node.remove());
    setLabelFromField(copy.textContent?.replace(/\s+/g, ' ').trim() ?? '');
  }, [rest['aria-label'], title]);
  const v = value !== undefined ? String(value) : own;
  // A disabled option with no value is the prompt shown before anything is chosen.
  const prompt = all.find((o) => o.disabled && (o.v === '' || o.v === v));
  const options = all.filter((o) => !o.disabled).map((o) => ({ v: o.v, label: o.label, hint: o.group }));
  const label = rest['aria-label'] || title || labelFromField || prompt?.label || 'Choose';
  const triggerProps = Object.fromEntries(Object.entries(rest).filter(([key]) => key.startsWith('aria-') || key.startsWith('data-'))) as React.ButtonHTMLAttributes<HTMLButtonElement>;
  return (
    <span ref={wrap} className="nsel">
      <Select
        id={id}
        value={v}
        options={options}
        label={label}
        placeholder={prompt?.label ?? 'Choose…'}
        className={className}
        triggerProps={triggerProps}
        disabled={disabled}
        onChange={(nv) => {
          setOwn(nv);
          onChange?.({ target: { value: nv }, currentTarget: { value: nv } } as unknown as React.ChangeEvent<HTMLSelectElement>);
        }}
      />
    </span>
  );
}
