import { describe, expect, it } from 'vitest';
import type { AppDataset } from '../../src/data/defaultSeed';
import { createInitialDataset } from '../../src/data/defaultSeed';
import type { FeeType, Grade, Member, Payment, SchoolClass, Student, Subject } from '../../src/types';
import { computeAccounts, renewFeeTypes, schoolAccounts } from '../../src/utils/finance';
import { Decision, defaultTarget, followingYear, planYearChange, proposeOutcomes, schoolInYear, yearAt } from '../../src/utils/yearChange';

const own = { ownerId: 'o', schoolId: 's' };
const cls = (id: string, name: string, level = 'Collège') => ({ ...own, id, name, level, grade: name.split(' ')[0], teacherName: 'Prof', academicYear: '2026-2027' }) as SchoolClass;
const student = (id: string, classId: string) => ({ ...own, id, classId, firstName: id, lastName: id, parentAccessCode: 'x' }) as Student;
const grade = (studentId: string, classId: string, score: number) => ({ ...own, id: `g-${studentId}`, studentId, classId, subjectId: `m-${classId}`, term: 1, score, scale: 20, remark: '' }) as Grade;
const fee = (id: string, classIds: string[], amount = 60000) => ({ ...own, id, label: 'Scolarité', category: 'scolarite', amount, classIds, optional: false, installments: [{ label: '1', amount, dueDate: '2026-10-15' }], academicYear: '2026-2027' }) as FeeType;
const pay = (studentId: string, feeTypeId: string, amount: number) => ({ studentId, feeTypeId, amount, status: 'valid', label: 'Scolarité', category: 'scolarite' }) as Payment;

const classes = [cls('a6', '6e A'), cls('b6', '6e B'), cls('a5', '5e A'), cls('a3', '3e A')];
const base = createInitialDataset('o');
const data: AppDataset = {
  ...base,
  school: { ...base.school, id: 's', name: 'Collège', type: 'college', academicYear: '2026-2027', closedTerms: [1, 2, 3] },
  classes,
  subjects: classes.map((c) => ({ ...own, id: `m-${c.id}`, classId: c.id, name: 'Maths', coefficient: 3, scale: 20, teacherName: 'Prof' }) as Subject),
  students: [student('pass', 'a6'), student('fail', 'a6'), student('none', 'a5'), student('exam', 'a3')],
  grades: [grade('pass', 'a6', 14), grade('fail', 'a6', 7), grade('exam', 'a3', 12)],
  members: [{ id: 't', role: 'teacher', classIds: ['a6'], subjectIds: ['m-a5'] } as Member],
  feeTypes: [fee('all', []), fee('six', ['a6'], 5000)],
  payments: [pay('pass', 'all', 60000), pay('pass', 'six', 5000), pay('fail', 'all', 20000)],
};
const proposals = proposeOutcomes(data);
const decisions = new Map<string, Decision>([
  ['pass', { outcome: 'promoted', targetId: 'a5' }],
  ['fail', { outcome: 'repeated', targetId: 'a6' }],
  ['none', { outcome: 'repeated', targetId: 'a5' }],
  ['exam', { outcome: 'left', targetId: '' }],
]);
const options = { newYear: '2027-2028', keepAssignments: true, today: '2027-09-01', nowIso: '2027-09-01T08:00:00.000Z' };
const plan = planYearChange(data, proposals, decisions, options);
const after: AppDataset = { ...data, school: plan.school, classes: plan.classes, subjects: plan.subjects, students: plan.students.filter((s) => !s.archived), members: plan.members };
const gone = plan.students.filter((s) => s.archived);

describe('propositions', () => {
  it('suit la moyenne annuelle, et ne décide pas sans note', () => {
    expect(Object.fromEntries(proposals.map((p) => [p.student.id, p.outcome]))).toEqual({ pass: 'promoted', fail: 'repeated', none: null, exam: 'promoted' });
  });
  it('propose la classe suivante', () => {
    const to = (c: SchoolClass, type: 'college' | 'lycee' | 'groupe', list = classes) => defaultTarget(c, list, type);
    expect(to(classes[0], 'college')).toBe('a5');
    expect(to(classes[3], 'college')).toBe('left');
    expect(to(classes[3], 'lycee')).toBe('');
    const cm2 = cls('cm2', 'CM2', 'Primaire');
    expect(to(cm2, 'groupe', [...classes, cm2])).toBe('');
    const two = [cls('2a', '2nde A', 'Lycée'), cls('2c', '2nde C', 'Lycée'), cls('1a', '1ère A', 'Lycée'), cls('1c', '1ère C', 'Lycée'), cls('td', 'Tle D', 'Lycée')];
    expect(to(two[1], 'lycee', two)).toBe('1c');
    expect(to(two[4], 'lycee', two)).toBe('left');
  });
  it('calcule le libellé suivant', () => expect([followingYear('2026-2027'), followingYear('2026/2027'), followingYear('x')]).toEqual(['2027-2028', '2027/2028', '']));
});

