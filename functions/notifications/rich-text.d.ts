type Doc = import('@tiptap/core').JSONContent;
export function block(n: Doc): string;
export function cleanNotes(doc: unknown): Doc | null;
export function notesText(doc?: Doc | null): string;
export function notesDoc(s: { notesDoc?: Doc | null; notes?: string } | null | undefined): Doc | null;
