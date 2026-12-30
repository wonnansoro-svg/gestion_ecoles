import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { recomputeSubject } from '../../src/components/roles/EvaluationsView';
import type { Evaluation, Grade, SchoolClass, Student, Subject } from '../../src/types';
import { parseDate, readStudentFile, sameClassName } from '../../src/utils/studentImport';
import { planTransfer } from '../../src/utils/transfer';

const own = { ownerId: 'o', schoolId: 's' };
const cls = (id: string) => ({ ...own, id, name: id, level: 'Collège', teacherName: `Prof ${id}`, academicYear: '2026-2027' }) as SchoolClass;
const subject = (id: string, classId: string, name: string, coefficient = 2) => ({ ...own, id, classId, name, coefficient, scale: 20 }) as Subject;
const student = { ...own, id: 'st', classId: 'A', firstName: 'Aya', lastName: 'KOUASSI', parentEmail: '' } as Student;
const grade = (subjectId: string, score: number, extra: Partial<Grade> = {}) =>
  ({ ...own, id: `g-${subjectId}`, classId: 'A', studentId: 'st', subjectId, term: 1, score, scale: 20, remark: '', parentEmail: '', ...extra }) as Grade;
const evaluation = (id: string, score: number, weight: number, scale = 20) =>
  ({ ...own, id, classId: 'A', subjectId: 'mA', term: 1, label: id, date: '2026-10-01', weight, scale, scores: { st: score } }) as Evaluation;

describe('student import', () => {
  it('reads French dates and phone numbers from CSV', async () => {
    const csv = '\ufeffNom;Prénoms;Sexe;Date de naissance;Classe;Téléphone parent\nKOUASSI;Aya;F;05/09/2014;6e A;0700000001';
    const { students, problems } = await readStudentFile(new Blob([csv]));
    expect(problems).toEqual([]);
    expect(students[0]).toMatchObject({ lastName: 'KOUASSI', firstName: 'Aya', dateOfBirth: '2014-09-05', parentPhone: '0700000001', className: '6e A' });
  });
  it('reads Excel serial dates and restores the zero of numeric phones', async () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Nom', 'Prénoms', 'Sexe', 'Date de naissance', 'Téléphone parent'], ['YAO', 'Koffi', 'M', 41887, 700000002]]));
    const { students } = await readStudentFile(new Blob([XLSX.write(wb, { type: 'array', bookType: 'xlsx' })]));
    expect(students[0]).toMatchObject({ gender: 'M', dateOfBirth: '2014-09-05', parentPhone: '0700000002' });
  });
  it('refuses impossible dates', () => expect(parseDate('45/13/2014')).toBe(''));
});

describe('assessments', () => {
  it('weights assessments and brings them to the subject scale', () => {
    const { save } = recomputeSubject(subject('mA', 'A', 'Maths'), 20, 1, [student], [evaluation('d1', 12, 2), evaluation('i1', 9, 1, 10)], [], () => 'ok');
    expect(save[0].score).toBe(14); // (12×2 + 18×1) / 3
  });
  it('removes a computed average without assessment, keeps one typed directly', () => {
    const run = (g: Grade) => recomputeSubject(subject('mA', 'A', 'Maths'), 20, 1, [student], [], [g], () => '');
    expect(run(grade('mA', 12, { details: [{ label: 'd', score: 12, scale: 20, weight: 1 }] })).remove).toEqual(['g-mA']);
    expect(run(grade('mA', 12)).remove).toEqual([]);
  });
});

describe('transfer', () => {
  const subjects = [subject('mA', 'A', 'Maths'), subject('lA', 'A', 'Latin'), subject('mB', 'B', 'maths', 3)];
  const plan = planTransfer(student, cls('A'), cls('B'), subjects, [grade('mA', 14), grade('lA', 9)], { date: '2026-11-02', reason: '', byName: 'x' });
  it('moves grades to the same subject and reports the others', () => {
    expect(plan.student).toMatchObject({ classId: 'B', className: 'B' });
    expect(plan.grades).toHaveLength(1);
    expect(plan.grades[0]).toMatchObject({ classId: 'B', subjectId: 'mB', coefficient: 3, score: 14 });
    expect(plan.lostSubjects).toEqual(['Latin']);
  });
  it('keeps the former average when the new class adds an assessment', () => {
    const { save } = recomputeSubject(subjects[2], 20, 1, [plan.student], [{ ...evaluation('d2', 10, 1), subjectId: 'mB', classId: 'B' }], plan.grades, () => '');
    expect(save[0].score).toBe(12);
  });
});

describe('nom de classe dans un fichier importé', () => {
  it('reconnaît les écritures courantes sans confondre les classes', () => {
    for (const [a, b] of [['6e A', '6eA'], ['6e A', '6ème a'], ['6e A', '6 eme A'], ['1re D', '1ère D'], ['2nde C', '2de C'], ['Tle A', 'Terminale A'], ['CP1', 'cp 1'], ['CM2 B', 'CM2-B']]) expect([a, b, sameClassName(a, b)]).toEqual([a, b, true]);
    for (const [a, b] of [['6e A', '6e B'], ['6e A', '5e A'], ['CP1', 'CP2'], ['CE1', 'CE2'], ['CM1', 'CE1'], ['1re A', '1re D']]) expect([a, b, sameClassName(a, b)]).toEqual([a, b, false]);
  });
});
