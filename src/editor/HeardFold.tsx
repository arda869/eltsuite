import { useState } from 'react';
import { NSelect } from '../components/Select';
import { isQuestion, splitKey } from '../lib/questions';
import { clock, heardOf, inside, placeKey, soundsIn } from '../lib/recordingPart';
import { tr } from '../lib/terms';
import { PartPick } from '../media/PartPick';
import { PFold } from './ElementPanel';
import type { ElementProps } from './elementKinds';

// The settings of a question in a task with a recording: where its answer is said. It is kept in the answer key.

export function HeardFold({ node, editor, space, update }: ElementProps) {
  const json = node.toJSON();
  if (!isQuestion(json)) return null;
  const sounds = soundsIn(editor.getJSON());
  if (!sounds.length || !splitKey({ type: 'doc', content: [json] }).key[json.attrs.id]) return null;
  return <Fold sounds={sounds} heard={node.attrs.heard} space={space} update={update} />;
}
function Fold({ sounds, heard, space, update }: { sounds: ReturnType<typeof soundsIn>; heard: unknown; space: string; update: (a: Record<string, unknown>) => void }) {
  const [asked, setAsked] = useState(''), key = (s: (typeof sounds)[number]) => placeKey(s.media, s.part);
  // Linked to a recording, or a part, that is no longer in the task: it is as if it were not linked.
  const at = heardOf(heard), its = at ? sounds.find((s) => s.media === at.media && inside(at, s.part)) : undefined, on = its ?? sounds.find((s) => key(s) === asked) ?? sounds[0];
  return (
    <PFold title="Where the answer is" name="heard" now={at && its ? `${clock(at.a)}–${clock(at.b)}` : 'Not linked'}>
      {sounds.length > 1 && <label className="el-field"><span className="el-label">Recording</span><NSelect value={key(on)} onChange={(e) => { setAsked(e.target.value); if (its) update({ heard: null }); }}>{sounds.map((s, i) => <option key={key(s)} value={key(s)}>{s.title || `Recording ${i + 1}`}{s.part ? ` (${clock(s.part.a)}–${clock(s.part.b)})` : ''}</option>)}</NSelect></label>}
      <PartPick key={key(on)} space={space} media={on.media} limit={on.part} at={its ? at : null} set={(x) => update({ heard: x && { media: on.media, ...x } })} none={tr('Choose the part with the answer. Learners can hear the part again after they check.')} clear="Remove" />
    </PFold>
  );
}
