import { useId, useMemo } from 'react';
import { MediaPlayer, type ScriptMode } from '../media/Player';
import type { Manifest, PausePoint, ScriptLine } from '../lib/archive';

type Props = { src: string; video?: boolean; title?: string; duration?: number; script?: ScriptLine[]; scriptMode?: ScriptMode; inline?: boolean; size?: string; mute?: string[]; pauses?: PausePoint[] };

// The player of the lesson itself, with a recording that is in the file.
export function OfflineMedia({ src, video, title, duration = 0, script = [], scriptMode = 'karaoke', inline = false, size = 'm', mute = [], pauses }: Props) {
  const id = useId();
  const manifest = useMemo<Manifest>(() => ({ kind: 'link', url: src, size: 0, video, title, duration, script, pauses }), [src, video, title, duration, script, pauses]);
  const player = <MediaPlayer classId="" mediaId={id} manifest={manifest} title={title} scriptMode={script.length ? scriptMode : 'none'} teaching inline={inline} mute={mute} pauses={{}} />;
  return inline ? <span className={'inline-media im-' + size}>{player}</span> : <div className="task-media">{player}</div>;
}
