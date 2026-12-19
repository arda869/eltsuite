import type { AnyExtension } from '@tiptap/core';

// What the task instruction needs to hold pictures: the picture node and how to save a pasted one.
// The lesson editor passes it in, so the small instruction field never loads the picture tools itself.
export type InstrPictures = { node: AnyExtension; upload: (classId: string, file: File) => Promise<string> };
