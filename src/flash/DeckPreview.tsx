import { useState } from 'react';
import { onBackdrop } from '../lib/ask';
import { UiIcon } from '../components/UiIcon';
import type { Deck } from './deck';
import { wayLabel, type DeckUse } from './deck';
import { CueLine, IpaLine, MarksOf, Words } from './CardText';
import { listening, play, previewOf, useVoice } from './study';

// After a set is copied into a lesson or a class, the teacher can see exactly what learners get from
// each card in each way they chose: the prompt, what they hear and the answer (with what else counts).
// The preview is worked out by the same rules the study modes use (src/flash/sides.ts).

const TYPED = new Set(['learn', 'write', 'test', 'spell']);

export function ListenNote({ deck }: { deck: Deck }) {
  const voice = useVoice();
  const h = listening(deck.cfg, deck.cards, voice);
  const n = deck.cards.length;
  if (h.recorded === n) return <>Every card has a recording.</>;
  if (!h.on) return <>Off here: {h.why?.replace(/^./, (c) => c.toLowerCase())}</>;
  return voice
    ? <>{h.recorded ? `${h.recorded} of ${n} cards have a recording. ` : ''}A voice on the learner’s device reads the {h.recorded ? 'others' : 'cards'}. On a device with no English voice, {h.recorded ? 'only the cards with a recording are used' : 'this is off'}.</>
    : <>This device has no English voice, so only the {h.recorded === 1 ? 'card' : `${h.recorded} cards`} with a recording can be heard here.</>;
}

export function DeckPreview({ deck, use, onClose }: { deck: Deck; use: DeckUse; onClose: () => void }) {
  const voice = useVoice();
  const [i, setI] = useState(0);
  const card = deck.cards[i];
  if (!card) return null;
  return (
    <div className="scrim" {...onBackdrop(onClose)}>
      <div className="dialog deck-preview" role="dialog" aria-modal="true" aria-labelledby="deck-preview-h" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
        <h2 id="deck-preview-h">What learners get</h2>
        <p className="hint">Card by card, in each way you chose. {use.ask === 'front' ? 'Learners answer with the front.' : 'Learners answer with the back.'}</p>
        <div className="deck-preview-nav">
          <button type="button" className="btn small-btn" disabled={i === 0} onClick={() => setI(i - 1)} aria-label="Previous card"><UiIcon name="prev" size={14} /></button>
          <span>Card {i + 1} of {deck.cards.length}</span>
          <button type="button" className="btn small-btn" disabled={i + 1 >= deck.cards.length} onClick={() => setI(i + 1)} aria-label="Next card"><UiIcon name="next" size={14} /></button>
        </div>
        <MarksOf cfg={deck.cfg} cards={deck.cards}>
          <ul className="deck-preview-l">
            {use.ways.map((w) => {
              const p = previewOf(deck.cfg, card, w, use.ask, voice);
              return (
                <li key={w} className={'deck-preview-w' + (p.skipped ? ' off' : '')}>
                  <strong>{wayLabel(w)}</strong>
                  {p.skipped ? <span className="hint">Left out: {p.skipped}</span> : (
                    <dl>
                      <dt>{w === 'spell' ? 'They see' : 'Prompt'}</dt>
                      <dd>
                        {p.pic && <img src={p.pic} alt="" className="deck-preview-pic" />}
                        {p.prompt ? <Words t={p.prompt} doc={p.promptDoc} /> : !p.cue && !p.pic && <span className="hint">Nothing but the sound</span>}
                        {p.ipa && <> <IpaLine ipa={p.ipa} /></>}
                        {p.cue && <CueLine cue={p.cue} />}
                      </dd>
                      <dt>They hear</dt>
                      <dd>
                        {p.hear.how === 'recording' ? `The card’s recording${w === 'spell' ? '' : ', when they press Listen'}` : p.hear.how === 'voice' ? <>A voice on their device reads “{p.hear.text}”{w === 'spell' ? '' : ', when they press Listen'}</> : w === 'spell' ? p.hear.why : 'Nothing on this device: it has no English voice.'}
                        {p.hear.how === 'voice' && <button type="button" className="btn link small" onClick={() => play({ text: p.hear.text }, 'en-GB')}>Listen</button>}
                      </dd>
                      <dt>{TYPED.has(w) ? 'Answer' : 'Other side'}</dt>
                      <dd><b><Words t={p.answer} /></b>{p.also.length > 0 && <span className="hint"> · Also right: {p.also.join(', ')}</span>}</dd>
                    </dl>
                  )}
                </li>
              );
            })}
          </ul>
        </MarksOf>
        <div className="dialog-actions"><button type="button" className="btn primary" onClick={onClose}>Done</button></div>
      </div>
    </div>
  );
}
