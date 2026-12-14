import { Language, Student } from '../types';

/** Lowercase and strip accents so "Kouamé" matches "kouame". */
export function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * True when the query matches the student's matricule, last name, first name,
 * or full name in either order. An empty query matches every student.
 */
export function studentMatchesQuery(student: Student, query: string): boolean {
  const q = normalizeSearchText(query);
  if (!q) return true;
  const haystack = normalizeSearchText(
    [
      student.matricule,
      `${student.lastName} ${student.firstName}`,
      `${student.firstName} ${student.lastName}`,
    ].join(' | ')
  );
  // Every word of the query must appear somewhere (e.g. "6A-003 kone").
  return q.split(/\s+/).every((word) => haystack.includes(word));
}

export function filterStudents<T>(items: T[], query: string, getStudent: (item: T) => Student | undefined): T[] {
  if (!normalizeSearchText(query)) return items;
  return items.filter((item) => {
    const st = getStudent(item);
    return st ? studentMatchesQuery(st, query) : false;
  });
}

/** Formats an ISO date (YYYY-MM-DD) as DD/MM/YYYY in French, MM/DD/YYYY in English. */
export function formatBirthDate(iso: string, lang: Language): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  if (!m) return iso || '—';
  const [, y, mo, d] = m;
  return lang === 'fr' ? `${d}/${mo}/${y}` : `${mo}/${d}/${y}`;
}

/** Age in full years at the given reference date. */
export function computeAge(iso: string, reference: Date = new Date()): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  let age = reference.getFullYear() - y;
  const beforeBirthday =
    reference.getMonth() + 1 < mo || (reference.getMonth() + 1 === mo && reference.getDate() < d);
  if (beforeBirthday) age--;
  return age;
}

/** Returns an error kind for an enrollment birth date, or null when it is valid (age 2–30). */
export function validateBirthDate(iso: string, today: Date = new Date()): 'required' | 'invalid' | null {
  if (!iso) return 'required';
  const age = computeAge(iso, today);
  const todayIso = today.toISOString().slice(0, 10);
  if (iso > todayIso || age === null || age < 2 || age > 30) return 'invalid';
  return null;
}

/** First "<prefix>-<n>" matricule, counting up from `start`, not used by any student. */
export function generateUniqueMatricule(students: Student[], prefix: string, start: number): string {
  const taken = new Set(students.map((s) => normalizeSearchText(s.matricule)));
  let n = start;
  let candidate = `${prefix}-${n}`;
  while (taken.has(normalizeSearchText(candidate))) candidate = `${prefix}-${++n}`;
  return candidate;
}

export function isMatriculeTaken(students: Student[], matricule: string): boolean {
  const m = normalizeSearchText(matricule);
  return students.some((s) => normalizeSearchText(s.matricule) === m);
}
