import { initializeTestEnvironment, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import fs from 'fs';
import { doc, setDoc } from 'firebase/firestore';

export const SID = 'school-1';
export const OWNER = 'boss';
const base = { ownerId: OWNER, schoolId: SID };

export const code = (over = {}) => ({ kind: 'staff', schoolId: SID, schoolName: 'École', role: 'teacher', active: true, ...over });
export const member = (role: string, over = {}) => ({
  schoolId: SID, role, displayName: role, email: `${role}@x.ci`, status: 'active', classIds: [], subjectIds: [], code: 'ENS-AAAA-AAAA', ...over,
});
export const grade = (over = {}) => ({
  ...base, classId: 'c1', studentId: 's1', subjectId: 'm1', parentEmail: '', term: 1, score: 12, scale: 20, remark: '', ...over,
});
export const student = (over = {}) => ({
  ...base, classId: 'c1', matricule: 'M1', firstName: 'Awa', lastName: 'Koné', gender: 'F', dateOfBirth: '2012-01-01',
  parentName: 'P', parentPhone: '', parentEmail: '', parentAccessCode: 'PAR-AAAA-AAAA', ...over,
});
export const payment = (uid: string, over = {}) => ({
  ...base, classId: 'c1', studentId: 's1', feeTypeId: 'f1', label: 'Scolarité', category: 'scolarite', amount: 5000, currency: 'FCFA',
  method: 'cash', reference: '', paidAt: '2026-10-01', payerName: '', receiptNumber: 'REC-1', receivedBy: uid, receivedByName: 'E', status: 'valid',
  createdAtIso: '', ...over,
});
export const expense = (uid: string, over = {}) => ({
  ...base, category: 'fournitures', label: 'Craies', payee: 'Librairie', amount: 12000, currency: 'FCFA', method: 'cash', reference: '', documentNumber: 'F-12',
  paidAt: '2026-10-01', voucherNumber: 'DEP-1', recordedBy: uid, recordedByName: 'E', status: 'valid', createdAtIso: '', ...over,
});
export const movement = (uid: string, over = {}) => ({
  ...base, kind: 'income', account: 'cash', toAccount: '', category: 'don', label: 'Don', payer: 'Mairie', reference: '', amount: 5000, currency: 'FCFA',
  paidAt: '2026-10-01', number: 'MVT-1', recordedBy: uid, recordedByName: 'E', status: 'valid', createdAtIso: '', ...over,
});
export const schoolDoc = {
  ownerId: OWNER, name: 'École', country: 'CI', region: '', drren: '', ief: '', academicYear: '2026-2027', directorName: 'D', currency: 'FCFA',
  type: 'college', closedTerms: [3],
};

export async function setup(projectId: string) {
  const env = await initializeTestEnvironment({
    projectId,
    firestore: { rules: fs.readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  });
  return env;
}

export async function seed(env: RulesTestEnvironment) {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const put = (path: string, data: object) => setDoc(doc(db, path), data);
    await Promise.all([
      put(`schools/${SID}`, schoolDoc),
      put(`schools/school-2`, { ...schoolDoc, ownerId: 'other' }),
      put('accessCodes/ENS-AAAA-AAAA', code()),
      put('accessCodes/ECO-OFFF-OFFF', code({ role: 'accountant', active: false })),
      put('accessCodes/PAR-AAAA-AAAA', code({ kind: 'parent', role: 'parent', studentId: 's1' })),
      put('accessCodes/PAR-BBBB-BBBB', code({ kind: 'parent', role: 'parent', studentId: 's2' })),
      put(`schools/${SID}/members/teach`, member('teacher', { classIds: ['c1'], subjectIds: ['m9'] })),
      put(`schools/${SID}/members/edu`, member('educator')),
      put(`schools/${SID}/members/eco`, member('accountant')),
      put(`schools/${SID}/members/gone`, member('teacher', { classIds: ['c1'], status: 'suspended' })),
      put(`schools/${SID}/parentLinks/mum`, { schoolId: SID, studentIds: ['s1'], lastCode: 'PAR-AAAA-AAAA', lastStudentId: 's1', displayName: 'Mum' }),
      put(`schools/${SID}/students/s1`, student()),
      put(`schools/${SID}/students/s2`, student({ matricule: 'M2' })),
      put(`schools/${SID}/classes/c1`, { ownerId: OWNER, schoolId: SID, name: '6e A', level: 'Collège', teacherName: 'T', academicYear: '2026-2027' }),
      put(`schools/${SID}/grades/g1`, grade()),
      put(`schools/${SID}/grades/g3`, grade({ term: 3 })),
      put(`schools/${SID}/payments/p1`, payment('eco')),
      put(`schools/${SID}/expenses/e1`, expense('eco')),
      put(`schools/${SID}/treasury/t1`, movement('eco')),
      put(`schools/${SID}/payments/p2`, payment('eco', { studentId: 's2' })),
      put(`schools/${SID}/reports/r1`, { ownerId: OWNER, schoolId: SID, studentId: 's1', subjects: [] }),
      put(`schools/${SID}/reports/r2`, { ownerId: OWNER, schoolId: SID, studentId: 's2', subjects: [] }),
      put(`schools/${SID}/feeTypes/f1`, { ownerId: OWNER, schoolId: SID, label: 'Scolarité', amount: 1, classIds: [], installments: [] }),
    ]);
  });
}

export const as = (env: RulesTestEnvironment, uid: string, email = `${uid}@x.ci`) =>
  env.authenticatedContext(uid, { email, email_verified: true }).firestore();
/** Parent who only typed a code: anonymous account, no e-mail. */
export const anon = (env: RulesTestEnvironment, uid: string) => env.authenticatedContext(uid).firestore();
