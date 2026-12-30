export type Language = 'fr' | 'en';
export type Term = 1 | 2 | 3;
/** Maximum of a grade: 10, 20, 40, 50, 100… (free, see GradingConfig.scales). */
export type GradeScale = number;
export type Gender = 'M' | 'F';
export type AttendanceStatus = 'present' | 'absent' | 'late';
export type PaymentMethod = 'cash' | 'mobile_money' | 'card' | 'bank_transfer';
export type FeeStatus = 'paid' | 'partial' | 'pending';
/** Profile of a signed-in person inside one school. */
export type Role = 'director' | 'teacher' | 'educator' | 'accountant' | 'parent';
export type StaffRole = Exclude<Role, 'director' | 'parent'>;
/** primaire: CP1→CM2 · college: 6e→3e · lycee: 6e→Tle · groupe: primaire + secondaire. */
export type SchoolType = 'primaire' | 'college' | 'lycee' | 'groupe';

export type NavTab =
  | 'dashboard'
  | 'profile'
  | 'staff'
  | 'year'
  | 'grading'
  | 'school'
  | 'students'
  | 'transfers'
  | 'contacts'
  | 'evaluations'
  | 'grades'
  | 'averages'
  | 'primary'
  | 'bulletins'
  | 'roster'
  | 'attendance'
  | 'fees'
  | 'messages'
;

export interface School {
  id: string;
  ownerId: string;
  name: string;
  country: string;
  region: string;
  drren: string;
  ief: string;
  academicYear: string;
  directorName: string;
  phone?: string;
  email?: string;
  currency: string;
  type?: SchoolType;
  /** Small image as a data URL, printed on receipts and report cards. */
  logo?: string;
  address?: string;
  motto?: string;
  /** Official school code (DESPS / DELC…). */
  schoolCode?: string;
  grading?: GradingConfig;
  /** Terms closed by the head: grades can no longer be written. */
  closedTerms?: Term[];
  /** First day of the running year (YYYY-MM-DD), set by the change of year. */
  yearStartedAt?: string;
  pastYears?: PastYear[];
}

export type YearOutcome = 'promoted' | 'repeated' | 'left';

export interface PastYear {
  year: string;
  closedAt: string;
  /** Calculation rules in force that year. */
  grading: GradingConfig;
  /** Revenue lines of that year: what is left on them becomes arrears. */
  feeTypeIds: string[];
}

/** One closed year of a student. */
export interface StudentYear {
  year: string;
  classId: string;
  className: string;
  annual: number | null;
  base: number | null;
  outcome: YearOutcome;
}

export interface EvaluationKind {
  id: string;
  label: string;
  weight: number;
  scale: GradeScale;
}

export interface AppreciationBand {
  /** Lowest average (on 20) of the band. */
  min: number;
  label: string;
}

/** Everything the school can tune in the averages. */
export interface GradingConfig {
  periodMode: 'trimestre' | 'semestre';
  /** Weight of each term in the annual average. */
  periodWeights: [number, number, number];
  /** Average on 20 needed to pass (secondary). */
  passMark: number;
  decimals: 1 | 2;
  /** Subject without a grade: left out of the average, or counted as 0. */
  missing: 'ignore' | 'zero';
  evaluationKinds: EvaluationKind[];
  appreciations: AppreciationBand[];
  /** Scales offered in the forms. */
  scales: number[];
}

export interface SchoolClass {
  id: string;
  ownerId: string;
  schoolId: string;
  name: string;
  level: string;
  teacherName: string;
  academicYear: string;
  /** Primary school: "coefficient diviseur" (MOY = TOTAL ÷ divisor). */
  divisor?: number;
  /** Primary school: average needed to be admitted. */
  passMark?: number;
  /** Level such as "CM2", "6e" or "Tle"; read from the name when absent. */
  grade?: string;
  /** Class of a closed year. */
  archived?: boolean;
}

export interface Subject {
  id: string;
  ownerId: string;
  schoolId: string;
  classId: string;
  name: string;
  coefficient: number;
  scale: GradeScale;
  teacherName?: string;
  /** True once the scale was chosen by hand: it then wins over the primary-course default. */
  customScale?: boolean;
}

