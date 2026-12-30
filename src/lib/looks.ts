import type { DocKind } from './sharedDocs';

// What kind of file each one in a list is, so that it opens with its own icon before it has been read. It is on its own
// because the first page of all needs it, and the files themselves come with the pages that list them.
export const looksOf = new Map<string, { kind: DocKind; sub?: string }>();
