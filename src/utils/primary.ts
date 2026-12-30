import { useEffect, useState } from 'react';
import { Grade, GradeScale, SchoolClass, Student, Subject, Term } from '../types';

/** Level value that marks a class as a primary-school class. */
export const PRIMARY_LEVEL = 'Primaire';

export const PRIMARY_COURSES = ['CP1', 'CP2', 'CE1', 'CE2', 'CM1', 'CM2'] as const;

/** Subjects of the official primary roster (Côte d'Ivoire model), in column order. */
export const DEFAULT_PRIMARY_SUBJECTS = ['COPIE', 'ORTH', 'EXP ECRIT', 'COMP', 'DICT', 'EDHC', 'MATH', 'DESS'];

export function isPrimaryClass(c: SchoolClass | undefined): boolean {
  return !!c && c.level.trim().toLowerCase() === PRIMARY_LEVEL.toLowerCase();
}

/** Scale of a primary subject when the course gives no rule (CP1, CP2, unknown course). */
export const DEFAULT_PRIMARY_SCALE: GradeScale = 20;

/** Courses whose grades are out of 50, except the dictation which stays out of 20. */
const COURSES_ON_50 = ['CE1', 'CE2', 'CM1', 'CM2'];

/** Course (CP1 … CM2) found in a class name such as "CE1", "CM2 A" or "CE 2"; null when none. */
export function primaryCourseOf(name: string): string | null {
  const m = name.toUpperCase().match(/\b(CP|CE|CM)\s*-?\s*([12])\b/);
  return m ? `${m[1]}${m[2]}` : null;
}

/** True for the dictation subject: "DICT", "Dictée", "DICTEE" … */
export function isDictationSubject(name: string): boolean {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toUpperCase()
    .startsWith('DICT');
}

/**
 * Scale of a subject for a primary course: CE1, CE2, CM1, CM2 → /50, except dictation /20.
 * Other courses keep `fallback` (the subject's stored scale, /20 by default).
 */
export function primaryScaleFor(
  course: string | null,
  subjectName: string,
  fallback: GradeScale = DEFAULT_PRIMARY_SCALE
): GradeScale {
  if (course && COURSES_ON_50.includes(course)) return isDictationSubject(subjectName) ? 20 : 50;
  return fallback;
}

/** Scale of a subject of a primary class, from the course written in the class name. */
export function primarySubjectScale(c: SchoolClass | undefined, subject: Subject): GradeScale {
  if (subject.customScale && subject.scale > 0) return subject.scale;
  return primaryScaleFor(c ? primaryCourseOf(c.name) : null, subject.name, subject.scale || DEFAULT_PRIMARY_SCALE);
}

/** Default pass mark: an average of 5 (averages are usually out of 10 in primary school). */
export const DEFAULT_PASS_MARK = 5;

/** Suggested divisor when none was entered: the sum of the subject coefficients. */
export function defaultDivisor(subjects: Subject[]): number {
  return Number(subjects.reduce((acc, s) => acc + (s.coefficient || 1), 0).toFixed(2));
}

export interface PrimaryRow {
  student: Student;
  /** One entry per subject, in subject order; null when no grade was entered. */
  scores: (number | null)[];
  total: number | null;
  average: number | null;
  rank: number | null;
  present: boolean;
  admitted: boolean | null;
  observation: string;
}

export interface PrimaryStats {
  enrolled: number;
  present: number;
  absent: number;
  admitted: number;
  refused: number;
  successRate: number | null;
  classAverage: number | null;
  highest: number | null;
  lowest: number | null;
}

const round = (v: number, digits = 4) => Number(v.toFixed(digits));

export function primaryObservation(average: number | null, passMark: number, present: boolean): string {
  if (!present || average === null) return 'Absent(e)';
  // Bands are relative to the averages' maximum, taken as twice the pass mark (5 → /10).
  const ratio = average / (passMark * 2);
  if (ratio >= 0.8) return 'Très bien';
  if (ratio >= 0.7) return 'Bien';
  if (ratio >= 0.6) return 'Assez bien';
  if (ratio >= 0.5) return 'Passable';
  return 'Insuffisant';
}

/**
 * Primary-school results, as on the official roster:
 * - TOTAL = sum of (grade × subject coefficient); with coefficients of 1 it is the plain sum.
 *   A missing grade counts as 0 for a present pupil.
 * - MOY   = TOTAL ÷ divisor (the "coefficient diviseur" entered by the teacher).
 * - Rank by MOY, ties share the same rank (1, 1, 1, 4 …)
 * - A pupil with no grade at all for the term is counted absent and not ranked.
 * - Admitted when MOY ≥ pass mark.
 */
