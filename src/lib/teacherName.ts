// What a teacher is called where others see them. Somebody who hasn't added a name yet is “Your teacher” to their
// learners. Never their email address, or a part of it.

export const YOUR_TEACHER = 'Your teacher';
type Named = { displayName?: string | null } | null | undefined;

/** The teacher's own name, or “Your teacher”. */
export const teacherSaid = (user: Named, profile?: Named) => user?.displayName?.trim() || profile?.displayName?.trim() || YOUR_TEACHER;
/** The first name, for a small place: “Your teacher” stays whole. */
export const firstSaid = (name: string | null | undefined) => (!name?.trim() || name.trim() === YOUR_TEACHER ? YOUR_TEACHER : name.trim().split(/\s+/)[0]);
