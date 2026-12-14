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

/** The class's grading scale: the scale shared by its subjects (/10 by default). */
export function getClassScale(subjects: Subject[]): GradeScale {
  return subjects[0]?.scale ?? 10;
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

export function primaryObservation(average: number | null, scale: GradeScale, present: boolean): string {
  if (!present || average === null) return 'Absent(e)';
  const ratio = average / scale;
  if (ratio >= 0.8) return 'Très bien';
  if (ratio >= 0.7) return 'Bien';
  if (ratio >= 0.6) return 'Assez bien';
  if (ratio >= 0.5) return 'Passable';
  return 'Insuffisant';
}

/**
 * Primary-school results, as on the official roster:
 * - TOTAL = sum of the subject grades (a missing grade counts as 0 for a present pupil)
 * - MOY   = TOTAL ÷ number of subjects, on the class scale (/10 or /20)
 * - Rank by MOY, ties share the same rank (1, 1, 1, 4 …)
 * - A pupil with no grade at all for the term is counted absent and not ranked.
 * - Admitted when MOY ≥ half of the scale (5/10 or 10/20).
 */
export function computePrimaryResults(
  students: Student[],
  subjects: Subject[],
  grades: Grade[],
  classId: string,
  term: Term
): { rows: PrimaryRow[]; stats: PrimaryStats; subjects: Subject[]; scale: GradeScale } {
  const classSubjects = subjects.filter((s) => s.classId === classId);
  const scale = getClassScale(classSubjects);
  const classStudents = students.filter((s) => s.classId === classId);
  const termGrades = grades.filter((g) => g.classId === classId && g.term === term);

  const gradeKey = (studentId: string, subjectId: string) => `${studentId}::${subjectId}`;
  const gradeMap = new Map(termGrades.map((g) => [gradeKey(g.studentId, g.subjectId), g]));

  const interim = classStudents.map((student) => {
    const scores = classSubjects.map((subj) => gradeMap.get(gradeKey(student.id, subj.id))?.score ?? null);
    const present = scores.some((s) => s !== null);
    const total = present ? round(scores.reduce<number>((acc, s) => acc + (s ?? 0), 0), 2) : null;
    const average =
      present && total !== null && classSubjects.length > 0 ? round(total / classSubjects.length) : null;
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

  const threshold = scale / 2;
  const rows: PrimaryRow[] = interim
    .map((r) => ({
      ...r,
      rank: rankById.get(r.student.id) ?? null,
      admitted: r.average === null ? null : r.average >= threshold,
      observation: primaryObservation(r.average, scale, r.present),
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

  return { rows, stats, subjects: classSubjects, scale };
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
}

const SETTINGS_KEY = 'edunote-primary-sheet-settings';

const DEFAULT_SETTINGS: PrimarySheetSettings = {
  sector: '',
  city: '',
  republic: 'RÉPUBLIQUE DE CÔTE D’IVOIRE',
  motto: 'Union – Discipline – Travail',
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
