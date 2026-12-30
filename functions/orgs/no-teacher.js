// A class of an organisation that nobody teaches: its last teacher left, and there was no other to take it. This stands
// where the teacher's account would be (`teacherId`), so the class, its lessons and its learners' work go on as they are.
// No account has this id. The organisation's admins see the class and give it a teacher (leave-core.js).
export const NO_TEACHER = 'no-teacher';
export const hasTeacher = (c) => !!c?.teacherId && c.teacherId !== NO_TEACHER;