describe('passage', () => {
  it('recopie les classes sans toucher aux anciennes', () => {
    expect(plan.classes).toHaveLength(4);
    expect(new Set([...plan.classes, ...classes].map((c) => c.id)).size).toBe(8);
    expect(plan.closedClasses.every((c) => c.archived && c.academicYear === '2026-2027')).toBe(true);
    expect(plan.classes.every((c) => !c.archived && c.academicYear === '2027-2028')).toBe(true);
    expect(plan.subjects.map((s) => s.coefficient)).toEqual([3, 3, 3, 3]);
  });
  it('place chaque élève et garde son parcours', () => {
    const where = Object.fromEntries(plan.students.map((s) => [s.id, s.archived ? 'parti' : s.className]));
    expect(where).toEqual({ pass: '5e A', fail: '6e A', none: '5e A', exam: 'parti' });
    expect(plan.students[0].history).toEqual([{ year: '2026-2027', classId: 'a6', className: '6e A', annual: 14, base: 20, outcome: 'promoted' }]);
  });
  it('rouvre les périodes et suit les affectations', () => {
    expect(plan.school.closedTerms).toEqual([]);
    const byName = (n: string) => plan.classes.find((c) => c.name === n)!.id;
    expect(plan.members[0].classIds).toEqual([byName('6e A')]);
    expect(plan.members[0].subjectIds).toEqual([plan.subjects.find((s) => s.classId === byName('5e A'))!.id]);
    expect(planYearChange(data, proposals, decisions, { ...options, keepAssignments: false }).members[0]).toMatchObject({ classIds: [], subjectIds: [] });
  });
  it('refuse un élève sans décision', () => {
    expect(() => planYearChange(data, proposals, new Map(), options)).toThrow(/Décision manquante/);
  });
  it('retrouve l’année d’un reçu et d’un bulletin', () => {
    expect([yearAt(plan.school, '2027-03-01T00:00:00Z'), yearAt(plan.school, '2027-10-01T00:00:00Z')]).toEqual(['2026-2027', '2027-2028']);
    expect(schoolInYear(plan.school, '2026-2027').academicYear).toBe('2026-2027');
  });
});

describe('finances après le passage', () => {
  it('reporte les impayés selon la classe de l’année passée, sans refacturer', () => {
    const accounts = computeAccounts(after, '2027-09-02');
    expect(accounts.get('pass')).toMatchObject({ due: 0, balance: 0, lines: [] });
    expect(accounts.get('fail')).toMatchObject({ due: 0, paid: 0, balance: 45000, arrears: 45000, overdue: 45000 });
    expect(accounts.get('none')!.balance).toBe(60000);
  });
  it('garde les anciens élèves tant qu’ils doivent quelque chose', () => {
    expect(schoolAccounts(after, gone).get('exam')!.balance).toBe(60000);
    expect(schoolAccounts({ ...after, payments: [...after.payments, pay('exam', 'all', 60000)] }, gone).has('exam')).toBe(false);
  });
  it('reconduit les lignes sur les nouvelles classes', () => {
    let n = 0;
    const { lines, skipped } = renewFeeTypes(after, plan.closedClasses, () => `n${n++}`);
    expect(skipped).toEqual([]);
    expect(lines[1].classIds).toEqual([plan.classes.find((c) => c.name === '6e A')!.id]);
    expect(lines[0].installments[0].dueDate).toBe('2027-10-15');
    const a = computeAccounts({ ...after, feeTypes: [...after.feeTypes, ...lines] }, '2027-09-02');
    expect(a.get('pass')).toMatchObject({ due: 60000, arrears: 0 });
    expect(a.get('fail')).toMatchObject({ due: 65000, balance: 110000, arrears: 45000 });
    expect(schoolAccounts({ ...after, feeTypes: [...after.feeTypes, ...lines] }, gone).get('exam')!.balance).toBe(60000);
  });
  it('n’élargit jamais une ligne dont la classe a disparu', () => {
    const { lines, skipped } = renewFeeTypes({ ...after, classes: after.classes.filter((c) => c.name !== '6e A') }, plan.closedClasses, () => 'x');
    expect([lines.length, skipped.length]).toEqual([1, 1]);
  });
  it('supporte un second passage', () => {
    const p2 = proposeOutcomes(after);
    const d2 = new Map<string, Decision>(after.students.map((s) => [s.id, { outcome: 'repeated', targetId: s.classId }]));
    const next = planYearChange(after, p2, d2, { ...options, newYear: '2028-2029' });
    expect(next.school.pastYears!.map((y) => y.feeTypeIds)).toEqual([['all', 'six'], []]);
    expect(next.students[0].history).toHaveLength(2);
  });
});
