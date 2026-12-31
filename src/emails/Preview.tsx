import { useEffect, useMemo, useRef, useState } from 'react';
import { renderEmail, type EmailDef, type Template } from '../../functions/emails/render.js';
import { onPhone } from '../lib/useMedia';
import { Select } from '../components/Select';

/** The email as it arrives, with an example's details. It runs nothing: no script, and its links go nowhere. */
export function Preview({ def, t, example, onExample, chosen, onBlock }: { def: EmailDef; t: Template; example: number; onExample: (n: number) => void; chosen: string; onBlock: (id: string) => void }) {
  const [phone, setPhone] = useState(onPhone), [dark, setDark] = useState(false), frame = useRef<HTMLIFrameElement>(null), box = useRef<HTMLDivElement>(null), [room, setRoom] = useState(600), [high, setHigh] = useState(600);
  const x = def.examples[example] ?? def.examples[0], mail = useMemo(() => renderEmail(t, x, { mark: true }), [t, x]);
  // The same page as the email: only where its own fonts and pictures come from, and which of its two looks shows, are set here.
  const page = mail.html.replaceAll('https://eltsuite.com/email/', `${location.origin}/email/`).replace('(prefers-color-scheme:dark)', dark ? 'all' : 'not all').replace('</style>', '[data-block]{cursor:pointer}[data-block].on{outline:2px solid #d98f63;outline-offset:4px;border-radius:4px}</style>');
  useEffect(() => { const el = box.current; if (!el) return; const r = new ResizeObserver(() => setRoom(el.clientWidth)); r.observe(el); return () => r.disconnect(); }, []);
  const go = useRef(onBlock); go.current = onBlock;
  const mark = () => { const d = frame.current?.contentDocument; d?.querySelectorAll('[data-block]').forEach((b) => b.classList.toggle('on', b.getAttribute('data-block') === chosen)); };
  const ready = () => {
    const d = frame.current?.contentDocument;
    if (!d) return;
    const size = () => setHigh(d.documentElement.scrollHeight ? Math.max(200, d.body.scrollHeight) : 600);
    size(); mark(); d.querySelectorAll('img').forEach((i) => i.addEventListener('load', size)); void d.fonts?.ready.then(size);
    d.addEventListener('click', (e) => { e.preventDefault(); const b = (e.target as Element).closest?.('[data-block]'); if (b) go.current(b.getAttribute('data-block')!); });
  };
  useEffect(mark, [chosen]);
  const wide = phone ? 375 : 664, fits = Math.min(1, room / wide);
  return (
    <section className="em-preview" aria-label="Preview">
      <div className="em-preview-bar">
        <span className="em-example">{def.examples.length > 1 ? <Select value={String(example)} options={def.examples.map((e, i) => ({ v: String(i), label: e.name }))} onChange={(v) => onExample(Number(v))} label="Example" /> : <span className="em-preview-name">Example: {x.name}</span>}</span>
        <span className="seg" role="group" aria-label="Size">{[['Computer', false], ['Phone', true]].map(([n, v]) => <button key={String(n)} type="button" aria-pressed={phone === v} className={phone === v ? 'on' : ''} onClick={() => setPhone(!!v)}>{n}</button>)}</span>
        <span className="seg" role="group" aria-label="Light or dark">{[['Light', false], ['Dark', true]].map(([n, v]) => <button key={String(n)} type="button" aria-pressed={dark === v} className={dark === v ? 'on' : ''} onClick={() => setDark(!!v)}>{n}</button>)}</span>
      </div>
      <div className="em-inbox" aria-label="In the inbox" role="group"><b>ELT Suite</b><span><b>{mail.subject || 'No subject'}</b> {/<div style="display:none/.test(mail.html) && plainLine(mail.html)}</span></div>
      <div ref={box} className="em-frame" style={{ height: high * fits }}>
        <iframe key={String(phone)} ref={frame} title="The email" sandbox="allow-same-origin" srcDoc={page} onLoad={ready} style={{ width: wide, height: high, transform: `scale(${fits})`, marginLeft: Math.max(0, (room - wide * fits) / 2) }} />
      </div>
    </section>
  );
}
const plainLine = (html: string) => new DOMParser().parseFromString(html, 'text/html').querySelector('body > div')?.textContent?.replace(/[\u2007\u034f]+/g, '').trim() ?? '';
