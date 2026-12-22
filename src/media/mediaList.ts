import { useEffect, useMemo, useState } from 'react';
import type { ArchiveItem } from '../lib/archive';
import type { SharedDoc } from '../lib/sharedDocs';
import { classScriptText, needsClassScript } from '../lib/classScripts';
import { duration, type VideoProject } from '../video/model';
import { watchProjects, type SavedProject } from '../video/library';

// What Media Editor's list says about a recording, a finished video and a video being made.

export type Show = 'all' | 'audio' | 'video';
export const SHOWS: { k: Show; label: string; param: string }[] = [
  { k: 'all', label: 'All', param: '' },
  { k: 'audio', label: 'Recordings', param: 'recordings' },
  { k: 'video', label: 'Videos', param: 'videos' },
];
const KEPT = 'll.mediaShow';
// The address decides (/media?show=videos); without one, what was chosen last on this computer.
export const showNow = (param: string | null): Show => {
  const kept = () => { try { return localStorage.getItem(KEPT); } catch { return null; } };
  return SHOWS.find((s) => s.param === (param ?? kept() ?? ''))?.k ?? 'all';
};
export const keepShow = (k: Show) => { try { localStorage.setItem(KEPT, SHOWS.find((s) => s.k === k)!.param); } catch { /* fine */ } };

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const listed = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

// A recording's or finished video's one line: its script, and whose voices are in it.
export function lineOf(item: Pick<ArchiveItem, 'script' | 'link' | 'kind'>) {
  if (item.link) return 'A link';
  const lines = (item.script ?? []).filter((l) => l.text?.trim());
  if (!lines.length) return item.kind === 'audio' ? 'No script yet' : '';
  const voices = [...new Set(lines.map((l) => l.who?.trim()).filter((w): w is string => !!w))];
  return !voices.length ? 'With a script' : voices.length > 3 ? `Script with ${voices.length} voices` : `Script with ${listed(voices)}`;
}
export function projectLine(p: VideoProject) {
  const used = (p.tracks ?? []).filter((t) => t.clips?.length), clips = used.reduce((n, t) => n + t.clips.length, 0);
  return clips ? `${plural(clips, 'clip')} on ${plural(used.length, 'track')}` : 'Nothing on its tracks yet';
}
export const projectWords = (p: VideoProject) => (p.tracks ?? []).flatMap((t) => t.clips ?? []).map((c) => [c.text, c.name].filter(Boolean).join(' ')).join('\n');
export const projectLength = (p: VideoProject) => { try { const n = duration(p); return Number.isFinite(n) ? n : 0; } catch { return 0; } };

// A sound or video file someone uploaded to a shared folder.
export const fileMedia = (d: SharedDoc): 'audio' | 'video' | null => {
  if (d.kind !== 'file' || !d.file) return null;
  const t = d.file.type ?? '', n = d.file.name ?? '';
  return t.startsWith('audio/') || /\.(mp3|m4a|wav|ogg|aac|opus)$/i.test(n) ? 'audio' : t.startsWith('video/') || /\.(mp4|m4v|mov|webm)$/i.test(n) ? 'video' : null;
};

export function useVideoProjects(uid?: string | null) {
  const [list, setList] = useState<SavedProject[] | null>(null);
  useEffect(() => { if (uid) return watchProjects(uid, setList); }, [uid]);
  return list;
}

// While a search is on, the words of the recordings whose script is kept with their class.
export function useClassScripts(items: ArchiveItem[] | null, active: boolean) {
  const [words, setWords] = useState<Record<string, string>>({});
  const missing = useMemo(() => (active ? (items ?? []).filter(needsClassScript) : []), [items, active]);
  useEffect(() => {
    let on = true;
    for (const a of missing) void classScriptText(a).then((t) => on && t && setWords((w) => ({ ...w, [a.id]: t })), () => {});
    return () => void (on = false);
  }, [missing]);
  return words;
}
