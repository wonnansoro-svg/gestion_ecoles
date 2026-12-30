import type { AppDataset } from '../data/defaultSeed';
import { Member, School, SchoolClass, SchoolType, Student, Subject, YearOutcome } from '../types';
import { classResults, gradingOf } from './calculations';
import { compareGroups, gradeGroupOf, nextGroup } from './presets';
import { DEFAULT_PASS_MARK, isPrimaryClass } from './primary';
import { newId } from './roles';

export const OUTCOME_LABELS: Record<YearOutcome, { fr: string; en: string }> = {
  promoted: { fr: 'Admis en classe supérieure', en: 'Promoted' },
  repeated: { fr: 'Redouble', en: 'Repeats' },
  left: { fr: 'Quitte l’établissement', en: 'Leaves' },
};

export interface Proposal {
  student: Student;
  classId: string;
  annual: number | null;
  base: number | null;
  /** null: no average, the head has to decide. */
  outcome: YearOutcome | null;
}

/** Where a student goes. Classes are named by their id of the closing year: each one is copied. */
export interface Decision {
  outcome: YearOutcome;
  targetId: string;
}

/** "2026-2027" → "2027-2028". */
export function followingYear(label: string): string {
  const m = /(\d{4})(\D+)(\d{4})/.exec(label);
  return m ? `${+m[1] + 1}${m[2]}${+m[3] + 1}` : '';
}

/** Pass or repeat according to the annual average and the pass mark of the class. */
export function proposeOutcomes(data: Pick<AppDataset, 'school' | 'classes' | 'students' | 'subjects' | 'grades'>): Proposal[] {
  return data.classes.flatMap((cls) => {
    const mark = isPrimaryClass(cls) ? cls.passMark ?? DEFAULT_PASS_MARK : gradingOf(data.school).passMark;
    return classResults(data, cls.id, 1).results.map((r) => {
      const annual = r.termAverages.annual;
      return { student: r.student, classId: cls.id, annual, base: r.base, outcome: annual === null ? null : annual >= mark ? 'promoted' : 'repeated' };
    });
  });
}

const section = (c: SchoolClass) => c.name.trim().split(/\s+/).slice(1).join(' ').toLowerCase();

/** Usual class of the students who pass: a class id, "left" at the end of the school's cycle, "" when the head must choose. */
export function defaultTarget(cls: SchoolClass, classes: SchoolClass[], type: SchoolType | undefined): string {
  const group = gradeGroupOf(cls);
  const next = nextGroup(group, type);
  if (!next) return 'left';
  const candidates = classes.filter((c) => gradeGroupOf(c) === next);
  if (candidates.length === 1) return candidates[0].id;
  // 3e A does not lead to 2nde A: there the letter becomes a series.
  if (group === '3e') return '';
  return candidates.find((c) => section(c) === section(cls))?.id ?? '';
}

export interface YearPlan {
  school: School;
  closedClasses: SchoolClass[];
  classes: SchoolClass[];
  subjects: Subject[];
  students: Student[];
  members: Member[];
}

/**
 * Closes the running year. Past classes, subjects, grades and payments are not touched:
 * every class is copied under a new id and the students move to the copies.
 */
export function planYearChange(
  data: Pick<AppDataset, 'school' | 'classes' | 'subjects' | 'students' | 'members' | 'feeTypes'>,
  proposals: Proposal[],
  decisions: Map<string, Decision>,
  options: { newYear: string; keepAssignments: boolean; today: string; nowIso: string }
): YearPlan {
  const { school } = data;
  const past = school.pastYears ?? [];
  const sorted = [...data.classes].sort((a, b) => compareGroups(gradeGroupOf(a), gradeGroupOf(b)) || a.name.localeCompare(b.name, 'fr', { numeric: true }));
  const copies = new Map<string, SchoolClass>();
  const subjectCopies = new Map<string, Subject>();
  for (const c of sorted) {
    const copy: SchoolClass = { ...c, id: newId('cls'), academicYear: options.newYear, teacherName: options.keepAssignments ? c.teacherName : '' };
    copies.set(c.id, copy);
    const base = newId('sub');
    // Subjects are listed by id: the numbering keeps their order.
    data.subjects
      .filter((s) => s.classId === c.id)
      .sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }))
      .forEach((s, i) => subjectCopies.set(s.id, { ...s, id: `${base}-${String(i).padStart(2, '0')}`, classId: copy.id, teacherName: options.keepAssignments ? s.teacherName : '' }));
  }
  const annualOf = new Map(proposals.map((p) => [p.student.id, p]));
  const className = new Map(data.classes.map((c) => [c.id, c.name]));

  const students = data.students.map((s): Student => {
    const d = decisions.get(s.id);
    if (!d) throw new Error(`Décision manquante : ${s.lastName} ${s.firstName}`);
    const p = annualOf.get(s.id);
    const history = [
      ...(s.history ?? []),
      { year: school.academicYear, classId: s.classId, className: className.get(s.classId) ?? s.className ?? '', annual: p?.annual ?? null, base: p?.base ?? null, outcome: d.outcome },
    ];
    if (d.outcome === 'left') return { ...s, history, archived: true };
    const target = copies.get(d.targetId);
    if (!target) throw new Error(`Classe manquante : ${s.lastName} ${s.firstName}`);
    return { ...s, history, classId: target.id, className: target.name, teacherName: target.teacherName };
  });

  const kept = <T extends { id: string }>(ids: string[], map: Map<string, T>) =>
    options.keepAssignments ? ids.flatMap((id) => map.get(id)?.id ?? []) : [];
  const feeTypeIds = new Set(past.flatMap((y) => y.feeTypeIds));
  return {
    school: {
      ...school,
      academicYear: options.newYear,
      yearStartedAt: options.today,
      closedTerms: [],
      pastYears: [
        ...past,
        { year: school.academicYear, closedAt: options.nowIso, grading: gradingOf(school), feeTypeIds: data.feeTypes.filter((f) => !feeTypeIds.has(f.id)).map((f) => f.id) },
      ],
    },
    closedClasses: data.classes.map((c) => ({ ...c, archived: true })),
    classes: [...copies.values()],
    subjects: [...subjectCopies.values()],
    students,
    members: data.members.filter((m) => m.role === 'teacher').map((m) => ({ ...m, classIds: kept(m.classIds, copies), subjectIds: kept(m.subjectIds, subjectCopies) })),
  };
}

/** The school as it was during a past year: label, periods and calculation rules. */
export function schoolInYear(school: School, year: string): School {
  const past = school.pastYears?.find((y) => y.year === year);
  return past ? { ...school, academicYear: past.year, grading: past.grading } : school;
}

/** Academic year running at a given moment, for reprinted receipts. */
export const yearAt = (school: School, iso: string) => school.pastYears?.find((y) => iso < y.closedAt)?.year ?? school.academicYear;
