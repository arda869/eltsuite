import { ChoiceWindow, type Choice } from '../components/ChoiceWindow';
import { APP_COLOURS } from '../components/suiteIcons';

// + New in Media Editor asks one thing: a recording or a video? Recording together sits under them, as it
// makes a recording too.
export type NewKind = 'recording' | 'video' | 'together';

const CHOICES: Choice<NewKind>[] = [
  { k: 'recording', name: 'A recording', about: 'A recording with a script for listening and speaking. Learners can read along and loop a line.', icon: 'audio' },
  { k: 'video', name: 'A video', about: 'Pictures, video, sound and captions. Make a video for your lessons, or download it.', icon: 'video' },
  { k: 'together', name: 'Record together', about: 'Invite colleagues to a call. Each of you records your own voice.', icon: 'colleagues', row: true },
];

export const NewMedia = ({ onPick, onClose }: { onPick: (k: NewKind) => void; onClose: () => void }) => (
  <ChoiceWindow title="A recording or a video?" sub="Both are saved in My Files, and you can use either in a lesson." colour={APP_COLOURS.media} choices={CHOICES} onPick={onPick} onClose={onClose} />
);