export interface Student {
  id: string;
  ownerId: string;
  schoolId: string;
  classId: string;
  matricule: string;
  firstName: string;
  lastName: string;
  gender: Gender;
  dateOfBirth: string;
  parentName: string;
  parentPhone: string;
  parentEmail: string;
  parentAccessCode: string;
  className?: string;
  teacherName?: string;
  schoolName?: string;
  /** Left the school: hidden from lists, history kept. */
  archived?: boolean;
  history?: StudentYear[];
}

/** One assessment inside a subject average. */
export interface GradeDetail {
  label: string;
  score: number;
  scale: GradeScale;
  weight: number;
  /** Comes from the class the student left: kept when the average is recomputed. */
  carried?: boolean;
}

export interface Grade {
  id: string;
  ownerId: string;
  schoolId: string;
  classId: string;
  studentId: string;
  subjectId: string;
  parentEmail: string;
  term: Term;
  score: number;
  scale: GradeScale;
  remark: string;
  subjectName?: string;
  coefficient?: number;
  details?: GradeDetail[];
}

export interface AttendanceRecord {
  id: string;
  ownerId: string;
  schoolId: string;
  classId: string;
  studentId: string;
  parentEmail: string;
  date: string;
  status: AttendanceStatus;
  reason: string;
  alertSentSms: boolean;
  alertSentEmail: boolean;
  justified?: boolean;
}

export interface TuitionFee {
  id: string;
  ownerId: string;
  schoolId: string;
  classId: string;
  studentId: string;
  parentEmail: string;
  label: string;
  amountDue: number;
  amountPaid: number;
  currency: string;
  method: PaymentMethod;
  status: FeeStatus;
  paidAt: string;
  receiptNumber: string;
}

export interface SchoolMessage {
  id: string;
  ownerId: string;
  schoolId: string;
  studentId: string;
  parentEmail: string;
  senderUid: string;
  senderName: string;
  senderRole: Role;
  text: string;
  createdAt: string;
}

export interface NotificationLog {
  id: string;
  ownerId: string;
  schoolId: string;
  studentId: string;
  parentEmail: string;
  /** 'app' reaches the parent space; the others record a contact made from the staff member's own device. */
  channel: 'app' | 'sms' | 'whatsapp' | 'call' | 'email' | 'push';
  recipient: string;
  subject: string;
  body: string;
  status: 'sent' | 'queued_offline';
  createdAt: string;
}

export interface SubjectScoreDetail {
  subject: Subject;
  score: number | null;
  normalizedOn20: number | null;
  weightedPoints: number;
  details?: GradeDetail[];
  classSubjectAvg: number | null;
  remark: string;
}

export interface StudentTermResult {
  student: Student;
  term: Term;
  subjectDetails: SubjectScoreDetail[];
  totalWeightedPoints: number;
  totalCoefficients: number;
  /** Average on `base` (20 in secondary; primary classes keep their own TOTAL ÷ divisor average). */
  averageOn20: number | null;
  /** Maximum of the average; null when it is not a round number. */
  base: number | null;
  admitted: boolean | null;
  rank: number | null;
  totalStudents: number;
  appreciation: {
    fr: string;
    en: string;
    min: number | null;
  };
  termAverages: {
    term1: number | null;
    term2: number | null;
    term3: number | null;
    annual: number | null;
  };
}

export interface ClassStatistics {
  classAverage: number | null;
  highestAverage: number | null;
  lowestAverage: number | null;
  passRate: number;
  evaluatedCount: number;
  totalStudents: number;
  base: number | null;
  admittedCount: number;
  bands: { label: string; min: number; count: number }[];
}

export interface Member {
  /** Firebase uid. */
  id: string;
  schoolId: string;
  role: StaffRole;
  displayName: string;
  email: string;
  phone?: string;
  status: 'active' | 'suspended';
  /** Classes held entirely (primary teacher, form teacher). */
  classIds: string[];
  /** Subjects taught; each one belongs to a class. */
  subjectIds: string[];
  code: string;
}

/** Document id = the code itself. Knowing the code is what gives access. */
export interface AccessCode {
  id: string;
  kind: 'staff' | 'parent';
  schoolId: string;
  schoolName: string;
  role: StaffRole | 'parent';
  studentId?: string;
  active: boolean;
}

/** Entry of the "my spaces" list of a user. Grants nothing by itself: the rules check the school. */
export interface Workspace {
  role: Role;
  schoolId: string;
  schoolName: string;
}

