export const UNDO_MS: number;
export type CommentPlace = { kind: 'doc'; key: string } | { kind: 'file'; id: string } | { kind: 'video'; classId: string; key: string } | { kind: 'class'; classId: string };
export type CommentAnswer = { status: 'ok' | 'gone' | 'refused'; kept?: string };
type About = { by: string; at: number; place: CommentPlace; id: string; reply?: string };
export type CommentStore = {
  read: (path: string) => Promise<any>; live: (path: string) => Promise<any>;
  take: (col: string, id: string, answers: boolean, about: About) => Promise<CommentAnswer>; put: (kept: string, col: string, parent?: string) => Promise<CommentAnswer>;
  takeLive: (path: string, about: About, may: (c: { by?: string }) => boolean) => Promise<CommentAnswer>; putLive: (kept: string, path: string, reply?: string) => Promise<CommentAnswer>;
};
export function deletedComments(store: CommentStore, options?: { now?: () => number }): (uid: string, data: unknown) => Promise<CommentAnswer>;
