import {
  AttendanceRecord,
  AccessCode,
  Evaluation,
  Expense,
  FeeAdjustment,
  FeeType,
  Member,
  Payment,
  PublishedReport,
  Transfer,
  Grade,
  NotificationLog,
  School,
  SchoolClass,
  SchoolMessage,
  Student,
  Subject,
  TreasuryMovement,
  TuitionFee,
} from '../types';

export interface AppDataset {
  school: School;
  classes: SchoolClass[];
  subjects: Subject[];
  students: Student[];
  grades: Grade[];
  attendance: AttendanceRecord[];
  fees: TuitionFee[];
  messages: SchoolMessage[];
  notifications: NotificationLog[];
  evaluations: Evaluation[];
  feeTypes: FeeType[];
  feeAdjustments: FeeAdjustment[];
  payments: Payment[];
  expenses: Expense[];
  treasury: TreasuryMovement[];
  transfers: Transfer[];
  reports: PublishedReport[];
  members: Member[];
  accessCodes: AccessCode[];
}

const EMPTY_LISTS = {
  evaluations: [],
  feeTypes: [],
  feeAdjustments: [],
  payments: [],
  expenses: [],
  treasury: [],
  transfers: [],
  reports: [],
  members: [],
  accessCodes: [],
};

/** Academic year running at `date`: from September, "2026-2027"; before, "2025-2026". */
export function currentAcademicYear(date: Date = new Date()): string {
  const y = date.getFullYear();
  const start = date.getMonth() >= 8 ? y : y - 1;
  return `${start}-${start + 1}`;
}

/** Empty school for a first launch: no demo classes, students or grades. */
export function createInitialDataset(ownerId = 'local-teacher'): AppDataset {
  const school: School = {
    id: 'school-local',
    ownerId,
    name: '',
    country: 'Côte d’Ivoire',
    region: '',
    drren: '',
    ief: '',
    academicYear: currentAcademicYear(),
    directorName: '',
    phone: '',
    email: '',
    currency: 'FCFA',
  };

  return {
    school,
    classes: [],
    subjects: [],
    students: [],
    grades: [],
    attendance: [],
    fees: [],
    messages: [],
    notifications: [],
    ...EMPTY_LISTS,
  };
}

// ---------------------------------------------------------------------------
// Demo data shipped by earlier versions. It is removed from devices and from the
// cloud on first load. Real records use time-based ids (e.g. "stu-1734…"), so
// these fixed ids never collide with them.
// ---------------------------------------------------------------------------
const DEMO_SCHOOL_NAME = 'Groupe Scolaire Les Palmiers';
const DEMO_CLASS_IDS = new Set(['cls-6a', 'cls-cm2']);
const DEMO_STUDENT_IDS = new Set(['stu-1', 'stu-2', 'stu-3', 'stu-4', 'stu-5', 'stu-6', 'stu-7', 'stu-8']);
const DEMO_RECORD_IDS = new Set(['att-1', 'att-2', 'fee-1', 'fee-2', 'fee-3', 'msg-1', 'msg-2', 'notif-1']);

/** True for a record that belongs to the old demo dataset. */
export function isDemoRecord(item: { id: string; classId?: string; studentId?: string }): boolean {
  return (
    DEMO_CLASS_IDS.has(item.id) ||
    DEMO_STUDENT_IDS.has(item.id) ||
    DEMO_RECORD_IDS.has(item.id) ||
    (item.classId !== undefined && DEMO_CLASS_IDS.has(item.classId)) ||
    (item.studentId !== undefined && DEMO_STUDENT_IDS.has(item.studentId))
  );
}

export function isDemoSchool(school: School): boolean {
  return school.name === DEMO_SCHOOL_NAME;
}

/** Removes every demo record; blanks the school details if they are still the demo ones. */
export function purgeDemoData(dataset: AppDataset): { dataset: AppDataset; removed: number } {
  let removed = 0;
  const keep = <T extends { id: string; classId?: string; studentId?: string }>(items: T[]) =>
    items.filter((item) => {
      if (isDemoRecord(item)) {
        removed++;
        return false;
      }
      return true;
    });

  const blank = createInitialDataset(dataset.school.ownerId).school;
  const school = isDemoSchool(dataset.school)
    ? { ...blank, id: dataset.school.id, ownerId: dataset.school.ownerId }
    : dataset.school;

  return {
    removed,
    dataset: {
      ...EMPTY_LISTS,
      ...dataset,
      school,
      classes: keep(dataset.classes),
      subjects: keep(dataset.subjects),
      students: keep(dataset.students),
      grades: keep(dataset.grades),
      attendance: keep(dataset.attendance),
      fees: keep(dataset.fees),
      messages: keep(dataset.messages),
      notifications: keep(dataset.notifications),
    },
  };
}
