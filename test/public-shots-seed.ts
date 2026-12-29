// The fictional class and lesson behind the public pages' screenshots (test/public-shots.mjs):
// B1 adults, "Expressing opinions", with a two-speaker recording that keeps its tracks.
import { collection, doc, getDocs, updateDoc } from 'firebase/firestore';
import { db } from '../src/lib/firebase';
import { createClass, getClass } from '../src/lib/classes';
import { addLearners } from '../src/lib/learners';
import { createLessonFromImport } from '../src/lib/transfer';
import { saveSound, type ScriptLine } from '../src/lib/archive';
import { saveTracks } from '../src/media/trackStore';
import type { Project } from '../src/lib/mix';
import { DIALOGUE, LEARNERS } from './landing-seed';
import { LESSON } from './public-shots-lesson.js';

function wav(pcm: Float32Array, rate: number) {
  const bytes = new DataView(new ArrayBuffer(44 + pcm.length * 2));
  const str = (o: number, s: string) => [...s].forEach((c, i) => bytes.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); bytes.setUint32(4, 36 + pcm.length * 2, true); str(8, 'WAVEfmt '); bytes.setUint32(16, 16, true); bytes.setUint16(20, 1, true); bytes.setUint16(22, 1, true);
  bytes.setUint32(24, rate, true); bytes.setUint32(28, rate * 2, true); bytes.setUint16(32, 2, true); bytes.setUint16(34, 16, true); str(36, 'data'); bytes.setUint32(40, pcm.length * 2, true);
  pcm.forEach((v, i) => bytes.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 0x7fff, true));
  return new Blob([bytes], { type: 'audio/wav' });
}

// Flo and Dan's lines, each on its speaker's own track, saved the way the Recording editor saves.
async function recording(classId: string) {
  const ctx = new OfflineAudioContext(1, 1, 22050);
  const parts = await Promise.all(DIALOGUE.map(async (_, i) => ctx.decodeAudioData(await (await fetch(`/test/fixtures/landing/line${i + 1}.wav`)).arrayBuffer())));
  const rate = parts[0].sampleRate, gap = 0.45;
  const sources: Record<string, Float32Array> = {}, names: Record<string, string> = {};
  const tracks: Project['tracks'] = ['Flo', 'Dan'].map((name, i) => ({ id: 'voice' + i, name, kind: 'voice', clips: [], gain: 1, mute: false, solo: false, noise: 1, echo: 0 }));
  const lines: Project['lines'] = [], script: ScriptLine[] = [];
  let at = gap;
  parts.forEach((p, i) => {
    const [who, text] = DIALOGUE[i], id = 'line' + (i + 1), len = p.length / rate, track = tracks[who === 'Flo' ? 0 : 1];
    sources[id] = p.getChannelData(0).slice(); names[id] = who;
    track.clips.push({ id: 'clip' + i, src: id, a: 0, b: len, at, gain: 1, fx: '', fadeIn: 0.02, fadeOut: 0.05 });
    lines.push({ id: 'l' + i, text, who, a: at, b: at + len, track: track.id });
    script.push({ t: +at.toFixed(2), e: +(at + len).toFixed(2), text, who });
    at += len + gap;
  });
  const project: Project = { tracks, lines, gain: 1, loud: true };
  const mix = new Float32Array(Math.ceil(at * rate));
  tracks.forEach((t) => t.clips.forEach((c) => mix.set(sources[c.src], Math.round(c.at * rate))));
  const saved = await saveTracks(classId, project, sources, names, rate, new Map());
  return (await saveSound(classId, wav(mix, rate), { title: 'Two neighbours decide', script, duration: at, project: saved })).mediaId;
}

export async function seedPublicShots(teacherId = 'teacher1') {
  const classId = await createClass(teacherId, { name: 'B1 Adults', level: 'B1', ages: 'adults', themeColor: 'flame' });
  const c = await getClass(classId);
  if (!c) throw Error('class missing');
  await addLearners(c, LEARNERS);
  const itemId = await createLessonFromImport(classId, null, LESSON.title, LESSON.tasks);
  await updateDoc(doc(db, 'classes', classId, 'items', itemId), { hidden: false });
  const tasks = (await getDocs(collection(db, 'classes', classId, 'items', itemId, 'tasks'))).docs.map((d) => ({ id: d.id, order: d.data().order as number })).sort((a, b) => a.order - b.order);
  const mediaId = await recording(classId);
  return { classId, itemId, taskIds: tasks.map((t) => t.id), mediaId };
}
