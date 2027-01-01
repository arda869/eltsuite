import type { JSONContent } from '@tiptap/react';

const MADE = ['id', 'kind', 'title', 'instructions', 'content', 'order', 'hidden', 'locked', 'starter', 'interactionBy', 'createdAt', 'updatedAt'];
/** Task 1 of a blank lesson, as the editor puts it there (LessonEditor), with nothing written or set in it. */
export const untouchedStart = (t: Record<string, unknown>) => !!t.starter && t.kind !== 'section' && !t.title && !t.instructions && !t.hidden && Object.keys(t).every((k) => MADE.includes(k))
  && ((t.content as JSONContent | null)?.content ?? []).every((n) => n.type === 'paragraph' && !n.content?.length);
