// What a teacher can say they want to do first (`teacherGoal` on the profile).
export const TEACHER_PATHS = [
  { id: 'lesson' },
  { id: 'materials' },
  { id: 'live' },
  { id: 'audio' },
  { id: 'study' },
  { id: 'team' },
] as const;
export type TeacherPathId = typeof TEACHER_PATHS[number]['id'];