export function computePrimaryResults(
  students: Student[],
  subjects: Subject[],
  grades: Grade[],
  classId: string,
  term: Term,
  divisor: number | null,
  passMark: number = DEFAULT_PASS_MARK
): { rows: PrimaryRow[]; stats: PrimaryStats; subjects: Subject[] } {
  const classSubjects = subjects.filter((s) => s.classId === classId);
  const classStudents = students.filter((s) => s.classId === classId);
  const termGrades = grades.filter((g) => g.classId === classId && g.term === term);

  const gradeKey = (studentId: string, subjectId: string) => `${studentId}::${subjectId}`;
  const gradeMap = new Map(termGrades.map((g) => [gradeKey(g.studentId, g.subjectId), g]));

  const interim = classStudents.map((student) => {
    const scores = classSubjects.map((subj) => gradeMap.get(gradeKey(student.id, subj.id))?.score ?? null);
    const present = scores.some((s) => s !== null);
    const total = present
      ? round(
          scores.reduce<number>((acc, s, i) => acc + (s ?? 0) * (classSubjects[i].coefficient || 1), 0),
          2
        )
      : null;
    const average = present && total !== null && divisor && divisor > 0 ? round(total / divisor) : null;
    return { student, scores, total, average, present };
  });

  const ranked = interim
    .filter((r) => r.present && r.average !== null)
    .sort((a, b) => (b.average ?? 0) - (a.average ?? 0));
  const rankById = new Map<string, number>();
  ranked.forEach((r, idx) => {
    const prev = ranked[idx - 1];
    rankById.set(r.student.id, prev && prev.average === r.average ? rankById.get(prev.student.id)! : idx + 1);
  });

  const rows: PrimaryRow[] = interim
    .map((r) => ({
      ...r,
      rank: rankById.get(r.student.id) ?? null,
      admitted: r.average === null ? null : r.average >= passMark,
      observation: primaryObservation(r.average, passMark, r.present),
    }))
    .sort((a, b) => {
      // Ranked pupils first by rank, then absents, each group in alphabetical order.
      const ra = a.rank ?? Number.MAX_SAFE_INTEGER;
      const rb = b.rank ?? Number.MAX_SAFE_INTEGER;
      if (ra !== rb) return ra - rb;
      return `${a.student.lastName} ${a.student.firstName}`.localeCompare(
        `${b.student.lastName} ${b.student.firstName}`,
        'fr'
      );
    });

  const averages = rows.map((r) => r.average).filter((v): v is number => v !== null);
  const present = rows.filter((r) => r.present).length;
  const admitted = rows.filter((r) => r.admitted === true).length;
  const stats: PrimaryStats = {
    enrolled: rows.length,
    present,
    absent: rows.length - present,
    admitted,
    refused: present - admitted,
    successRate: present > 0 ? round((admitted / present) * 100, 2) : null,
    classAverage: averages.length > 0 ? round(averages.reduce((a, b) => a + b, 0) / averages.length) : null,
    highest: averages.length > 0 ? Math.max(...averages) : null,
    lowest: averages.length > 0 ? Math.min(...averages) : null,
  };

  return { rows, stats, subjects: classSubjects };
}

/** "1er/ère", "4ème" … as written on the official roster. */
export function formatPrimaryRank(rank: number | null): string {
  if (rank === null) return '—';
  return rank === 1 ? '1er/ère' : `${rank}ème`;
}

/** French number format without trailing zeros: 9.875 → "9,875", 9 → "9". */
export function formatPrimaryNumber(v: number | null): string {
  if (v === null) return '';
  return String(round(v)).replace('.', ',');
}

/** Header fields of the primary roster that the School entity does not hold. */
export interface PrimarySheetSettings {
  sector: string;
  city: string;
  republic: string;
  motto: string;
  /** "Coefficient diviseur" entered per class (class id → divisor). */
  divisors: Record<string, number>;
  /** Average needed to be admitted. */
  passMark: number;
}

const SETTINGS_KEY = 'edunote-primary-sheet-settings';

const DEFAULT_SETTINGS: PrimarySheetSettings = {
  sector: '',
  city: '',
  republic: 'RÉPUBLIQUE DE CÔTE D’IVOIRE',
  motto: 'Union – Discipline – Travail',
  divisors: {},
  passMark: DEFAULT_PASS_MARK,
};

/** Saved on this device (localStorage), per school. */
export function usePrimarySheetSettings(schoolId: string) {
  const key = `${SETTINGS_KEY}:${schoolId}`;
  const [settings, setSettings] = useState<PrimarySheetSettings>(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : DEFAULT_SETTINGS;
    } catch {
      return DEFAULT_SETTINGS;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(settings));
    } catch {
      /* storage full or unavailable: keep settings in memory */
    }
  }, [key, settings]);

  return [settings, setSettings] as const;
}
