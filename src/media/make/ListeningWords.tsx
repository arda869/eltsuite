import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AiButton, AiMark } from '../../components/AiMark';
import { Chevron } from '../../components/Chevron';
import { NSelect } from '../../components/Select';
import { AiLiveLine } from '../../ai/live/AiLive';
import { keyOf, MOST_LINES, MOST_PEOPLE, moveLine, written, type Person, type SpokenLine } from '../../lib/makeSound';
import { newId } from '../../lib/tasks';
import { spokenText } from '../../lib/performanceText';
import { WAY_NAMES } from '../../../functions/speech/ways.js';
import { PlayIcon } from '../Timeline';
import { WayChoice } from '../WayChoice';
import { Field, Head, Rule } from './bits';
import { credits, voices as nVoices } from './cost';
import { VOICE_ABOUT, type Listening } from './useListening';

// Step 2 of a listening: the script on the left, and on the right the voices, or the line that was chosen.
const Stop = () => <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor" /></svg>;
/** Everyone has one colour, by who speaks first, as in the player. */
export function coloursOf(lines: SpokenLine[], people: Person[]) {
  const order = [...new Set([...written(lines).map((l) => l.speaker), ...people.map((p) => p.id)])];
  return (id: string) => 'sp' + (Math.max(0, order.indexOf(id)) % 4);
}

