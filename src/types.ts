export type Language = 'fr' | 'en';
export type Term = 1 | 2 | 3;
export type GradeScale = 10 | 20 | 50;
export type Gender = 'M' | 'F';
export type AttendanceStatus = 'present' | 'absent' | 'late';
export type PaymentMethod = 'cash' | 'mobile_money' | 'card' | 'bank_transfer';
export type FeeStatus = 'paid' | 'partial' | 'pending';
export type PortalMode = 'teacher' | 'parent';

export type NavTab =
  | 'dashboard'
  | 'school'
  | 'grades'
  | 'averages'
  | 'primary'
  | 'bulletins'
  | 'roster'
  | 'attendance'
  | 'fees'
  | 'messages'
  | 'parent_portal';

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
  senderRole: 'teacher' | 'parent';
  text: string;
  createdAt: string;
}

export interface NotificationLog {
  id: string;
  ownerId: string;
  schoolId: string;
  studentId: string;
  parentEmail: string;
  channel: 'sms' | 'email' | 'push';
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
  classSubjectAvg: number | null;
  remark: string;
}

export interface StudentTermResult {
  student: Student;
  term: Term;
  subjectDetails: SubjectScoreDetail[];
  totalWeightedPoints: number;
  totalCoefficients: number;
  averageOn20: number | null;
  rank: number | null;
  totalStudents: number;
  appreciation: {
    fr: string;
    en: string;
    tier: 'excellent' | 'good' | 'average' | 'pass' | 'low' | 'none';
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
  tierCounts: {
    excellent: number;
    good: number;
    average: number;
    pass: number;
    low: number;
  };
}

export interface PendingSyncOp {
  id: string;
  collection: string;
  docId: string;
  type: 'set' | 'delete';
  payload?: Record<string, unknown>;
  createdAt: string;
}
