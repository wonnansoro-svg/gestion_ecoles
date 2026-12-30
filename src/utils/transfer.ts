import { Grade, SchoolClass, Student, Subject, Transfer } from '../types';
import { newId, studentName } from './roles';
import { normalizeSearchText } from './studentSearch';

/**
 * Moves a student to another class. Grades follow into the subject of the same name;
 * those without a counterpart stay in the former class and are reported.
 */
export function planTransfer(
  student: Student,
  from: SchoolClass | undefined,
  to: SchoolClass,
  subjects: Subject[],
  grades: Grade[],
  info: { date: string; reason: string; byName: string }
): { student: Student; grades: Grade[]; transfer: Transfer; lostSubjects: string[] } {
  const target = new Map(subjects.filter((s) => s.classId === to.id).map((s) => [normalizeSearchText(s.name), s]));
  const nameOf = new Map(subjects.map((s) => [s.id, s.name]));
  const moved: Grade[] = [];
  const lost = new Set<string>();
  for (const g of grades) {
    if (g.studentId !== student.id || g.classId !== student.classId) continue;
    const name = nameOf.get(g.subjectId) ?? g.subjectName ?? '';
    const match = target.get(normalizeSearchText(name));
    if (!match) {
      if (name) lost.add(name);
      continue;
    }
    moved.push({
      ...g,
      classId: to.id,
      subjectId: match.id,
      subjectName: match.name,
      coefficient: match.coefficient,
      // Kept as one assessment, so that the next ones add to it instead of replacing it.
      details: (g.details?.length ? g.details : [{ label: `Moyenne ${from?.name ?? ''}`.trim(), score: g.score, scale: g.scale, weight: 1 }]).map((d) => ({ ...d, carried: true })),
    });
  }
  return {
    student: { ...student, classId: to.id, className: to.name, teacherName: to.teacherName },
    grades: moved,
    lostSubjects: [...lost],
    transfer: {
      id: newId('trf'),
      ownerId: student.ownerId,
      schoolId: student.schoolId,
      studentId: student.id,
      studentName: studentName(student),
      fromClassId: student.classId,
      fromClassName: from?.name ?? '',
      toClassId: to.id,
      toClassName: to.name,
      ...info,
    },
  };
}