export function Script({ l, at, onAt, onSheet }: { l: Listening; at: string; onAt: (id: string) => void; /** On a phone the line's choices come up from the bottom. */ onSheet?: () => void }) {
  const { work, run } = l, boxes = useRef<Record<string, HTMLTextAreaElement | null>>({}), box = useRef<HTMLDivElement>(null);
  const colour = coloursOf(work.lines, work.people), off = !!l.drafting;
  // Each line is as tall as its words, at every width.
  const size = () => Object.values(boxes.current).forEach((el) => { if (el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; } });
  useLayoutEffect(size);
  useEffect(() => { if (!box.current) return; let w = 0; const o = new ResizeObserver(([e]) => { if (e.contentRect.width !== w) { w = e.contentRect.width; size(); } }); o.observe(box.current); return () => o.disconnect(); }, []);
  // The line being made stays in view.
  useEffect(() => { if (run) boxes.current[run.at]?.closest('.mks-line')?.scrollIntoView({ block: 'nearest' }); }, [run?.at]); // eslint-disable-line react-hooks/exhaustive-deps
  // A line is moved by dragging its name onto another line, with Alt and the arrows, or with Move up and Move down.
  const [drag, setDrag] = useState(''), [over, setOver] = useState('');
  const drop = (id: string) => { const from = work.lines.findIndex((x) => x.id === drag), to = work.lines.findIndex((x) => x.id === id); if (from >= 0 && to >= 0 && from !== to) { const next = work.lines.filter((x) => x.id !== drag); next.splice(to, 0, work.lines[from]); l.setLines(next); } setDrag(''); setOver(''); };
  const focus = (id: string, end = false) => requestAnimationFrame(() => { const el = boxes.current[id]; el?.focus(); const n = end ? el?.value.length ?? 0 : 0; el?.setSelectionRange(n, n); });
  const add = () => { const last = work.lines.at(-1), who = work.people[(work.people.findIndex((p) => p.id === last?.speaker) + 1) % work.people.length], id = newId(); l.setLines([...work.lines, { id, speaker: who.id, text: '', direction: '' }]); onAt(id); focus(id); };
  const key = (e: React.KeyboardEvent<HTMLTextAreaElement>, x: SpokenLine, i: number) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (work.lines.length >= MOST_LINES) return l.setError(`You have ${MOST_LINES} lines, which is the maximum.`);
      const id = l.split(x.id, e.currentTarget.selectionStart, e.currentTarget.selectionEnd), el = boxes.current[id];
      el?.focus(); el?.setSelectionRange(0, 0); onAt(id);
    } else if (e.key === 'Backspace' && !x.text && i > 0) { e.preventDefault(); l.setLines(work.lines.filter((y) => y.id !== x.id)); onAt(work.lines[i - 1].id); focus(work.lines[i - 1].id, true); }
    else if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); l.setLines(moveLine(work.lines, x.id, e.key === 'ArrowUp' ? -1 : 1)); focus(x.id, true); }
  };
  return <>
    {run && run.ids.length > 1 && <div className="mks-strip">
      <AiLiveLine>{`Making the voices… ${Math.min(run.done + 1, run.ids.length)} of ${run.ids.length}`}</AiLiveLine>
      <button type="button" className="btn" disabled={run.ending} onClick={l.endAfterThis}>{run.ending ? 'Stopping after this line…' : 'Stop after this line'}</button>
      <progress max={run.ids.length} value={run.done} aria-label="Voices made" />
    </div>}
    {work.before && !run && <div className="mks-again" role="status"><span>New words.</span><button type="button" className="mks-link" onClick={l.putBack}>Restore the old words</button></div>}
    <div className="mks-script" ref={box} role="group" aria-label="The script">
      {work.lines.map((x, i) => {
        const p = work.people.find((q) => q.id === x.speaker) ?? work.people[0], has = l.takes.has(keyOf(x, l.cast)), now = run?.at === x.id, bad = l.failed[x.id], voiced = has && !!x.text.trim();
        return <div className={'mks-line' + (at === x.id ? ' on' : '') + (bad ? ' bad' : '') + (over === x.id && drag !== x.id ? (work.lines.findIndex((y) => y.id === drag) < i ? ' drop-after' : ' drop-before') : '')} key={x.id}
          onDragOver={(e) => { if (drag) { e.preventDefault(); setOver(x.id); } }} onDrop={(e) => { if (drag) { e.preventDefault(); drop(x.id); } }}>
          <button type="button" className={'kl-who ' + colour(p.id)} aria-label={`Settings for line ${i + 1}, ${p.name || 'no name'}`} aria-pressed={at === x.id} draggable={!off && !run} onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', x.text); setDrag(x.id); }} onDragEnd={() => { setDrag(''); setOver(''); }} onClick={() => { onAt(x.id); onSheet?.(); }}>{p.name || 'No name'}</button>
          <textarea aria-label={`Line ${i + 1}`} aria-description={`${p.name}, ${voiced ? 'has a voice' : 'no voice yet'}`} ref={(el) => { boxes.current[x.id] = el; }} rows={1} maxLength={1200} readOnly={off || !!run} value={x.text} placeholder={i ? 'Write the next line…' : 'Write the first line…'} onFocus={() => onAt(x.id)} onChange={(e) => l.change(x.id, { text: e.target.value.replace(/\n/g, ' ') })} onKeyDown={(e) => key(e, x, i)} />
          <span className="mks-end">{now ? <AiMark active size={18} /> : voiced && <button type="button" className="btn mks-ic" aria-label={`${l.playing === x.id ? 'Stop' : 'Play'} line ${i + 1}`} onClick={() => l.playLine(x)}>{l.playing === x.id ? <Stop /> : <PlayIcon />}</button>}</span>
          {bad && <p className="mks-bad" role="alert"><span>Line {i + 1}: {bad}</span>{!run && <AiButton type="button" className="btn" credits={1} uses={['speech', x.text.length]} disabled={l.busy || l.noVoices} onClick={() => void l.make(x)}>Make this line again</AiButton>}</p>}
        </div>;
      })}
    </div>
    <div className="mks-add"><button type="button" className="btn" disabled={off || !!run || work.lines.length >= MOST_LINES} onClick={add}>+ Add line</button></div>
  </>;
}

// ------------------------------------------------------------------ the pane

export const DELIVERIES: [string, string][] = [
  ['As written', ''], ['Loud', 'Speak loudly, projecting to someone across the room, without clipping.'], ['Whisper', 'Whisper confidentially but intelligibly.'],
  ['Hesitant', 'Sound unsure; preserve the scripted fillers and pauses.'], ['Excited', 'Sound animated and excited, with natural changes of pitch.'],
  ['Self-correction', 'Cut yourself off at the dash, pause briefly, then naturally repair what you just said.'],
];
const PAUSES: [string, number | undefined][] = [['As they speak', undefined], ['Cut in · 0.4 s early', -0.4], ['No pause', 0], ['Short · 0.25 s', 0.25], ['Thinking · 0.6 s', 0.6], ['Long · 1.2 s', 1.2]];

