import { itemFile, type ArchiveItem } from './archive';
import type { OutFile } from './folderExport';
import type { SharedDoc } from './sharedDocs';

// A copy of something, to attach to an email: the same files its own Download makes.

export type Copy = { k: string; label: string; /** It can have an answer key at the end. */ key?: boolean; make: (key: boolean) => Promise<OutFile[]> };
const from = () => import('./folderExport');

export const copiesOfLesson = (classId: string, itemId: string, title: string): Copy[] => [
  { k: 'pdf', label: 'A PDF copy', key: true, make: async (key) => (await from()).lessonPdf(classId, itemId, key) },
  ...(classId.startsWith('file:') ? [] : [{ k: 'word', label: 'A Word copy', key: true, make: async (key: boolean) => (await from()).classLessonFiles({ classId, itemId, title }, key) }]),
];
export function copiesOfDoc(d: SharedDoc): Copy[] {
  const whole = (label: string, key = false): Copy[] => [{ k: 'copy', label, key, make: async (k) => (await from()).sharedDocFiles(d, k) }];
  switch (d.kind) {
    case 'doc': return [
      { k: 'pdf', label: 'A PDF copy', make: async () => [{ name: `${d.title}.pdf`, data: await (await from()).documentPdf(d, () => {}) }] },
      { k: 'word', label: 'A Word copy', make: async () => (await from()).documentWord(d) },
    ];
    case 'lesson': return [...copiesOfLesson('file:' + d.id, d.id, d.title), ...whole('A Word copy', true)];
    case 'pdf': return whole('A copy of the PDF');
    case 'flash': return whole('An Excel copy');
    case 'minigame': return whole('The words, as a table');
    case 'survey': return whole('The questions, as a table');
    case 'map': case 'chart': return whole('A picture');
    case 'pd': return whole('A Word copy');
    case 'talk': case 'write': case 'say': return whole('A Word copy', true);
    case 'file': return whole('A copy of the file');
    default: return [];
  }
}
export const copiesOfMedia = (a: ArchiveItem): Copy[] => (a.link || !a.home ? [] : [{
  k: 'copy', label: a.kind === 'image' ? 'The picture' : a.kind === 'video' ? 'The video' : 'The recording',
  make: async () => {
    const f = await itemFile(a);
    if (!f) throw new Error('no file');
    const data = new Uint8Array(await (await fetch(f.url)).arrayBuffer());
    // A picture is named after what it really is: the file itself says.
    const is = data[0] === 0x89 ? 'png' : data[0] === 0x47 ? 'gif' : data[0] === 0x52 ? 'webp' : data[0] === 0xff ? 'jpg' : '';
    return [{ name: a.kind === 'image' && is ? f.name.replace(/\.\w+$/, '.' + is) : f.name, data }];
  },
}]);
