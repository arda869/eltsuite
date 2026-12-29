import { useState } from 'react';
import { NSelect } from '../components/Select';
import { isQuestion, splitKey } from '../lib/questions';
import { clock, heardOf, soundsIn } from '../lib/recordingPart';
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
  const at = heardOf(node.attrs.heard), here = at && sounds.some((s) => s.media === at.media) ? at : null, media = here?.media ?? sounds[0].media;
  return <Fold {...{ sounds, media, here, space, update }} />;
}
function Fold({ sounds, media: first, here, space, update }: { sounds: { media: string; title: string }[]; media: string; here: ReturnType<typeof heardOf>; space: string; update: (a: Record<string, unknown>) => void }) {
  const [asked, setAsked] = useState(''), media = here?.media ?? (sounds.some((s) => s.media === asked) ? asked : first);
  return (
    <PFold title="Where the answer is" name="heard" now={here ? `${clock(here.a)}–${clock(here.b)}` : 'Not linked'}>
      {sounds.length > 1 && <label className="el-field"><span className="el-label">Recording</span><NSelect value={media} onChange={(e) => { setAsked(e.target.value); if (here) update({ heard: null }); }}>{sounds.map((s, i) => <option key={s.media} value={s.media}>{s.title || `Recording ${i + 1}`}</option>)}</NSelect></label>}
      <PartPick key={media} space={space} media={media} at={here} set={(x) => update({ heard: x && { media, ...x } })} none={tr('Choose the part with the answer. Learners can hear the part again after they check.')} clear="Remove" />
      {here && <p className="el-hint">{tr('Learners can hear this part again after they check. They don’t see it before.')}</p>}
    </PFold>
  );
}
