import * as XLSX from 'xlsx';
import { Gender } from '../types';
import { normalizeSearchText } from './studentSearch';

export interface ImportedStudent {
  matricule: string;
  lastName: string;
  firstName: string;
  gender: Gender;
  dateOfBirth: string;
  parentName: string;
  parentPhone: string;
  className: string;
  line: number;
}

const COLUMNS: Record<keyof Omit<ImportedStudent, 'line'>, string[]> = {
  matricule: ['matricule', 'mat'],
  lastName: ['nom', 'nom de famille'],
  firstName: ['prenom', 'prenoms', 'prenom(s)'],
  gender: ['sexe', 'genre'],
  dateOfBirth: ['date de naissance', 'naissance', 'ne(e) le', 'date naissance'],
  parentName: ['parent', 'nom du parent', 'tuteur', 'nom parent'],
  parentPhone: ['telephone', 'telephone parent', 'tel parent', 'tel', 'contact', 'contact parent'],
  className: ['classe'],
};

const pad = (n: number) => String(n).padStart(2, '0');

/** Excel serial number, Date, "05/09/2014" or "2014-09-05" → "2014-09-05". */
export function parseDate(v: unknown): string {
  if (v instanceof Date) return `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}`;
  if (typeof v === 'number') {
    const d = XLSX.SSF.parse_date_code(v);
    return d ? `${d.y}-${pad(d.m)}-${pad(d.d)}` : '';
  }
  const s = String(v ?? '').trim();
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  const fr = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);
  const [y, m, d] = iso ? [iso[1], iso[2], iso[3]] : fr ? [fr[3], fr[2], fr[1]] : ['', '', ''];
  if (!y || +m < 1 || +m > 12 || +d < 1 || +d > 31) return '';
  return `${y}-${pad(+m)}-${pad(+d)}`;
}

/** Excel drops the leading zero of numbers typed as such: 700000000 → 0700000000. */
const parsePhone = (v: string) => (/^\d{9}$/.test(v) ? `0${v}` : v);

export function parseStudentRows(rows: unknown[][]): { students: ImportedStudent[]; problems: string[] } {
  const headerIndex = rows.findIndex((r) => r.some((c) => COLUMNS.lastName.includes(normalizeSearchText(String(c ?? '')))));
  if (headerIndex < 0) return { students: [], problems: ['Colonne « Nom » introuvable : utilisez le modèle.'] };
  const header = rows[headerIndex].map((c) => normalizeSearchText(String(c ?? '')));
  const at = Object.fromEntries(Object.entries(COLUMNS).map(([k, names]) => [k, header.findIndex((h) => names.includes(h))])) as Record<keyof typeof COLUMNS, number>;
  const problems: string[] = [];
  const students: ImportedStudent[] = [];
  rows.slice(headerIndex + 1).forEach((row, i) => {
    const line = headerIndex + i + 2;
    const cell = (k: keyof typeof COLUMNS) => (at[k] < 0 ? '' : String(row[at[k]] ?? '').trim());
    if (!cell('lastName') && !cell('firstName')) return;
    if (!cell('lastName') || !cell('firstName')) {
      problems.push(`Ligne ${line} : nom ou prénom manquant.`);
      return;
    }
    const dateOfBirth = at.dateOfBirth < 0 ? '' : parseDate(row[at.dateOfBirth]);
    if (cell('dateOfBirth') && !dateOfBirth) problems.push(`Ligne ${line} : date de naissance illisible, laissée vide.`);
    students.push({
      matricule: cell('matricule').slice(0, 40),
      lastName: cell('lastName').slice(0, 80),
      firstName: cell('firstName').slice(0, 80),
      gender: /^(m|g|h)/i.test(cell('gender')) ? 'M' : 'F',
      dateOfBirth,
      parentName: cell('parentName').slice(0, 120),
      parentPhone: parsePhone(cell('parentPhone')).slice(0, 40),
      className: cell('className'),
      line,
    });
    if (!cell('gender')) problems.push(`Ligne ${line} : sexe non renseigné, « F » par défaut.`);
  });
  return { students, problems };
}

export async function readStudentFile(file: Blob) {
  // raw: CSV cells stay as typed, otherwise 05/09 is read the American way (9 May).
  const wb = XLSX.read(await file.arrayBuffer(), { cellDates: false, raw: true });
  return parseStudentRows(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' }) as unknown[][]);
}

export function downloadStudentTemplate() {
  const ws = XLSX.utils.aoa_to_sheet([
    ['Matricule', 'Nom', 'Prénoms', 'Sexe', 'Date de naissance', 'Parent', 'Téléphone parent'],
    ['', 'KOUASSI', 'Aya Marie', 'F', '05/09/2014', 'Kouassi Jean', '0700000000'],
  ]);
  ws['!cols'] = [14, 18, 22, 8, 18, 22, 18].map((wch) => ({ wch }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Élèves');
  XLSX.writeFile(wb, 'Modele_import_eleves.xlsx');
}

/** "6eA", "6ème A" and "6e a" are the same class; so are "1ère D" and "1re D". */
export const sameClassName = (a: string, b: string) => {
  const key = (s: string) => normalizeSearchText(s).replace(/\bterminale\b/, 'tle').replace(/(\d)\s*(?:eme|ere|nde|nd|de|re|e)(?![a-z]{2})/g, '$1e').replace(/[^a-z0-9]/g, '');
  return key(a) === key(b);
};
