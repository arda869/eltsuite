import { plainI } from '../lib/plainI';
import { keyed } from '../minigames/together';
import { GapInput } from './GapInput';
import { BrokenLine, Marked, TheAnswer } from './TheAnswer';
import { byTouch, carry, mayCarry, useBackCloses } from '../lib/touch';
import { usePhone } from '../lib/useMedia';
import { PhoneHead } from './phone/PhoneHead';
import { UiIcon } from './UiIcon';
import { AttrWords, attrParts, ListWords, RichInline } from '../communicative/richText';
import { Fragment, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { diffWords, highlightGroups, packAnswerText, packWant, packWordRange, NO_SOUND, scorePack, unheard, spaceBefore, wordSearchFound, wordSearchLines, type PackKey, type PackKind, type Placed } from '../lib/pack';
import { saidWhy, usePrepare } from '../lib/aiVoice';
import { useSay } from '../lib/useSay';
import { dictationSays, pairSays } from '../lib/sayWhat';
import { SpeakerIcon } from './SayButton';
import { OfflineAnswers } from '../offline/answers';
import { snakeBody, snakePoints, snakeRing, SNAKE_W } from '../lib/snake';
import { useImageSrc } from '../lib/imageSrc';
import { heldAt } from '../lib/keptPlaces';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Data = Record<string, any>;
const L = 'ABCDEFGHIJKLMNOP';
const TICK = (
  <svg className="tick" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-label="right">
    <path d="M5 12.5l4.5 4.5L19 7" />
  </svg>
);

type Props = {
  id: string;
  kind: PackKind;
  data: Data;
  value: any;
  onChange?: (v: any) => void;
  result?: PackKey | null; // after checking
  revealed?: PackKey | null; // the teacher has shown the answer
  hideAnswers?: boolean;
  locked?: boolean;
  num: (id: string, offset?: number) => ReactNode;
  classId?: string;
  reason?: boolean;
  attrs?: Record<string, unknown>; // the element's own, for fields with their marks (src/editor/richWords.ts)
};

// Tap something, then tap where it goes (drag works too).
// What is picked is known by its words: the teacher may add one before it, or take it out, before it is put down.
function usePick(list: string[]) {
  const [held, setHeld] = useState<{ i: number; words: string } | null>(null);
  const picked = !held ? null : heldAt(held, list);
  return { picked, setPicked: (i: number | null) => setHeld(i === null ? null : { i, words: list[i] ?? '' }) };
}

export function PackQuestion(p: Props) {
  const { kind, result, revealed, data } = p;
  const score = result ? scorePack(result, p.value) : null;
  const body = (() => {
    switch (kind) {
      case 'fix':
        return <Fix {...p} />;
      case 'categorise':
        return <Categorise {...p} />;
      case 'transform':
        return <Transform {...p} />;
      case 'highlight':
        return <HighlightQ {...p} />;
      case 'sentences':
        return <Sentences {...p} />;
      case 'label':
        return <LabelQ {...p} />;
      case 'odd':
        return <Odd {...p} />;
      case 'gapped':
        return <Gapped {...p} />;
      case 'matching':
        return <Matching {...p} />;
      case 'speaking':
        return <Speaking {...p} />;
      case 'dictation':
        return <Dictation {...p} />;
      case 'pairs':
        return <Pairs {...p} />;
      case 'crossword':
        return <Crossword {...p} fills />;
      case 'wordsearch':
        return <WordSearch {...p} />;
      case 'snake':
        return <Snake {...p} />;
    }
  })();
  return (
    <div className={'pq-q k-' + kind} data-qid={kind === 'speaking' ? undefined : p.id}>
      {body}
      {score && score.max > 1 && (
        <span className="pq-score">
          {score.got} of {score.max}
        </span>
      )}
      {result && !p.hideAnswers && score && score.got < score.max && kind === 'sentences' && <span className="fix pq-fix">{packAnswerText(result, data)}</span>}
      {revealed && !result && <span className="reveal-ans pq-reveal">{packAnswerText(revealed, data)}</span>}
    </div>
  );
}

const arr = (v: any, n: number) => Array.from({ length: n }, (_, i) => (Array.isArray(v) && typeof v[i] === 'number' ? v[i] : -1));

function Fix({ id, data, value, onChange, result, locked, num, hideAnswers, attrs, classId }: Props) {
  const toks: string[] = data.toks ?? [];
  // The sentence's words with their marks, when the teacher formatted it.
  const marked = attrParts(attrs, 'sentence', /\s+/, toks.length);
  const pick: number[] = Array.isArray(value?.pick) ? value.pick : [];
  const fix: string = value?.fix ?? '';
  const k = result?.k;
  const toggle = (i: number) => {
    if (locked) return;
    const next = pick.includes(i) ? pick.filter((x) => x !== i) : [...pick, i].sort((a, b) => a - b);
    onChange?.({ pick: next, fix });
  };
  const s = result ? scorePack(result, value) : null;
  return (
    <div className="pq-fix-q">
      <p className="pq-sentence">
        {num(id)}
        {toks.map((w, i) => {
          const on = pick.includes(i);
          const st = !k ? (on ? ' on' : '') : on ? (k.range.includes(i) ? ' right' : ' wrong') : !hideAnswers && k.range.includes(i) ? ' missed' : '';
          return (
            <button key={i} type="button" className={'pq-tok' + st} disabled={locked} aria-pressed={on} onClick={() => toggle(i)}>
              {marked ? <RichInline nodes={marked[i]} classId={classId} /> : w}
            </button>
          );
        })}
      </p>
      {(pick.length > 0 || result) && (
        <span className="pq-fix-row">
          <span className="hint">Correction</span>
          {result ? (
            <span className="gap-result">
              <Marked given={fix} right={s?.got === 2} fix={hideAnswers ? undefined : k?.fixes?.[0]} says />
            </span>
          ) : (
            <GapInput min={8} aria-label="The correction" value={fix} disabled={locked} onChange={(e) => onChange?.({ pick, fix: e.target.value })} />
          )}
        </span>
      )}
      {!result && !locked && pick.length === 0 && <span className="hint pq-help">Tap the word or words that are wrong.</span>}
    </div>
  );
}

function Categorise({ id, data, value, onChange, result, locked, num, hideAnswers, attrs, classId }: Props) {
  const cats: string[] = data.cats ?? [];
  const items: string[] = data.items ?? [];
  const a = arr(value, items.length);
  const { picked, setPicked } = usePick(items);
  const put = (item: number, cat: number) => {
    const next = [...a];
    next[item] = cat;
    onChange?.(next);
    setPicked(null);
  };
  const want = result ? packWant(result, a) : [];
  const state = (i: number) => (!result ? '' : a[i] === want[i] ? ' right' : a[i] < 0 ? '' : ' wrong');
  const chip = (i: number) => (
    <button
      key={i}
      type="button"
      className={'bank-word pq-chip' + (picked === i ? ' picked' : '') + state(i)}
      draggable={!locked}
      disabled={locked && !result}
      onDragStart={(e) => (e.dataTransfer.setData('text/plain', String(i)), setPicked(i))}
      onPointerDown={(e) => !locked && carry(e, { onto: '.pq-col, .pq-pool', within: e.currentTarget.closest('.pq-cat-q'), start: () => setPicked(i), drop: (to) => { if (to) put(i, to.matches('.pq-pool') ? -1 : [...to.parentElement!.children].indexOf(to)); else setPicked(null); } })}
      onClick={() => !locked && (a[i] >= 0 && picked === null ? put(i, -1) : setPicked(picked === i ? null : i))}
    >
      <ListWords attrs={attrs} list="item" text={items[i]} classId={classId} />
      {result && a[i] !== want[i] && !hideAnswers && <span className="pq-belongs"> {a[i] < 0 ? <TheAnswer /> : '→'} <ListWords attrs={attrs} list="cat" text={cats[want[i]] ?? ''} classId={classId} /></span>}
    </button>
  );
  return (
    <div className="pq-cat-q">
      <span className="pq-instr-line">
        {num(id)}
        <span className="hint">Put each word in the right column.</span>
      </span>
      <div className="pq-pool" onDragOver={(e) => e.preventDefault()} onDrop={(e) => put(Number(e.dataTransfer.getData('text/plain')), -1)}>
        {items.map((_, i) => (a[i] < 0 ? chip(i) : null))}
        {!result && !locked && <span className="hint">{picked !== null ? 'Now tap a column.' : 'Tap a word, then tap its column. Or drag it.'}</span>}
      </div>
      <div className="pq-cols" style={{ ['--n' as string]: cats.length }}>
        {cats.map((c, ci) => (
          <div key={ci} className={'pq-col' + (picked !== null ? ' ready' : '')} onClick={() => picked !== null && put(picked, ci)} onDragOver={(e) => e.preventDefault()} onDrop={(e) => put(Number(e.dataTransfer.getData('text/plain')), ci)}>
            {/* With a word picked, its button is how a keyboard puts it here; its press goes to the column. */}
            {!locked ? <button type="button" className="pq-col-head" tabIndex={picked !== null ? 0 : -1} aria-label={picked !== null ? `Put “${items[picked]}” in ${c}` : undefined}><ListWords attrs={attrs} list="cat" text={c} classId={classId} /></button> : <span className="pq-col-head"><ListWords attrs={attrs} list="cat" text={c} classId={classId} /></span>}
            <span className="pq-col-items">{items.map((_, i) => (a[i] === ci ? chip(i) : null))}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Transform({ id, data, value, onChange, result, locked, num, hideAnswers, attrs, classId }: Props) {
  const v = typeof value === 'string' ? value : '';
  const n = v.trim().split(/\s+/).filter(Boolean).length;
  const s = result ? scorePack(result, v) : null;
  const range = packWordRange(data);
  return (
    <div className="pq-tr-q">
      <p className="pq-first">
        {num(id)}
        <AttrWords attrs={attrs} field="first" text={String(data.first ?? '')} classId={classId} />
      </p>
      <p className="pq-second">
        <AttrWords attrs={attrs} field="before" text={String(data.before ?? '')} classId={classId} />{' '}
        {result ? (
          <span className="gap-result">
            <Marked given={v} right={s?.max === 0 ? null : !!s?.got} fix={hideAnswers ? undefined : result.k.answers?.[0]} />
          </span>
        ) : (
          <GapInput min={14} className="pq-tr-input" aria-label="Your answer" value={v} disabled={locked} onChange={(e) => onChange?.(e.target.value)} />
        )}{' '}
        {/* The word to use sits by the gap, so a question takes two lines, not three. */}
        {data.keyWord && <><span className="pq-key">{data.keyWord}</span>{' '}</>}
        <AttrWords attrs={attrs} field="after" text={String(data.after ?? '')} classId={classId} />
        {range && (
          <span className={'hint pq-count' + ((data.max && n > data.max) || (data.min && v && n < data.min) ? ' off' : '')}>
            {n} {n === 1 ? 'word' : 'words'} · {range}
          </span>
        )}
      </p>
    </div>
  );
}

function HighlightQ({ id, data, value, onChange, result, locked, num, hideAnswers, attrs, classId }: Props) {
  const toks: string[] = data.toks ?? [];
  const pick: number[] = Array.isArray(value) ? value : [];
  const groups = highlightGroups(result?.k.groups);
  const target = new Set(groups.flat());
  return (
    <div className="pq-hl-q">
      <p className="pq-instr">
        {num(id)}
        <AttrWords attrs={attrs} field="instruction" text={String(data.instruction ?? '')} classId={classId} />
      </p>
      <div className="pq-hl-text">{(data.format==='dialogue'&&Array.isArray(data.turns)?data.turns:[{speaker:'',start:0,end:toks.length}]).map((turn:{speaker:string;start:number;end:number},row:number)=><p className={data.format==='dialogue'?'pq-hl-turn':''} key={row}>{turn.speaker&&<strong className="pq-hl-speaker">{turn.speaker}</strong>}<span>{toks.slice(turn.start,turn.end).map((w, offset) => {
          const i=turn.start+offset;
          // The text's own line breaks, and no space where the teacher has none (“up”, then its comma).
          const before = spaceBefore(data, i, turn.start), breaks = before.startsWith('\n') ? [...before].map((_, k) => <br key={k} />) : null, tight = !before && offset > 0, open = i + 1 < turn.end && !spaceBefore(data, i + 1, turn.start);
          if(/^[.,!?;:…“”‘’()[\]]+$/.test(w))return <Fragment key={i}>{breaks}<span className={'pq-tok-mark' + (tight ? ' tight' : '') + (open ? ' open' : '')}>{w}</span></Fragment>;
          const on = pick.includes(i);
          const st = !result ? (on ? ' on' : '') : on ? (target.has(i) ? ' right' : ' wrong') : !hideAnswers && target.has(i) ? ' missed' : '';
          return (
            <Fragment key={i}>
              {breaks}
              <button type="button" className={'pq-tok hl' + st + (tight ? ' tight' : '') + (open ? ' open' : '')} disabled={locked} aria-pressed={on} onClick={() => onChange?.(on ? pick.filter((x) => x !== i) : [...pick, i])}>
                {w}
              </button>
            </Fragment>
          );
        })}</span></p>)}</div>
      {!!result && !hideAnswers && [...target].some((i) => !pick.includes(i)) && <BrokenLine />}
      {data.penalty && !result && !locked && <span className="hint">Be careful: you lose a point if you tap a wrong word.</span>}
    </div>
  );
}

function Sentences({ id, data, value, onChange, result, locked, num, hideAnswers, attrs, classId }: Props) {
  const items: string[] = data.items ?? [];
  // Never moved: the order they came in isn't the learner's answer, right or wrong.
  const theirs = Array.isArray(value) && value.length === items.length, order: number[] = theirs ? value : items.map((_, i) => i);
  const [drag, setDrag] = useState<number | null>(null);
  const want = result ? packWant(result, order) : [];
  const move = (from: number, to: number) => {
    if (to < 0 || to >= order.length || from === to) return;
    const next = [...order];
    const [x] = next.splice(from, 1);
    next.splice(to, 0, x);
    onChange?.(next);
  };
  return (
    <div className="pq-sent-q">
      <span className="pq-instr-line">
        {num(id)}
        <span className="hint">Put the sentences in the right order.</span>
      </span>
      <ol className="pq-sent-list" ref={mayCarry}>
        {order.map((it, pos) => {
          const st = result && theirs ? (want[pos] === it ? ' right' : ' wrong') : '', place = want.indexOf(it) + 1;
          return (
            <li
              key={it}
              className={'pq-sent' + st + (drag === pos ? ' dragging' : '')}
              draggable={!locked}
              onDragStart={() => setDrag(pos)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => drag !== null && (move(drag, pos), setDrag(null))}
              onDragEnd={() => setDrag(null)}
              onPointerDown={(e) => !locked && !(e.target as Element).closest('button') && carry(e, { hold: (e.target as Element).closest('.pq-sent-n') ? 0 : 200, onto: '.pq-sent', within: e.currentTarget.parentElement, drop: (to) => to && move(pos, [...to.parentElement!.children].indexOf(to)) })}
            >
              <span className="pq-sent-n">{pos + 1}</span>
              <span className="pq-sent-text"><ListWords attrs={attrs} list="item" text={items[it] ?? ''} classId={classId} /></span>
              {!locked && (
                <span className="pq-sent-move">
                  <button type="button" className="icon-btn" aria-label="Move up" disabled={pos === 0} onClick={() => move(pos, pos - 1)}>
                    ↑
                  </button>
                  <button type="button" className="icon-btn" aria-label="Move down" disabled={pos === order.length - 1} onClick={() => move(pos, pos + 1)}>
                    ↓
                  </button>
                </span>
              )}
              {st === ' right' ? TICK : result && !hideAnswers && place > 0 && <TheAnswer>{place}</TheAnswer>}
            </li>
          );
        })}
      </ol>
      {!locked && !result && <span className="hint">Drag the sentences, or use the arrows, to put them in order.</span>}
    </div>
  );
}

function LabelQ({ id, data, value, onChange, result, locked, num, classId = '', hideAnswers, attrs }: Props) {
  const url = useImageSrc(classId, data.image ?? '');
  const pts: { x: number; y: number }[] = data.points ?? [];
  const labels: string[] = data.labels ?? [];
  const a = arr(value, pts.length);
  const want = result ? packWant(result, a) : [];
  const { picked, setPicked } = usePick(labels);
  const place = (pt: number, label: number) => {
    const next = a.map((x) => (x === label ? -1 : x));
    next[pt] = label;
    onChange?.(next);
    setPicked(null);
  };
  return (
    <div className="pq-label-q">
      <span className="pq-instr-line">
        {num(id)}
        <span className="hint">Put each label on the right point.</span>
      </span>
      <div className={'pq-label-stage size-' + (data.imageSize ?? 'l')}>
        {url ? <img src={url} alt="" draggable={false} /> : <div className="pq-noimg">Picture</div>}
        {pts.map((p, i) => {
          const st = !result ? '' : a[i] === want[i] ? ' right' : a[i] < 0 ? '' : ' wrong';
          return (
            <button
              key={i}
              type="button"
              data-pin={i}
              className={'pq-pin' + (a[i] >= 0 ? ' filled' : '') + (picked !== null ? ' ready' : '') + st}
              style={{ left: `${p.x}%`, top: `${p.y}%` }}
              disabled={locked}
              onClick={() => (picked !== null ? place(i, picked) : a[i] >= 0 && onChange?.(a.map((x, k) => (k === i ? -1 : x))))}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => place(i, Number(e.dataTransfer.getData('text/plain')))}
            >
              <span className="pq-pin-n">{i + 1}</span>
              {a[i] >= 0 && <span className="pq-pin-label"><ListWords attrs={attrs} list="label" text={labels[a[i]] ?? ''} classId={classId} /></span>}
              {result && a[i] !== want[i] && !hideAnswers && <span className="pq-pin-fix">{a[i] < 0 && <><TheAnswer /> </>}<ListWords attrs={attrs} list="label" text={labels[want[i]] ?? ''} classId={classId} /></span>}
            </button>
          );
        })}
      </div>
      {!result && (
        <div className="pq-pool">
          {labels.map((l, i) =>
            a.includes(i) ? null : (
              <button key={i} type="button" className={'bank-word' + (picked === i ? ' picked' : '')} disabled={locked} draggable={!locked} onDragStart={(e) => (e.dataTransfer.setData('text/plain', String(i)), setPicked(i))} onPointerDown={(e) => !locked && carry(e, { onto: '.pq-pin', within: e.currentTarget.closest('.pq-label-q'), start: () => setPicked(i), drop: (to) => { if (to) place(Number(to.dataset.pin), i); else setPicked(null); } })} onClick={() => setPicked(picked === i ? null : i)}>
                <ListWords attrs={attrs} list="label" text={l} classId={classId} />
              </button>
            ),
          )}
          {!locked && <span className="hint">{picked !== null ? 'Now tap a point on the picture.' : 'Tap a label, then tap its point. Or drag it.'}</span>}
        </div>
      )}
    </div>
  );
}

function Odd({ id, data, value, onChange, result, locked, num, hideAnswers, attrs, classId }: Props) {
  const ws: string[] = data.words ?? [];
  const v = value && typeof value === 'object' ? value : {};
  return (
    <div className="pq-odd-q">
      <span className="pq-odd-row">
        {num(id)}
        {ws.map((w, i) => {
          const on = v.pick === i;
          const st = !result || !(result.k.odd >= 0) ? (on ? ' on' : '') : on ? (result.k.odd === i ? ' right' : ' wrong') : !hideAnswers && result.k.odd === i ? ' missed' : '';
          return (
            <button key={i} type="button" className={'pq-odd-chip' + st} disabled={locked} aria-pressed={on} onClick={() => onChange?.({ ...v, pick: on ? null : i })}>
              <ListWords attrs={attrs} list="word" text={w} classId={classId} />
              {st === ' missed' && <TheAnswer />}
            </button>
          );
        })}
      </span>
      {!locked && <span className="hint pq-odd-hint">Tap the one that is different.</span>}
      {data.reason && (
        <input className="pq-reason" value={v.reason ?? ''} disabled={locked} placeholder="Why? (your teacher reads this)" onChange={(e) => onChange?.({ ...v, reason: e.target.value })} />
      )}
    </div>
  );
}

/** What learners are told about a gapped text, true to how many sentences are left over. */
export const gapsHint = (extras: number) => `Put the right sentence in each gap.${extras === 1 ? ' One sentence is extra.' : extras > 1 ? ` ${extras} sentences are extra.` : ''}`;

function Gapped({ id, data, value, onChange, result, locked, num, hideAnswers, attrs, classId }: Props) {
  const opts: string[] = data.options ?? [];
  const n: number = data.gaps ?? 0;
  const a = arr(value, n);
  const want = result ? packWant(result, a) : [];
  const { picked, setPicked } = usePick(opts);
  const place = (gap: number, opt: number) => {
    const next = a.map((x) => (x === opt ? -1 : x));
    next[gap] = opt;
    onChange?.(next);
    setPicked(null);
  };
  const paras = String(data.text ?? '').split(/\n{2,}/);
  return (
    <div className="pq-gapped-q">
      <span className="pq-instr-line">
        {num(id)}
        <span className="hint">{gapsHint(opts.length - n)}</span>
      </span>
      <div className="pq-gapped-text">
        {paras.map((para, pi) => (
          <p key={pi}>
            {para.split(/(\{\{\d+\}\})/).map((part, k) => {
              const m = /^\{\{(\d+)\}\}$/.exec(part);
              if (!m) return <span key={k}>{part}</span>;
              const g = Number(m[1]) - 1;
              const st = !result ? '' : a[g] === want[g] ? ' right' : a[g] < 0 ? '' : ' wrong';
              return (
                <button
                  key={k}
                  type="button"
                  data-gap={g}
                  className={'pq-gslot' + (a[g] >= 0 ? ' filled' : '') + (picked !== null ? ' ready' : '') + st}
                  disabled={locked}
                  onClick={() => (picked !== null ? place(g, picked) : a[g] >= 0 && onChange?.(a.map((x, i) => (i === g ? -1 : x))))}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => place(g, Number(e.dataTransfer.getData('text/plain')))}
                >
                  <span className="pq-gslot-n">{g + 1}</span>
                  {a[g] >= 0 ? <span className="pq-gslot-letter">{L[a[g]]}</span> : null}
                  {result && a[g] !== want[g] && !hideAnswers && <>{a[g] < 0 && <TheAnswer />}<span className="fix">{L[want[g]]}</span></>}
                </button>
              );
            })}
          </p>
        ))}
      </div>
      <ol className="pq-options" ref={mayCarry}>
        {opts.map((o, i) => (
          <li key={i}>
            <button
              type="button"
              className={'pq-option' + (picked === i ? ' picked' : '') + (a.includes(i) ? ' used' : '')}
              disabled={locked}
              draggable={!locked}
              onDragStart={(e) => (e.dataTransfer.setData('text/plain', String(i)), setPicked(i))}
              onPointerDown={(e) => !locked && carry(e, { hold: 260, onto: '.pq-gslot', within: e.currentTarget.closest('.pq-gapped-q'), start: () => setPicked(i), drop: (to) => { if (to) place(Number(to.dataset.gap), i); else setPicked(null); } })}
              onClick={() => setPicked(picked === i ? null : i)}
            >
              <span className="letter">{L[i]}</span>
              <span><ListWords attrs={attrs} list="sent" text={o} classId={classId} /></span>
            </button>
          </li>
        ))}
      </ol>
      {!locked && !result && <span className="hint">{picked !== null ? 'Now tap a gap in the text.' : 'Tap a sentence, then tap its gap. Or drag it.'}</span>}
    </div>
  );
}

function Matching({ id, data, value, onChange, result, locked, num, hideAnswers, attrs, classId }: Props) {
  const opts: string[] = data.options ?? [];
  const names: string[] = data.names ?? [];
  const st: string[] = data.statements ?? [];
  const a = arr(value, st.length);
  return (
    <div className="pq-mm-q">
      {names.some(Boolean) && (
        <span className="pq-mm-legend">
          {opts.map((o, i) => (
            <span key={i}>
              <strong>{o}</strong> <AttrWords attrs={attrs} field={`names.${i}`} text={names[i] ?? ''} classId={classId} />
            </span>
          ))}
        </span>
      )}
      <ol className="pq-mm-list">
        {st.map((s, i) => (
          <li key={i} className="pq-mm-row">
            <span className="pq-mm-text">
              {num(id, i)}
              <ListWords attrs={attrs} list="st" text={s} classId={classId} />
            </span>
            <span className="pq-mm-opts" role="radiogroup">
              {opts.map((o, k) => {
                const on = a[i] === k;
                const unkeyed = result && (result.k.map[i] === undefined || result.k.map[i] < 0);
                const cls = !result || unkeyed ? (on ? ' on' : '') : on ? (result.k.map[i] === k ? ' right' : ' wrong') : !hideAnswers && result.k.map[i] === k ? ' missed' : '';
                return (
                  <button key={k} type="button" role="radio" aria-checked={on} className={'pq-mm-opt' + cls} disabled={locked} onClick={() => onChange?.(a.map((x, j) => (j === i ? (on ? -1 : k) : x)))}>
                    {o}
                  </button>
                );
              })}
            </span>
            {result && !hideAnswers && result.k.map[i] >= 0 && a[i] !== result.k.map[i] && <TheAnswer>{opts[result.k.map[i]]}</TheAnswer>}
          </li>
        ))}
      </ol>
    </div>
  );
}

function Speaking({ data, classId = '', attrs }: Props) {
  const total: number = data.timer ?? 60;
  const [left, setLeft] = useState(total);
  const [run, setRun] = useState(false);
  const [turn, setTurn] = useState<'you' | 'partner' | 'done'>('you');
  const t = useRef<number>();
  useEffect(() => {
    if (!run) return;
    t.current = window.setInterval(() => setLeft((x) => (x <= 1 ? (setRun(false), 0) : x - 1)), 1000);
    return () => window.clearInterval(t.current);
  }, [run]);
  const imgs: string[] = (data.images ?? []).filter(Boolean);
  const pct = left / total;
  const next = () => {
    setRun(false);
    setLeft(total);
    setTurn(data.pairs !== false && turn === 'you' ? 'partner' : 'done');
  };
  return (
    <div className="pq-speak">
      <span className="eyebrow">Speaking</span>
      {data.prompt && <p className="pq-speak-prompt"><AttrWords attrs={attrs} field="prompt" text={String(data.prompt)} classId={classId} /></p>}
      {imgs.length > 0 && (
        <div className={'pq-photos n' + imgs.length + ' size-' + (data.imageSize ?? 'full')}>
          {imgs.map((src, i) => (
            <Photo key={i} classId={classId} src={src} />
          ))}
        </div>
      )}
      {(data.questions ?? []).filter(Boolean).length > 0 && (
        <ul className="pq-speak-qs">
          {(data.questions ?? []).filter(Boolean).map((q: string, i: number) => (
            <li key={i}><ListWords attrs={attrs} list="q" text={q} classId={classId} /></li>
          ))}
        </ul>
      )}
      <div className="pq-speak-bar">
        <span className="pq-turn">{turn === 'done' ? 'Well done.' : turn === 'you' ? (data.pairs !== false ? 'Your turn' : 'Speak') : 'Your partner’s turn'}</span>
        {turn !== 'done' && (
          <>
            <span className="pq-clock" role="timer">
              <svg width="28" height="28" viewBox="0 0 36 36" aria-hidden="true">
                <circle cx="18" cy="18" r="15" fill="none" stroke="var(--hair-strong)" strokeWidth="3" />
                <circle cx="18" cy="18" r="15" fill="none" stroke="var(--accent)" strokeWidth="3" strokeDasharray={`${pct * 94.2} 94.2`} transform="rotate(-90 18 18)" strokeLinecap="round" />
              </svg>
              {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
            </span>
            <button type="button" className="btn small-btn" onClick={() => setRun((r) => !r)} disabled={left === 0}>
              {run ? 'Pause' : left < total ? 'Go on' : 'Start'}
            </button>
            <button type="button" className={'btn small-btn' + (left === 0 ? ' primary' : '')} onClick={next}>
              {data.pairs !== false && turn === 'you' ? 'Your partner’s turn' : 'Finish'}
            </button>
          </>
        )}
        {turn === 'done' && (
          <button type="button" className="btn small-btn" onClick={() => (setTurn('you'), setLeft(total))}>
            Again
          </button>
        )}
      </div>
    </div>
  );
}

function Photo({ classId, src }: { classId: string; src: string }) {
  const url = useImageSrc(classId, src);
  return url ? <img src={url} alt="" /> : <div className="pq-noimg" />;
}

// ---- Question pack 2 ---------------------------------------------------------------------

const SPEAKER = <SpeakerIcon size={16} />;
const WAIT = <span className="say-wait" style={{ width: 16, height: 16 }} aria-hidden="true" />;

// Dictation: hear the sentence (limited replays), type it, marked word by word.
function Dictation({ id, data, value, onChange, result, locked, num, hideAnswers }: Props) {
  const v = typeof value === 'string' ? value : '', skipped = unheard(value);
  const key = 'dict-' + id;
  const [plays, setPlays] = useState(() => {
    try {
      return Number(sessionStorage.getItem(key) ?? 0);
    } catch {
      return 0;
    }
  });
  // In a downloaded lesson the class listens to this device, as often as the teacher likes.
  const here = !!useContext(OfflineAnswers), limit = Number(data.replays) || 2;
  const left = here || limit >= 99 ? Infinity : Math.max(0, limit - plays);
  const { now, failed, press, stop } = useSay({ tell: false });
  usePrepare([dictationSays(data)], { on: !result });
  const play = async () => {
    if (now) return now === 'saying' && left === Infinity ? stop() : undefined;
    if (left <= 0 || result) return;
    const done = await press(dictationSays(data));
    if (skipped && done !== 'failed') onChange?.('');
    // Only a sentence that was heard uses up a play.
    if (done === 'failed') return;
    setPlays((n) => {
      try {
        sessionStorage.setItem(key, String(n + 1));
      } catch {
        /* ignore */
      }
      return n + 1;
    });
  };
  const diff = result ? diffWords(result.k.sentence ?? '', v) : null;
  return (
    <div className="pq-dict">
      <span className="pq-dict-head">
        {num(id)}
        <button type="button" className="btn small-btn pq-play" disabled={(locked && !here) || !!result || left <= 0} aria-busy={now === 'getting' || undefined} onClick={(e) => { if (here) e.stopPropagation(); void play(); }}>
          {now === 'getting' ? WAIT : SPEAKER} {failed && !now && !result ? 'Try again' : now === 'getting' ? 'One moment…' : plays === 0 ? 'Listen' : 'Listen again'}
        </button>
        <span className="hint">{result ? '' : `${left === Infinity ? 'Play as many times as you like' : left > 0 ? `${left} ${left === 1 ? 'play' : 'plays'} left` : 'No plays left'} · `}{data.count ?? '?'} words</span>
      </span>
      {failed && !result && !now && (
        <span className="pq-nosound" role="status">
          {skipped ? 'You skipped the sentence. A skipped sentence isn’t marked. You can still try the sound again.' : failed}
          {!skipped && !locked && !here && <button type="button" className="btn small-btn" onClick={() => onChange?.({ noSound: true })}>Skip the sentence</button>}
        </span>
      )}
      {skipped && (result || !failed) ? <span className="hint pq-nosound">There was no sound, so the sentence isn’t marked.</span> : !result ? (
        <input className="gap-input pq-dict-input" value={v} disabled={locked} placeholder="Type what you hear" aria-label="Type what you hear" autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} onChange={(e) => onChange?.(e.target.value)} />
      ) : (
        <div className="pq-dict-result">
          <span className="pq-dict-typed">
            {diff!.typed.length ? diff!.typed.map((w, i) => <span key={i} className={'ans ' + (w.ok ? 'right' : 'wrong')}>{w.w} </span>) : <span className="sr-only">No answer.</span>}
          </span>
          {!hideAnswers && (
            <span className="pq-dict-exp">
              {!v.trim() || diff!.expected.some((w) => !w.ok) || diff!.typed.some((w) => !w.ok) ? <TheAnswer /> : null}{' '}
              {diff!.expected.map((w, i) => (
                <span key={i} className={w.ok ? '' : 'missed-word'}>
                  {w.w}{' '}
                </span>
              ))}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

// Minimal pairs: hear a word, pick it from similar-sounding options.
function Pairs({ id, data, value, onChange, result, locked, num, hideAnswers }: Props) {
  const items: { say: string; options: string[] }[] = data.items ?? [];
  const v = arr(value, items.length);
  const { now, press, stop } = useSay({ tell: false }), here = !!useContext(OfflineAnswers);
  const [at, setAt] = useState(-1), [silent, setSilent] = useState<Record<number, string>>({});
  usePrepare(items.map((it) => pairSays(data, it)), { on: !result });
  const put = (i: number, to: number) => onChange?.(v.map((x, k) => (k === i ? to : x)));
  const listen = async (i: number) => {
    if (now && at === i) return stop();
    setAt(i);
    setSilent(({ [i]: _, ...rest }) => rest);
    const done = await press(pairSays(data, items[i]));
    if (done === 'failed') setSilent((s) => ({ ...s, [i]: saidWhy() }));
    else if (v[i] === NO_SOUND && !locked) put(i, -1);
  };
  return (
    <div className="pq-pairs">
      {items.map((it, i) => (
        <span key={i} className="pq-pair-row">
          {num(id, i)}
          <button type="button" className="icon-btn pq-say" aria-label="Listen" aria-busy={(at === i && now === 'getting') || undefined} disabled={locked && !here} onClick={(e) => { if (here) e.stopPropagation(); void listen(i); }}>
            {at === i && now === 'getting' ? WAIT : SPEAKER}
          </button>
          {it.options.map((o, oi) => {
            const on = v[i] === oi;
            const st = !result ? (on ? ' on' : '') : on ? (result.k.map?.[i] === oi ? ' right' : ' wrong') : !hideAnswers && result.k.map?.[i] === oi ? ' missed' : '';
            return (
              <button key={oi} type="button" className={'pq-odd-chip' + st} disabled={locked || !!result} aria-pressed={on} onClick={() => put(i, on ? -1 : oi)}>
                {o}
                {st === ' missed' && <TheAnswer />}
              </button>
            );
          })}
          {result && v[i] === result.k.map?.[i] && TICK}
          {v[i] === NO_SOUND ? <span className="pq-nosound">{result ? 'There was no sound, so the word isn’t marked.' : 'You skipped the word. A skipped word isn’t marked.'}</span>
            : silent[i] && !result && <span className="pq-nosound" role="status">{silent[i]}{!locked && v[i] < 0 && <button type="button" className="btn small-btn" onClick={() => put(i, NO_SOUND)}>Skip the word</button>}</span>}
        </span>
      ))}
    </div>
  );
}

// Crossword: the clues, and a grid to type letters into.
// Also the paired crossword's grid (src/communicative): there `given` holds the letters a learner's own words put in the grid.
export function Crossword({ id, data, value, onChange, result, locked, num, hideAnswers, given, fills }: Pick<Props, 'id' | 'data' | 'value' | 'onChange' | 'result' | 'locked' | 'num' | 'hideAnswers'> & { given?: Record<string, string>; /** On a phone it may take the whole screen. */ fills?: boolean }) {
  const rows: number = data.rows ?? 0;
  const cols: number = data.cols ?? 0;
  const clues: { n: number; dir: string; row: number; col: number; len: number; clue: ReactNode }[] = data.clues ?? [];
  const cells: Record<string, string> = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const [active, setActive] = useState<number | null>(null);
  // On a phone it fills the screen while it is being done: squares a finger can hit, and the clue above the keyboard.
  const phone = usePhone(), may = !!fills && phone && !result && !locked, [wide, setWide] = useState(false), full = may && wide, was = useRef(false);
  const shut = () => { (document.activeElement as HTMLElement | null)?.blur(); setWide(false); };
  useBackCloses(full, shut);
  const inGrid = new Map<string, { n?: number; clues: number[] }>();
  clues.forEach((c, ci) => {
    for (let i = 0; i < c.len; i++) {
      const k = (c.dir === 'across' ? c.row : c.row + i) + ',' + (c.dir === 'across' ? c.col + i : c.col);
      const cur = inGrid.get(k) ?? { clues: [] };
      cur.clues.push(ci);
      if (i === 0) cur.n = cur.n ?? c.n;
      inGrid.set(k, cur);
    }
  });
  const answerCells = result ? (Object.fromEntries((result.k.layout ?? []).flatMap((p: Placed) => Array.from({ length: p.word.length }, (_, i) => [(p.dir === 'across' ? p.row : p.row + i) + ',' + (p.dir === 'across' ? p.col + i : p.col), p.word[i]]))) as Record<string, string>) : {};
  const ok = (k: string) => (cells[k] ?? '').toUpperCase() === (answerCells[k] ?? '').toUpperCase();
  const move = (r: number, c: number, dir: string, step: number) => {
    // Squares with a given letter have nothing to type, so the cursor goes past them.
    for (let n = 1; n <= Math.max(rows, cols); n++) {
      const nr = dir === 'across' ? r : r + step * n;
      const nc = dir === 'across' ? c + step * n : c;
      if (!given?.[nr + ',' + nc]) {
        const next = document.querySelector<HTMLInputElement>(`[data-cw="${id}"] input[data-rc="${nr},${nc}"]`);
        next?.focus();
        next?.select();
        return;
      }
    }
  };
  const goTo = (i: number) => {
    const c = clues[i], at = Array.from({ length: c.len }, (_, n) => (c.dir === 'across' ? `${c.row},${c.col + n}` : `${c.row + n},${c.col}`)).filter((k) => !given?.[k]);
    setActive(i);
    document.querySelector<HTMLInputElement>(`[data-cw="${id}"] input[data-rc="${at.find((k) => !cells[k]) ?? at[0]}"]`)?.focus();
  };
  // The clues in the order they are read: across, then down.
  const order = clues.map((_, i) => i).sort((a, b) => clues[a].dir.localeCompare(clues[b].dir) || clues[a].n - clues[b].n), step = (d: number) => goTo(order[(order.indexOf(active ?? order[0]) + d + order.length) % order.length]);
  const hold = (e: { preventDefault: () => void }) => e.preventDefault(); // the keyboard stays open
  return (
    <div className={'pq-cw' + (full ? ' is-full' : '')} data-cw={id} role={full ? 'dialog' : undefined} aria-label={full ? 'Crossword' : undefined}>
      {full && <PhoneHead back={{ label: 'the task', onClick: shut }} title="Crossword"><span className="pq-cw-done">{[...inGrid.keys()].filter((k) => cells[k] || given?.[k]).length} of {inGrid.size} letters</span></PhoneHead>}
      <span className="pq-cw-head">{num(id)}</span>
      <div className="pq-cw-wrap">
        <div className="pq-cw-grid" style={{ ['--cw-n' as string]: cols, gridTemplateColumns: `repeat(${cols}, var(--cw-cell, 32px))` }}>
          {Array.from({ length: rows * cols }, (_, i) => {
            const r = Math.floor(i / cols);
            const c = i % cols;
            const k = r + ',' + c;
            const g = inGrid.get(k);
            if (!g) return <span key={k} className="pq-cw-black" />;
            const dir = active !== null && g.clues.includes(active) ? clues[active].dir : clues[g.clues[0]].dir;
            return (
              <span key={k} data-point={k} className={'pq-cw-cell' + (active !== null && g.clues.includes(active) ? ' lit' : '') + (!result ? '' : ok(k) ? ' right' : cells[k] ? ' wrong' : ' none')}>
                {g.n && <i className="pq-cw-n">{g.n}</i>}
                {result ? (
                  <b className={ok(k) ? '' : 'pen'}>{cells[k] ?? ''}</b>
                ) : given?.[k] ? (
                  <b className="given" aria-label={`Row ${r + 1}, column ${c + 1}: ${given[k]}`}>{given[k]}</b>
                ) : (
                  <input
                    data-rc={k}
                    value={cells[k] ?? ''}
                    disabled={locked}
                    aria-label={`Row ${r + 1}, column ${c + 1}`}
                    autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint={may ? 'next' : undefined}
                    onFocus={(e) => { setActive((now) => (g.clues.includes(now ?? -1) ? now : g.clues[0])); e.target.select(); if (may) setWide(true); }}
                    onPointerDown={(e) => { was.current = document.activeElement === e.currentTarget; }}
                    onClick={(e) => { e.currentTarget.select(); if (may && was.current && g.clues.length > 1) setActive(g.clues.find((x) => x !== active) ?? active); }}
                    onChange={(e) => {
                      // A letter typed beside the one that is there takes its place, whichever side the cursor was.
                      const typed = plainI(e.target.value).toUpperCase(), old = cells[k] ?? '', ch = old && typed.length > 1 ? typed.replace(old, '').slice(-1) : typed.slice(-1);
                      onChange?.({ ...cells, [k]: ch });
                      if (ch) move(r, c, dir, 1);
                    }}
                    onKeyDown={(e) => {
                      // The letter a crossing word already put there: on to the next square.
                      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && cells[k] && plainI(e.key).toUpperCase() === cells[k]) { e.preventDefault(); move(r, c, dir, 1); }
                      if (e.key === 'Backspace' && !cells[k]) move(r, c, dir, -1);
                      if (may && e.key === 'Enter') { e.preventDefault(); step(1); }
                      if (e.key === 'ArrowRight') move(r, c, 'across', 1);
                      if (e.key === 'ArrowLeft') move(r, c, 'across', -1);
                      if (e.key === 'ArrowDown') move(r, c, 'down', 1);
                      if (e.key === 'ArrowUp') move(r, c, 'down', -1);
                    }}
                  />
                )}
                {result && !ok(k) && !hideAnswers && <em className="pq-cw-fix">{answerCells[k]}</em>}
              </span>
            );
          })}
        </div>
        {result && !hideAnswers && [...inGrid.keys()].some((k) => !ok(k)) && <span className="the-answer is-note">The letters in black are the answers.</span>}
        <div className="pq-cw-clues">
          {(['across', 'down'] as const).map((dir) => {
            const list = clues.map((c, i) => ({ c, i })).filter((x) => x.c.dir === dir).sort((a, b) => a.c.n - b.c.n);
            if (!list.length) return null;
            return (
              <div key={dir}>
                <span className="eyebrow">{dir}</span>
                <ol className="pq-cw-list">
                  {list.map(({ c, i }) => (
                    <li key={i} className={active === i ? 'on' : ''}>
                      <button type="button" onClick={() => (may ? goTo(i) : (setActive(i), document.querySelector<HTMLInputElement>(`[data-cw="${id}"] input[data-rc="${c.row},${c.col}"]`)?.focus()))}>
                        <b>{c.n}</b> {c.clue || '…'} <span className="hint">({c.len})</span>
                      </button>
                    </li>
                  ))}
                </ol>
              </div>
            );
          })}
        </div>
      </div>
      {full && active !== null && <div className="pq-cw-now" role="status">
        <button type="button" className="pho-tool" aria-label="The clue before" onPointerDown={hold} onMouseDown={hold} onClick={() => step(-1)}><UiIcon name="prev" size={22} /></button>
        <span><small>{clues[active].n} {clues[active].dir}</small>{clues[active].clue || '…'} <span className="hint">({clues[active].len})</span></span>
        <button type="button" className="pho-tool" aria-label="The next clue" onPointerDown={hold} onMouseDown={hold} onClick={() => step(1)}><UiIcon name="next" size={22} /></button>
      </div>}
    </div>
  );
}

// Word search: read a clue, then drag across the word in the grid.
function WordSearch({ id, data, value, onChange, result, locked, num, hideAnswers }: Props) {
  const grid: string[] = data.grid ?? [];
  const size: number = data.size ?? 0;
  const clues: { clue: string; len: number }[] = data.clues ?? [];
  const found: string[] = Array.isArray(value) ? value.map(String) : [];
  const [start, setStart] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [at, setAt] = useState(0); // the letter the Tab key goes to; the arrow keys move on from it
  const tapped = useRef(false);
  const box = useRef<HTMLDivElement>(null);
  const done = !!result || !!locked;
  const lineOf = (a: number, b: number): { cells: number[]; key: (back?: boolean) => string } | null => {
    const r1 = Math.floor(a / size), c1 = a % size, r2 = Math.floor(b / size), c2 = b % size;
    const dr = Math.sign(r2 - r1), dc = Math.sign(c2 - c1);
    if (!(dr === 0 || dc === 0 || Math.abs(r2 - r1) === Math.abs(c2 - c1))) return null;
    const n = Math.max(Math.abs(r2 - r1), Math.abs(c2 - c1)) + 1;
    return { cells: Array.from({ length: n }, (_, i) => (r1 + dr * i) * size + c1 + dc * i), key: (back) => (back ? [r2, c2, -dr || 0, -dc || 0, n] : [r1, c1, dr, dc, n]).join(',') };
  };
  const cellsOf = (line: string) => { const [r, c, dr, dc, len] = line.split(',').map(Number); return Array.from({ length: len || 0 }, (_, i) => (r + dr * i) * size + c + dc * i); };
  const lines = wordSearchLines(found);
  const marks = new Set(lines.flatMap(cellsOf));
  const { right, missed } = result ? wordSearchFound(result.k.placed ?? [], found) : { right: new Set<string>(), missed: [] };
  const good = new Set([...right].flatMap(cellsOf));
  const toShow = new Set(hideAnswers ? [] : missed.flatMap((p) => cellsOf(`${p.row},${p.col},${p.dir},${String(p.word).length}`)));
  const finish = (end: number) => {
    if (start === null) return;
    const line = lineOf(start, end);
    setStart(null);
    setHover(null);
    tapped.current = false;
    if (!line || line.cells.length < 2) return;
    // A word may be marked from either end, so both are saved. Marking it again takes it away.
    const both = [line.key(), line.key(true)];
    onChange?.(found.some((f) => both.includes(f)) ? found.filter((f) => !both.includes(f)) : [...found, ...both]);
  };
  // Drag along the word, or tap its first letter and then its last (as in a word snake).
  const down = (i: number) => {
    if (done) return;
    if (start !== null && tapped.current) return finish(i);
    setStart(i);
    setHover(i);
    tapped.current = false;
  };
  const up = (i: number) => {
    if (start === null) return;
    if (i === start) tapped.current = true;
    else finish(i);
  };
  const key = (e: React.KeyboardEvent, i: number) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (done) return;
      keyed(e.currentTarget);
      if (start === null) { setStart(i); setHover(i); tapped.current = true; } else finish(i);
      return;
    }
    if (e.key === 'Escape' && start !== null) { setStart(null); setHover(null); tapped.current = false; return; }
    const r = Math.floor(i / size), c = i % size;
    const to = ({ ArrowRight: [r, c + 1], ArrowLeft: [r, c - 1], ArrowDown: [r + 1, c], ArrowUp: [r - 1, c] } as Record<string, number[]>)[e.key];
    if (!to) return;
    e.preventDefault();
    if (to.some((x) => x < 0 || x >= size)) return;
    const n = to[0] * size + to[1];
    setAt(n);
    if (start !== null) setHover(n);
    box.current?.querySelectorAll<HTMLButtonElement>('.pq-ws-cell')[n]?.focus();
  };
  const path = start !== null && hover !== null ? lineOf(start, hover)?.cells : null;
  return (
    <div className="pq-ws" data-ws={id}>
      <span className="pq-cw-head">
        {num(id)}
        <span className="hint">
          {result ? `${right.size} of ${clues.length} found` : locked ? `${clues.length} to find` : `${lines.length} marked · ${clues.length} to find`}
        </span>
      </span>
      <div className="pq-cw-wrap">
        <div
          ref={box}
          className="pq-ws-grid"
          role="group"
          aria-label="Word search"
          style={{ ['--cw-n' as string]: size, gridTemplateColumns: `repeat(${size}, var(--cw-cell, 30px))` }}
          onPointerLeave={() => !tapped.current && start !== null && (setStart(null), setHover(null))}
        >
          {grid.map((ch, i) => {
            const isMarked = marks.has(i);
            return (
              <button
                key={i}
                type="button"
                className={'pq-ws-cell' + (path?.includes(i) ? ' lit' : '') + (isMarked ? (result ? (good.has(i) || hideAnswers ? ' right' : ' wrong') : ' marked') : '') + (toShow.has(i) && !good.has(i) ? ' missed' : '')}
                disabled={done}
                tabIndex={i === at ? 0 : -1}
                aria-label={`${ch}, row ${Math.floor(i / size) + 1}, column ${(i % size) + 1}`}
                aria-pressed={isMarked || start === i}
                onPointerDown={(e) => { e.preventDefault(); e.currentTarget.releasePointerCapture?.(e.pointerId); setAt(i); down(i); }}
                onPointerEnter={() => start !== null && setHover(i)}
                onPointerUp={() => up(i)}
                onKeyDown={(e) => key(e, i)}
              >
                {ch}
              </button>
            );
          })}
        </div>
        <ol className="pq-cw-list pq-ws-clues">
          {clues.map((c, i) => (
            <li key={i}>
              {c.clue || '…'} <span className="hint">({c.len})</span>
            </li>
          ))}
        </ol>
      </div>
      {[...toShow].some((i) => !good.has(i)) && <BrokenLine>The answers</BrokenLine>}
      {!done && <p className="hint pq-help" role="status">{start !== null ? 'Now tap the last letter of the word.' : `${byTouch() ? 'Slide' : 'Drag'} along a word, or tap its first letter and then its last. Do the same again to remove the mark.`}</p>}
      {found.length > 0 && !done && (
        <button type="button" className="btn link small" onClick={() => onChange?.([])}>
          Clear marks
        </button>
      )}
    </div>
  );
}

// Word snake: tap the first letter of a word, then the last (or drag along it), to draw a ring.
// Tap a ring to take it away.
function Snake({ id, data, value, onChange, result, locked, num, hideAnswers }: Props) {
  const letters: string = data.letters ?? '';
  const clues: { clue: string; len: number }[] = data.clues ?? [];
  const count: number = data.count ?? clues.length;
  const rings: string[] = Array.isArray(value) ? value.map(String) : [];
  const box = useRef<HTMLDivElement>(null);
  const [narrow, setNarrow] = useState(false);
  // On a phone the rows are shorter and the letters bigger.
  useEffect(() => {
    if (!box.current || typeof ResizeObserver === 'undefined') return;
    const seen = new ResizeObserver(([e]) => setNarrow(e.contentRect.width > 0 && e.contentRect.width < 520));
    seen.observe(box.current);
    return () => seen.disconnect();
  }, []);
  const { pts, h, step, rows } = snakePoints(letters.length, narrow);
  const [start, setStart] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [at, setAt] = useState(0); // the letter the Tab key goes to
  const tapped = useRef(false);
  const done = !!result || !!locked;
  const placed: { start: number; word: string }[] = result?.k.placed ?? [];
  const right = new Set(placed.map((p) => `${p.start},${String(p.word).length}`));
  const finish = (end: number) => {
    if (start === null) return;
    const a = Math.min(start, end);
    const n = Math.abs(end - start) + 1;
    setStart(null);
    setHover(null);
    tapped.current = false;
    if (n < 2) return;
    const key = `${a},${n}`;
    onChange?.(rings.includes(key) ? rings.filter((r) => r !== key) : [...rings.filter((r) => { const [s2, n2] = r.split(',').map(Number); return s2 + n2 <= a || s2 >= a + n; }), key]);
  };
  const down = (i: number) => {
    if (done) return;
    if (start !== null && tapped.current) return finish(i);
    setStart(i);
    setHover(i);
    tapped.current = false;
  };
  const up = (i: number) => {
    if (start === null) return;
    if (i === start) tapped.current = true;
    else finish(i);
  };
  const drawing = start !== null && hover !== null ? { s: Math.min(start, hover), n: Math.abs(hover - start) + 1 } : null;
  const ringOf = (s0: number, n: number, cls: string, key: string, remove?: () => void) =>
    snakeRing(pts, s0, n, step).map((d, j) => <path key={key + j} d={d} className={'snk-ring ' + cls} onClick={remove} />);
  const found = rings.filter((r) => right.has(r)).length;
  return (
    <div className="pq-snk" data-snake={id} ref={box}>
      <span className="pq-cw-head">
        {num(id)}
        <span className="hint">{result ? `${found} of ${count} found` : locked ? `${count} to find` : `${rings.length} circled · ${count} to find`}</span>
      </span>
      <svg className="snk" viewBox={`0 0 ${SNAKE_W} ${h}`} style={{ ['--s' as string]: step }} role="group" aria-label={`Word snake: ${letters}`} onPointerLeave={() => !tapped.current && start !== null && (setStart(null), setHover(null))}>
        {snakeBody(pts, rows, step).map((d, j) => <path key={j} className="snk-body" d={d} />)}
        {rings.map((r) => { const [s0, n] = r.split(',').map(Number); return ringOf(s0, n, result ? (right.has(r) || hideAnswers ? 'right' : 'wrong') : 'on', r, done ? undefined : () => onChange?.(rings.filter((x) => x !== r))); })}
        {result && !hideAnswers && placed.filter((p) => !rings.includes(`${p.start},${String(p.word).length}`)).map((p) => ringOf(p.start, String(p.word).length, 'missed', 'm' + p.start))}
        {drawing && ringOf(drawing.s, drawing.n, 'drawing', 'd')}
        {pts[0] && <g className="snk-head" transform={`translate(${pts[0].x - step * 1.3} ${pts[0].y}) rotate(${pts[0].a})`} aria-hidden="true"><ellipse rx={step * 0.62} ry={step * 0.44} /><circle cx={-step * 0.1} cy={-step * 0.18} r={step * 0.08} className="snk-eye" /><path d={`M${-step * 0.62} 0 l${-step * 0.32} 0 m0 0 l${-step * 0.14} ${-step * 0.1} m${step * 0.14} ${step * 0.1} l${-step * 0.14} ${step * 0.1}`} className="snk-tongue" /></g>}
        <g className="snk-l">
          {letters.split('').map((ch, i) => {
            const p = pts[i];
            const lit = drawing && i >= drawing.s && i < drawing.s + drawing.n;
            return (
              <g key={i} className={'snk-ch' + (lit ? ' lit' : '') + (start === i ? ' start' : '')} transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${p.a.toFixed(1)})`}
                onPointerDown={(e) => { e.preventDefault(); (e.target as Element).releasePointerCapture?.(e.pointerId); down(i); }}
                onPointerEnter={() => start !== null && setHover(i)}
                onPointerUp={() => up(i)}
                role="button" tabIndex={done || i !== at ? -1 : 0} aria-label={`Letter ${i + 1}: ${ch}`}
                onFocus={() => setAt(i)} onKeyDown={(e) => {
                  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
                  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); keyed(e.currentTarget); if (start === null) { setStart(i); setHover(i); tapped.current = true; } else finish(i); }
                  else if (e.key === 'Escape' && start !== null) { e.stopPropagation(); setStart(null); setHover(null); tapped.current = false; }
                  else if (step) { e.preventDefault(); const to = Math.max(0, Math.min(letters.length - 1, i + step)); if (start !== null) setHover(to); (e.currentTarget.parentElement?.children[to] as SVGGElement | undefined)?.focus(); }
                }}>
                <circle r={step * 0.5} className="snk-hit" />
                <text y={step * 0.27}>{ch}</text>
              </g>
            );
          })}
        </g>
      </svg>
      {clues.length > 0 && (
        <ol className="pq-cw-list pq-snk-clues">
          {clues.map((c, i) => <li key={i}>{c.clue || '…'} <span className="hint">({c.len})</span></li>)}
        </ol>
      )}
      {!done && start !== null && <span className="hint" role="status">Now tap the last letter of the word.</span>}
    </div>
  );
}