export function LinePane({ l, line, onAll }: { l: Listening; line: SpokenLine; onAll: () => void }) {
  const { work } = l, i = work.lines.findIndex((x) => x.id === line.id), off = l.busy, k = keyOf(line, l.cast), take = l.takes.get(k), says = l.options?.supportsDirections !== false;
  const preset = DELIVERIES.find(([, v]) => v === line.direction)?.[0], [own, setOwn] = useState(!preset);
  useEffect(() => setOwn(!DELIVERIES.some(([, v]) => v === line.direction)), [line.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const said = take?.transcript.trim();
  const hear = async () => { if (!take) await l.make(line); l.playLine(line); };
  return <>
    <Head end={<button type="button" className="mks-link" onClick={onAll}>All settings</button>}>Line {i + 1}</Head>
    <Field label="Who says it"><NSelect aria-label="Who says it" disabled={off} value={line.speaker} onChange={(e) => l.change(line.id, { speaker: e.target.value })}>{work.people.map((p) => <option key={p.id} value={p.id}>{p.name || 'No name'}</option>)}</NSelect></Field>
    {says && <Field label="How to say it"><NSelect aria-label="How to say it" disabled={off} value={own ? 'own' : preset} onChange={(e) => { const v = e.target.value; setOwn(v === 'own'); if (v !== 'own') l.change(line.id, { direction: DELIVERIES.find(([n]) => n === v)![1] }); }}>{DELIVERIES.map(([n]) => <option key={n}>{n}</option>)}<option value="own">In your own words</option></NSelect></Field>}
    {says && own && <Field label="Your own words"><input value={line.direction} maxLength={600} disabled={off} placeholder="Tired, but trying to be polite" onChange={(e) => l.change(line.id, { direction: e.target.value })} /></Field>}
    <Field label="Pause before the line"><NSelect aria-label="Pause before the line" disabled={off || !i} value={line.gap ?? ''} onChange={(e) => l.change(line.id, { gap: e.target.value === '' ? undefined : Number(e.target.value) })}>{PAUSES.map(([n, v]) => <option key={n} value={v ?? ''}>{n}</option>)}</NSelect></Field>
    {take
      ? <><button type="button" className="btn" disabled={off} onClick={() => void hear()}>{l.playing === line.id ? 'Stop' : 'Hear this line'}</button><AiButton type="button" className="btn" credits={1} uses={['speech', line.text.length]} disabled={off || l.noVoices} working={l.run?.at === line.id} onClick={() => void l.make(line)}>Make it again</AiButton>
        {l.older.has(k) && <button type="button" className="btn" disabled={off} onClick={() => l.swapOlder(line)}>Use the previous voice</button>}</>
      : <AiButton type="button" className="btn" credits={1} uses={['speech', line.text.length]} disabled={off || l.noVoices || !line.text.trim()} working={l.run?.at === line.id} onClick={() => void hear()}>Hear this line</AiButton>}
    <div className="mks-three">
      <button type="button" className="btn" disabled={off || !i} onClick={() => l.setLines(moveLine(work.lines, line.id, -1))}>Move up</button>
      <button type="button" className="btn" disabled={off || i === work.lines.length - 1} onClick={() => l.setLines(moveLine(work.lines, line.id, 1))}>Move down</button>
      <button type="button" className="btn" disabled={off || work.lines.length === 1} onClick={() => { l.setLines(work.lines.filter((x) => x.id !== line.id)); onAll(); }}>Remove</button>
    </div>
    {said && said !== spokenText(line.text) && <p className="mks-hint">What was said: “{said}”</p>}
    {says && <p className="mks-hint">You can also add directions in brackets, in the line itself: (laughs), (whispers). The voice doesn’t read them aloud.</p>}
  </>;
}

const ACCENTS = ['', 'British (southern England)', 'American (General American)', 'Australian', 'Irish', 'Scottish', 'Canadian', 'Indian English', 'South African', 'New Zealand', 'Nigerian English', 'Singaporean English'];
export function VoicesPane({ l, children }: { l: Listening; children?: React.ReactNode }) {
  const { work } = l, [open, setOpen] = useState(''), off = l.busy, colour = coloursOf(work.lines, work.people), back = work.back;
  const warn = back && l.lost > 0, backName = back && back.way !== work.way ? WAY_NAMES[back.way] : 'the voices you had';
  // The way back is on the screen as soon as it is needed.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (warn) box.current?.scrollIntoView({ block: 'nearest' }); }, [warn, l.lost]);
  return <>
    <Head>Voices</Head>
    {l.voiceState === 'loading' && <p className="mks-hint" role="status">Getting the voices…</p>}
    {l.voiceState !== 'loading' && l.voiceState !== 'ready' && <div className="mks-warn" role="alert"><span>{l.voiceState}</span><button type="button" className="btn" onClick={() => void l.refresh()}>Try again</button></div>}
    <div className="mks-voices">{work.people.map((p, i) => {
      const v = l.voices.find((x) => x.id === p.voice), says = [v?.label, VOICE_ABOUT[p.voice] ?? v?.nativeAccent].filter(Boolean).join(' · '), sample = l.hasSample(p.voice), speaks = work.lines.some((x) => x.speaker === p.id && x.text.trim()), playing = l.playing === 'voice:' + p.id;
      return <div key={p.id} role="group" aria-label={p.name || `Person ${i + 1}`}>
        <div className="mks-voice">
          <span className={'mks-face ' + colour(p.id)} aria-hidden="true">{(p.name.match(/^Speaker ([A-H])$/)?.[1] ?? p.name.trim()[0] ?? String.fromCharCode(65 + i)).toUpperCase()}</span>
          <span className="mks-vt"><b>{p.name || 'No name'}</b><small>{says}</small></span>
          <button type="button" className="btn mks-ic" disabled={l.noVoices || !sample} data-tip={sample ? 'Free sample' : 'No sample yet. Make one line to hear this voice.'} aria-label={`${playing ? 'Stop' : 'Hear'} ${p.name}’s voice`} onClick={() => l.playVoice(p)}>{playing ? <Stop /> : <PlayIcon />}</button>
          <button type="button" className="btn mks-ic" aria-expanded={open === p.id} aria-label={`Change ${p.name}`} onClick={() => setOpen(open === p.id ? '' : p.id)}><Chevron open={open === p.id} /></button>
        </div>
        {open === p.id && <div className="mks-group">
          <Field label="Name"><input value={p.name} maxLength={40} disabled={off} onChange={(e) => l.person(p.id, { name: e.target.value, named: true })} /></Field>
          <Field label="Voice"><NSelect aria-label={`${p.name}: voice`} disabled={off || l.noVoices} value={p.voice} onChange={(e) => l.person(p.id, { voice: e.target.value })}>{l.voices.map((x) => <option key={x.id} value={x.id}>{x.label}{VOICE_ABOUT[x.id] ? ` · ${VOICE_ABOUT[x.id]}` : ''}</option>)}</NSelect></Field>
          {l.options?.supportsAccent ? <Field label="Accent"><NSelect aria-label={`${p.name}: accent`} disabled={off || l.noVoices} value={p.accent} onChange={(e) => l.person(p.id, { accent: e.target.value })}>{[...new Set([...ACCENTS, p.accent])].map((a) => <option key={a} value={a}>{a || 'The voice’s own'}</option>)}</NSelect></Field>
            : v?.nativeAccent && <p className="mks-hint">Accent: {v.nativeAccent}</p>}
          {work.people.length > 1 && <button type="button" className="btn" disabled={off || speaks} data-tip={speaks ? 'Give their lines to someone else first' : undefined} onClick={() => l.removePerson(p.id)}>Remove {p.name || 'this person'}</button>}
        </div>}
      </div>;
    })}</div>
    <button type="button" className="mks-link" disabled={off || work.people.length >= MOST_PEOPLE} onClick={l.addPerson}>Add a person</button>
    <Rule />
    <WayChoice value={work.way} onChange={(way) => l.recast({ way })} disabled={off} />
    {warn && <div className="mks-warn" role="alert" ref={box}><b>This change needs {l.lost === 1 ? '1 new voice' : `${l.lost} new voices`}.</b><span>The cost is {credits(l.lost)}. The {nVoices(l.lost).replace(/^\d+ /, '')} you have {l.lost === 1 ? 'stays' : 'stay'} until then.</span><button type="button" className="btn" disabled={off} onClick={l.goBack}>Go back to {backName}</button></div>}
    {work.way === 'messy' && written(work.lines).length > 1 && !work.lines.some((x) => x.begins && x.begins !== 'after') && <><AiButton type="button" className="btn" credits={1} uses="messyScript" disabled={off} working={l.drafting === 'rewrite'} onClick={() => void l.rewrite()}>Write the words for fast talk</AiButton><p className="mks-hint">People hesitate and cut in, so the words change a little. You can restore the old words.</p></>}
    {children}
  </>;
}
