import { assertFails, assertSucceeds, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { anon, as, code, member, seed, setup, SID, student } from './helpers';

let env: RulesTestEnvironment;
beforeAll(async () => { env = await setup('demo-access'); });
beforeEach(() => seed(env));
afterAll(() => env.cleanup());
const S = `schools/${SID}`;

describe('codes et adhésion', () => {
  it('un code valide donne exactement son rôle', async () => {
    const db = as(env, 'new');
    const m = member('teacher', { email: 'new@x.ci' });
    await assertFails(setDoc(doc(db, `${S}/members/new`), { ...m, role: 'accountant' }));
    await assertFails(setDoc(doc(db, `${S}/members/new`), { ...m, classIds: ['c1'] }));
    await assertFails(setDoc(doc(db, `${S}/members/new`), { ...m, code: 'ENS-ZZZZ-ZZZZ' }));
    await assertFails(setDoc(doc(db, `schools/school-2/members/new`), { ...m, schoolId: 'school-2' }));
    await assertSucceeds(setDoc(doc(db, `${S}/members/new`), m));
  });
  it('un code désactivé ou un compte anonyme ne rejoint pas le personnel', async () => {
    await assertFails(setDoc(doc(as(env, 'x'), `${S}/members/x`), member('accountant', { email: 'x@x.ci', code: 'ECO-OFFF-OFFF' })));
    await assertFails(setDoc(doc(anon(env, 'x'), `${S}/members/x`), member('teacher')));
  });
  it('les codes se vérifient mais ne se parcourent pas', async () => {
    await assertSucceeds(getDoc(doc(anon(env, 'x'), 'accessCodes/PAR-AAAA-AAAA')));
    await assertFails(getDocs(collection(as(env, 'x'), 'accessCodes')));
    await assertFails(getDocs(query(collection(as(env, 'teach'), 'accessCodes'), where('schoolId', '==', SID))));
    await assertSucceeds(getDocs(query(collection(as(env, 'boss'), 'accessCodes'), where('schoolId', '==', SID))));
  });
  it('seul le chef crée un code du personnel ; l’éducateur crée un code parent', async () => {
    await assertFails(setDoc(doc(as(env, 'edu'), 'accessCodes/ENS-CCCC-CCCC'), code()));
    await assertFails(setDoc(doc(as(env, 'boss'), 'accessCodes/ENS-CCCC-CCCC'), code({ schoolId: 'school-2' })));
    await assertSucceeds(setDoc(doc(as(env, 'boss'), 'accessCodes/ENS-CCCC-CCCC'), code()));
    await assertSucceeds(setDoc(doc(as(env, 'edu'), 'accessCodes/PAR-CCCC-CCCC'), code({ kind: 'parent', role: 'parent', studentId: 's2' })));
  });
  it('un membre ne modifie pas ses propres droits', async () => {
    await assertFails(updateDoc(doc(as(env, 'teach'), `${S}/members/teach`), { classIds: ['c1', 'c2'] }));
    await assertFails(updateDoc(doc(as(env, 'gone'), `${S}/members/gone`), { status: 'active' }));
    await assertSucceeds(updateDoc(doc(as(env, 'boss'), `${S}/members/teach`), { status: 'suspended' }));
  });
});

describe('parents', () => {
  const link = (over = {}) => ({ schoolId: SID, studentIds: ['s1'], lastCode: 'PAR-AAAA-AAAA', lastStudentId: 's1', displayName: '', ...over });
  it('le code ouvre un seul élève', async () => {
    const db = anon(env, 'dad');
    await assertFails(setDoc(doc(db, `${S}/parentLinks/dad`), link({ studentIds: ['s2'], lastStudentId: 's2' })));
    await assertFails(setDoc(doc(db, `${S}/parentLinks/dad`), link({ studentIds: ['s1', 's2'] })));
    await assertSucceeds(setDoc(doc(db, `${S}/parentLinks/dad`), link()));
    await assertFails(setDoc(doc(db, `${S}/parentLinks/dad`), link({ studentIds: ['s1', 's2'] })));
    await assertSucceeds(setDoc(doc(db, `${S}/parentLinks/dad`), link({ studentIds: ['s1', 's2'], lastCode: 'PAR-BBBB-BBBB', lastStudentId: 's2' })));
  });
  it('le parent voit les données de son enfant, et rien d’autre', async () => {
    const db = anon(env, 'mum');
    await assertSucceeds(getDoc(doc(db, S)));
    await assertSucceeds(getDoc(doc(db, `${S}/students/s1`)));
    await assertFails(getDoc(doc(db, `${S}/students/s2`)));
    await assertFails(getDocs(collection(db, `${S}/students`)));
    for (const c of ['reports', 'payments', 'attendance', 'messages', 'notifications', 'feeAdjustments', 'fees']) {
      await assertSucceeds(getDocs(query(collection(db, `${S}/${c}`), where('studentId', '==', 's1'))));
      await assertFails(getDocs(query(collection(db, `${S}/${c}`), where('studentId', '==', 's2'))));
      await assertFails(getDocs(collection(db, `${S}/${c}`)));
    }
    await assertFails(getDocs(query(collection(db, `${S}/grades`), where('studentId', '==', 's1'))));
  });
  it('l’école peut retirer un accès parent mais pas en ajouter', async () => {
    const ref = doc(as(env, 'edu'), `${S}/parentLinks/mum`);
    await assertFails(updateDoc(ref, { studentIds: ['s1', 's2'] }));
    await assertSucceeds(updateDoc(ref, { studentIds: [] }));
    await assertFails(getDoc(doc(anon(env, 'mum'), `${S}/students/s1`)));
  });
});

describe('étrangers', () => {
  it('aucun accès sans lien avec l’école', async () => {
    for (const uid of ['x', 'other', 'gone']) {
      const db = as(env, uid);
      await assertFails(getDoc(doc(db, S)));
      await assertFails(getDocs(collection(db, `${S}/students`)));
      await assertFails(setDoc(doc(db, `${S}/students/s9`), student()));
    }
  });
});
