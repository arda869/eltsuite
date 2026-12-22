import { askText } from './ask';
import { addFolder } from './archive';

// New folder, asked the same way wherever it is made: a box with a name ready and selected. Enter or
// Make folder makes one; Escape or Cancel makes nothing. Folders are paths (“Unit 2/Reading”), so a name
// has no slash.
const pathIn = (inside: string, name: string) => (inside ? `${inside}/${name}` : name);

export async function askFolderName(taken: (name: string) => boolean = () => false): Promise<string | null> {
  let ready = 'New folder';
  for (let k = 2; taken(ready); k++) ready = `New folder ${k}`;
  const name = await askText('Name the new folder', ready, {
    ok: 'Make folder',
    check: (v) => {
      const n = v.trim();
      if (!n) return 'Type a name for the folder.';
      if (n.includes('/') || n === '.' || n === '..') return 'Use a name without a slash.';
      return taken(n) ? 'A folder with that name is already here. Try another name.' : '';
    },
  });
  return name === null ? null : name.trim();
}

// In My Files: asks, makes it and gives back its path; null when nothing was made. Throws if saving failed.
export async function makeFolder(uid: string, all: string[], inside = ''): Promise<string | null> {
  const here = new Set(all.map((f) => f.toLocaleLowerCase()));
  const name = await askFolderName((n) => here.has(pathIn(inside, n).toLocaleLowerCase()));
  if (name === null) return null;
  await addFolder(uid, pathIn(inside, name));
  return pathIn(inside, name);
}
