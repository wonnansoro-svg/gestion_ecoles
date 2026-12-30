import { Language, NavTab, Role, StaffRole, Student } from '../types';

export const ROLE_LABELS: Record<Role, { fr: string; en: string }> = {
  director: { fr: 'Chef d’établissement', en: 'Head of school' },
  teacher: { fr: 'Enseignant', en: 'Teacher' },
  educator: { fr: 'Éducateur', en: 'Student life officer' },
  accountant: { fr: 'Économe / Comptable', en: 'Bursar / Accountant' },
  parent: { fr: 'Parent', en: 'Parent' },
};

export const STAFF_ROLES: StaffRole[] = ['teacher', 'educator', 'accountant'];

/** Pages of each profile. The Firestore rules enforce the matching rights. */
export const ROLE_TABS: Record<Exclude<Role, 'parent'>, NavTab[]> = {
  director: ['dashboard', 'profile', 'school', 'students', 'staff', 'grading', 'year', 'bulletins', 'averages', 'primary', 'roster', 'attendance', 'fees', 'messages'],
  teacher: ['dashboard', 'evaluations', 'grades', 'primary', 'averages', 'bulletins', 'roster', 'attendance', 'messages'],
  educator: ['dashboard', 'attendance', 'students', 'transfers', 'contacts', 'messages', 'bulletins', 'averages', 'roster', 'year'],
  accountant: ['dashboard', 'fees', 'contacts'],
};

export interface Permissions {
  /** Classes, subjects, school details, staff, grading. */
  configure: boolean;
  enroll: boolean;
  grade: boolean;
  attendance: boolean;
  finance: boolean;
  publish: boolean;
}

export function permissionsOf(role: Role): Permissions {
  return {
    configure: role === 'director',
    enroll: role === 'director' || role === 'educator',
    grade: role === 'teacher',
    attendance: role === 'educator' || role === 'teacher',
    finance: role === 'accountant',
    publish: role === 'director' || role === 'educator',
  };
}

// No 0/O, 1/I/L: codes are read aloud and copied by hand.
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

function randomChars(length: number): string {
  // Rejection sampling keeps every character equally likely.
  const limit = 256 - (256 % ALPHABET.length);
  let out = '';
  while (out.length < length) {
    for (const byte of crypto.getRandomValues(new Uint8Array(length * 2))) {
      if (byte < limit && out.length < length) out += ALPHABET[byte % ALPHABET.length];
    }
  }
  return out;
}

const PREFIX: Record<StaffRole | 'parent', string> = {
  teacher: 'ENS',
  educator: 'EDU',
  accountant: 'ECO',
  parent: 'PAR',
};

export function generateAccessCode(role: StaffRole | 'parent'): string {
  const raw = randomChars(8);
  return `${PREFIX[role]}-${raw.slice(0, 4)}-${raw.slice(4)}`;
}

export const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${randomChars(5).toLowerCase()}`;

/** "par abcd efgh" → "PAR-ABCD-EFGH". */
export function normalizeCode(raw: string): string {
  const compact = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return compact.length === 11 ? `${compact.slice(0, 3)}-${compact.slice(3, 7)}-${compact.slice(7)}` : raw.trim().toUpperCase();
}

/** Codes of the first versions (PAR-1234) can be guessed and are not registered online. */
export const isStrongCode = (code: string) => /^[A-Z]{3}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code);

export const studentName = (s: Pick<Student, 'firstName' | 'lastName'> | undefined) =>
  s ? `${s.lastName.toUpperCase()} ${s.firstName}` : '—';

/** Picks the French or English wording. */
export const pick = (lang: Language) => (fr: string, en: string) => (lang === 'fr' ? fr : en);
