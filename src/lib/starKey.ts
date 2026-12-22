// What a starred thing is kept under in a teacher's stars (stars.ts): { [key]: when } on their profile.
// A key is part of a Firestore field name, so it can't hold “/”, “~”, “*”, “[” or “]”: a star with one
// of those is refused before it is saved.

/** A lesson in a class: the class and the lesson, joined with “:”, never the lesson's path. */
export const lessonStar = (classId: string, itemId: string) => `l:${classId}:${itemId}`;
