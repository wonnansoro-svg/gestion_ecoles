import { SchoolClass, SchoolType } from '../types';
import { DEFAULT_PRIMARY_SUBJECTS, isPrimaryClass, PRIMARY_LEVEL, primaryCourseOf, primaryScaleFor } from './primary';

export const SCHOOL_TYPES: { id: SchoolType; label: string; detail: string }[] = [
  { id: 'primaire', label: 'École primaire', detail: 'CP1 → CM2' },
  { id: 'college', label: 'Collège', detail: '6e → 3e' },
  { id: 'lycee', label: 'Lycée', detail: '6e → Tle' },
  { id: 'groupe', label: 'Groupe scolaire', detail: 'CP1 → Tle' },
];

const PRIMARY = ['CP1', 'CP2', 'CE1', 'CE2', 'CM1', 'CM2'];
const COLLEGE = ['6e', '5e', '4e', '3e'];
const SECOND_CYCLE = ['2nde A', '2nde C', '1ère A', '1ère C', '1ère D', 'Tle A', 'Tle C', 'Tle D'];

export function gradesFor(type: SchoolType | undefined): string[] {
  switch (type) {
    case 'primaire':
      return PRIMARY;
    case 'college':
      return COLLEGE;
    case 'lycee':
      return [...COLLEGE, ...SECOND_CYCLE];
    default:
      return [...PRIMARY, ...COLLEGE, ...SECOND_CYCLE];
  }
}

export const hasPrimary = (type: SchoolType | undefined) => type === 'primaire' || type === 'groupe' || type === undefined;
export const hasSecondary = (type: SchoolType | undefined) => type !== 'primaire';

/** "Collège" / "Lycée" / "Primaire", as stored in SchoolClass.level. */
export function levelForGrade(grade: string): string {
  if (PRIMARY.includes(grade)) return PRIMARY_LEVEL;
  return COLLEGE.includes(grade) ? 'Collège' : 'Lycée';
}

/** Broad level used to group classes: CM2, 6e, 2nde, 1ère, Tle… */
export function gradeGroupOf(c: SchoolClass): string {
  const source = (c.grade || c.name).trim();
  if (isPrimaryClass(c)) return primaryCourseOf(source) ?? 'Primaire';
  const s = source.toLowerCase();
  if (/^t(erminale|le)/.test(s)) return 'Tle';
  if (/^(1\s*[èe]re|première|premiere)/.test(s)) return '1ère';
  if (/^(2\s*nde|2de|seconde)/.test(s)) return '2nde';
  const m = /^([3-6])/.exec(s);
  if (m) return `${m[1]}e`;
  return c.level || 'Autres';
}

const GROUP_ORDER = [...PRIMARY, 'Primaire', ...COLLEGE, '2nde', '1ère', 'Tle'];
export const compareGroups = (a: string, b: string) => {
  const rank = (g: string) => (GROUP_ORDER.includes(g) ? GROUP_ORDER.indexOf(g) : 99);
  return rank(a) - rank(b) || a.localeCompare(b, 'fr');
};

/** Level that follows inside this type of school; null at the end of the cycle. */
export function nextGroup(group: string, type: SchoolType | undefined): string | null {
  const groups = [...new Set(gradesFor(type).map((g) => (/^(2nde|1ère|Tle)/.exec(g)?.[1] ?? g)))];
  const i = groups.indexOf(group);
  return i < 0 ? null : groups[i + 1] ?? null;
}

/** National exam prepared by a level, if any. */
export const EXAMS: Record<string, string> = { CM2: 'CEPE', '3e': 'BEPC', Tle: 'BAC' };

export interface SubjectPreset {
  name: string;
  coefficient: number;
  scale: number;
}

const on20 = (list: [string, number][]): SubjectPreset[] => list.map(([name, coefficient]) => ({ name, coefficient, scale: 20 }));

/** Starting point only: every subject, coefficient and scale stays editable. */
export function subjectPresets(grade: string): SubjectPreset[] {
  if (PRIMARY.includes(grade)) {
    return DEFAULT_PRIMARY_SUBJECTS.map((name) => ({ name, coefficient: 1, scale: primaryScaleFor(grade, name) }));
  }
  if (COLLEGE.includes(grade)) {
    const upper = grade === '4e' || grade === '3e';
    return on20([
      ['Français', 4],
      ['Mathématiques', 3],
      ['Anglais', 2],
      ...(upper ? ([['LV2 (Espagnol / Allemand)', 1]] as [string, number][]) : []),
      ['Histoire-Géographie', 2],
      ['Physique-Chimie', 2],
      ['SVT', 2],
      ['EDHC', 1],
      ['Arts plastiques / Musique', 1],
      ['TICE', 1],
      ['EPS', 1],
      ['Conduite', 1],
    ]);
  }
  const series = grade.slice(-1);
  if (series === 'A') {
    return on20([
      ['Français', 4], ['Philosophie', 5], ['Histoire-Géographie', 3], ['Anglais', 4],
      ['LV2 (Espagnol / Allemand)', 3], ['Mathématiques', 2], ['SVT', 1], ['EPS', 1], ['Conduite', 1],
    ].filter(([name]) => !(name === 'Philosophie' && grade.startsWith('2nde'))) as [string, number][]);
  }
  const sciences: [string, number][] =
    series === 'C'
      ? [['Mathématiques', 5], ['Physique-Chimie', 5], ['SVT', 2]]
      : [['Mathématiques', 4], ['Physique-Chimie', 4], ['SVT', 4]];
  return on20([
    ...sciences,
    ['Français', 3],
    ...(grade.startsWith('2nde') ? [] : ([['Philosophie', 2]] as [string, number][])),
    ['Histoire-Géographie', 2],
    ['Anglais', 2],
    ['EPS', 1],
    ['Conduite', 1],
  ]);
}
