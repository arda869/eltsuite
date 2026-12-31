import { useState } from 'react';
import type { ClassDoc } from '../lib/classes';
import { copyText } from '../lib/copyText';
import { HOW_LEARNERS_JOIN, NAMES_FIRST } from '../lib/joining';
import { classJoinLink, learnOrigin } from '../lib/site';
import { tr } from '../lib/terms';
import { sentLink } from '../start/steps';
import { ShareOut } from './ShareOut';
import { UiIcon } from './UiIcon';
import { Window } from './Window';

// How learners get in: the class code, the link with the code in it, and the QR code for the board.
// Only names on the class list can sign in, so with no names yet it says that first.
export function InviteLearnersWindow({ c, learners, onAdd, onQr, onClose }: { c: ClassDoc; learners: number; onAdd?: () => void; onQr: () => void; onClose: () => void }) {
  const [done, setDone] = useState<'' | 'code' | 'link'>('');
  const [error, setError] = useState('');
  const copy = (what: 'code' | 'link') => void copyText(what === 'code' ? c.classCode : classJoinLink(c.classCode)).then(
    () => (setDone(what), sentLink(c), setError(''), window.setTimeout(() => setDone(''), 1800)),
    () => setError(`We couldn’t copy it. Your class code is ${c.classCode}.`),
  );
  return (
    <Window size="sm" title={tr('Invite learners')} onClose={onClose} className="invite-window" note={error || undefined}>
      <div className={'inv-first' + (learners ? '' : ' none')} role="note">
        <p>{learners ? tr(HOW_LEARNERS_JOIN) : tr(`${NAMES_FIRST}. ${HOW_LEARNERS_JOIN}`)}</p>
        {onAdd && <button type="button" className={'btn' + (learners ? '' : ' primary')} onClick={onAdd}>{tr(learners ? 'Add more learners' : 'Add learners')}</button>}
      </div>
      <div className="inv-code">
        <span className="inv-label">Class code</span>
        <strong>{c.classCode}</strong>
        <button type="button" className="btn" onClick={() => copy('code')}>{done === 'code' ? 'Copied' : 'Copy'}</button>
      </div>
      <div className="inv-ways">
        <button type="button" className="btn" onClick={() => copy('link')} data-tip={`It opens ${learnOrigin().replace(/^https?:\/\//, '')} with the code filled in`}><UiIcon name="link" size={16} /> {done === 'link' ? 'Copied' : 'Copy the link'}</button>
        <ShareOut link={classJoinLink(c.classCode)} title={c.name} onSaid={(say) => (setError(say), sentLink(c))} />
        <button type="button" className="btn" onClick={() => (sentLink(c), onQr())}><UiIcon name="viewGrid" size={16} /> Show the QR code</button>
      </div>
      <span className="sr-only" role="status">{done === 'code' ? 'Class code copied' : done === 'link' ? 'Link copied' : ''}</span>
    </Window>
  );
}