export interface Evaluation {
  id: string;
  ownerId: string;
  schoolId: string;
  classId: string;
  subjectId: string;
  term: Term;
  label: string;
  weight: number;
  scale: GradeScale;
  date: string;
  /** student id → score; an absent student has no entry. */
  scores: Record<string, number>;
}

export type FeeCategory = 'scolarite' | 'inscription' | 'cotisation' | 'cantine' | 'transport' | 'tenue' | 'examen' | 'autre';

export interface Installment {
  label: string;
  amount: number;
  dueDate: string;
}

/** A revenue line created by the bursar. */
export interface FeeType {
  id: string;
  ownerId: string;
  schoolId: string;
  label: string;
  category: FeeCategory;
  amount: number;
  /** Empty = every class. */
  classIds: string[];
  /** Optional service: due only by the students registered for it. */
  optional: boolean;
  installments: Installment[];
  academicYear: string;
  archived?: boolean;
}

/** Amount specific to one student: scholarship, discount, or registration to an optional line. */
export interface FeeAdjustment {
  id: string;
  ownerId: string;
  schoolId: string;
  studentId: string;
  feeTypeId: string;
  amount: number;
  reason: string;
}

/** Never edited nor deleted: a mistake is cancelled with a reason. */
export interface Payment {
  id: string;
  ownerId: string;
  schoolId: string;
  classId: string;
  studentId: string;
  feeTypeId: string;
  label: string;
  category: FeeCategory;
  amount: number;
  currency: string;
  method: PaymentMethod;
  reference: string;
  /** YYYY-MM-DD */
  paidAt: string;
  payerName: string;
  receiptNumber: string;
  receivedBy: string;
  receivedByName: string;
  status: 'valid' | 'cancelled';
  cancelReason?: string;
  cancelledByName?: string;
  createdAtIso: string;
}

/** Money spent by the school. Like a payment, a mistake is cancelled with a reason. */
export interface Expense {
  id: string;
  ownerId: string;
  schoolId: string;
  /** Id of a standard category, or the name typed by the bursar. */
  category: string;
  label: string;
  payee: string;
  amount: number;
  currency: string;
  method: PaymentMethod;
  reference: string;
  /** Number of the invoice or receipt kept as evidence. */
  documentNumber: string;
  /** YYYY-MM-DD */
  paidAt: string;
  voucherNumber: string;
  recordedBy: string;
  recordedByName: string;
  status: 'valid' | 'cancelled';
  cancelReason?: string;
  cancelledByName?: string;
  createdAtIso: string;
}

export type TreasuryAccount = 'cash' | 'mobile' | 'bank';

/** Money that is neither a student payment nor an expense: starting amount, grant or gift, move between accounts. */
export interface TreasuryMovement {
  id: string;
  ownerId: string;
  schoolId: string;
  kind: 'opening' | 'income' | 'transfer';
  account: TreasuryAccount;
  /** Transfers only. */
  toAccount: TreasuryAccount | '';
  /** Other income only. */
  category: string;
  label: string;
  payer: string;
  reference: string;
  amount: number;
  currency: string;
  /** YYYY-MM-DD */
  paidAt: string;
  number: string;
  recordedBy: string;
  recordedByName: string;
  status: 'valid' | 'cancelled';
  cancelReason?: string;
  cancelledByName?: string;
  createdAtIso: string;
}

export interface Transfer {
  id: string;
  ownerId: string;
  schoolId: string;
  studentId: string;
  studentName: string;
  fromClassId: string;
  fromClassName: string;
  toClassId: string;
  toClassName: string;
  date: string;
  reason: string;
  byName: string;
}

/** Results of one student for one term, as validated for the parents. */
export interface PublishedReport {
  id: string;
  ownerId: string;
  schoolId: string;
  studentId: string;
  classId: string;
  className: string;
  classLevel: string;
  teacherName: string;
  term: Term;
  academicYear: string;
  average: number | null;
  base: number | null;
  rank: number | null;
  total: number;
  admitted: boolean | null;
  appreciation: string;
  totalPoints: number;
  totalCoefficients: number;
  classAverage: number | null;
  highest: number | null;
  lowest: number | null;
  annual: number | null;
  subjects: {
    name: string;
    coefficient: number;
    scale: number;
    score: number | null;
    weighted: number;
    classAverage: number | null;
    remark: string;
    details: GradeDetail[];
  }[];
  publishedAtIso: string;
  publishedByName: string;
}
