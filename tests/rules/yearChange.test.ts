import { assertFails, assertSucceeds, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, writeBatch } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { anon, as, grade, OWNER, schoolDoc, seed, setup, SID, student } from './helpers';

let env: RulesTestEnvironment;
beforeAll(async () => { env = await setup('demo-year'); });
beforeEach(() => seed(env));
afterAll(() => env.cleanup());
const S = `schools/${SID}`;
const nextSchool = { ...schoolDoc, academicYear: '2027-2028', closedTerms: [], yearStartedAt: '2027-09-01', pastYears: [{ year: '2026-2027', closedAt: '2027-09-01T08:00:00.000Z', feeTypeIds: ['f1'] }] };

const change = (uid: string, students: number) => {
  const db = as(env, uid);
  const batch = writeBatch(db);
  const cls = { ownerId: OWNER, schoolId: SID, name: '6e A', level: 'Collège', teacherName: 'T' };
  batch.set(doc(db, `${S}/classes/c1`), { ...cls, archived: true }, { merge: true });
  batch.set(doc(db, `${S}/classes/c1new`), { ...cls, academicYear: '2027-2028' });
  for (let i = 0; i < students; i++) batch.set(doc(db, `${S}/students/s${i}`), student({ classId: 'c1new', history: [{ year: '2026-2027', classId: 'c1', className: '6e A', annual: 12, base: 20, outcome: 'repeated' }] }), { merge: true });
  batch.update(doc(db, `${S}/members/teach`), { classIds: ['c1new'], subjectIds: [] });
  batch.set(doc(db, S), nextSchool, { merge: true });
  return batch.commit();
};

describe('passage à l’année suivante', () => {
  it('une grande école passe en une seule opération', async () => {
    await assertSucceeds(change(OWNER, 600));
    const db = as(env, OWNER);
    expect((await getDoc(doc(db, S))).data()?.academicYear).toBe('2027-2028');
    expect((await getDoc(doc(db, `${S}/students/s599`))).data()?.classId).toBe('c1new');
  }, 40000);
  it('réservé au chef d’établissement, sans effet partiel', async () => {
    for (const uid of ['edu', 'eco', 'teach']) await assertFails(change(uid, 2));
    expect((await getDoc(doc(as(env, OWNER), `${S}/students/s1`))).data()?.classId).toBe('c1');
  });
  it('ensuite, l’enseignant n’écrit plus dans l’ancienne classe', async () => {
    await change(OWNER, 3);
    const db = as(env, 'teach');
    await assertFails(setDoc(doc(db, `${S}/grades/g1`), grade({ score: 19 })));
    await assertSucceeds(setDoc(doc(db, `${S}/grades/n1`), grade({ classId: 'c1new', subjectId: 'm1new', term: 3 })));
  });
  it('le parent garde les bulletins de l’an passé', async () => {
    await change(OWNER, 3);
    await assertSucceeds(getDoc(doc(anon(env, 'mum'), `${S}/reports/r1`)));
  });
});
