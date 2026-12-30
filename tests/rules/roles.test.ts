import { assertFails, assertSucceeds, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDocs, query, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { anon, as, code, expense, grade, movement, OWNER, payment, schoolDoc, seed, setup, SID, student } from './helpers';

let env: RulesTestEnvironment;
beforeAll(async () => { env = await setup('demo-roles'); });
beforeEach(() => seed(env));
afterAll(() => env.cleanup());
const S = `schools/${SID}`;

describe('notes', () => {
  it('l’enseignant note ses classes et matières seulement', async () => {
    const db = as(env, 'teach');
    await assertSucceeds(setDoc(doc(db, `${S}/grades/n1`), grade()));
    await assertSucceeds(setDoc(doc(db, `${S}/grades/n2`), grade({ classId: 'c2', subjectId: 'm9' })));
    await assertFails(setDoc(doc(db, `${S}/grades/n3`), grade({ classId: 'c2' })));
    await assertFails(setDoc(doc(db, `${S}/grades/n4`), grade({ score: 21 })));
  });
  it('période clôturée : plus aucune écriture', async () => {
    const db = as(env, 'teach');
    await assertFails(setDoc(doc(db, `${S}/grades/n1`), grade({ term: 3 })));
    await assertFails(updateDoc(doc(db, `${S}/grades/g3`), { score: 5 }));
    await assertFails(deleteDoc(doc(db, `${S}/grades/g3`)));
  });
  it('chef, éducateur, économe et compte suspendu ne changent pas une note', async () => {
    for (const uid of ['boss', 'edu', 'eco', 'gone']) {
      await assertFails(updateDoc(doc(as(env, uid), `${S}/grades/g1`), { score: 20 }));
      await assertFails(setDoc(doc(as(env, uid), `${S}/grades/n1`), grade()));
    }
  });
  it('permutation : la note change de classe, pas de valeur', async () => {
    const ref = doc(as(env, 'edu'), `${S}/grades/g1`);
    await assertFails(updateDoc(ref, { classId: 'c2', subjectId: 'm2', score: 20 }));
    await assertSucceeds(updateDoc(ref, { classId: 'c2', subjectId: 'm2' }));
  });
  it('import initial par le chef, marqué comme tel', async () => {
    await assertSucceeds(setDoc(doc(as(env, 'boss'), `${S}/grades/n1`), grade({ imported: true })));
  });
});

describe('finances', () => {
  it('seul l’économe encaisse, en son nom', async () => {
    await assertSucceeds(setDoc(doc(as(env, 'eco'), `${S}/payments/n1`), payment('eco')));
    await assertFails(setDoc(doc(as(env, 'eco'), `${S}/payments/n2`), payment('boss')));
    for (const uid of ['boss', 'edu', 'teach']) await assertFails(setDoc(doc(as(env, uid), `${S}/payments/n3`), payment(uid)));
    await assertFails(setDoc(doc(anon(env, 'mum'), `${S}/payments/n4`), payment('mum')));
  });
  it('un encaissement ne se modifie pas, il s’annule avec motif', async () => {
    const ref = doc(as(env, 'eco'), `${S}/payments/p1`);
    await assertFails(updateDoc(ref, { amount: 1 }));
    await assertFails(deleteDoc(ref));
    await assertFails(updateDoc(ref, { status: 'cancelled', cancelReason: '' }));
    await assertSucceeds(updateDoc(ref, { status: 'cancelled', cancelReason: 'Erreur de saisie' }));
    await assertFails(updateDoc(ref, { status: 'valid' }));
  });
  it('seul l’économe enregistre une dépense, complète et en son nom', async () => {
    const db = as(env, 'eco');
    await assertSucceeds(setDoc(doc(db, `${S}/expenses/n1`), expense('eco')));
    for (const over of [{ recordedBy: 'boss' }, { amount: 0 }, { amount: -5 }, { payee: '' }, { label: '' }, { category: '' }, { method: 'troc' }, { status: 'cancelled' }, { schoolId: 'school-2' }]) {
      await assertFails(setDoc(doc(db, `${S}/expenses/n2`), expense('eco', over)));
    }
    for (const uid of ['boss', 'edu', 'teach']) await assertFails(setDoc(doc(as(env, uid), `${S}/expenses/n3`), expense(uid)));
  });
  it('une dépense ne se modifie pas, elle s’annule avec motif', async () => {
    const ref = doc(as(env, 'eco'), `${S}/expenses/e1`);
    await assertFails(updateDoc(ref, { amount: 1 }));
    await assertFails(deleteDoc(ref));
    await assertFails(updateDoc(ref, { status: 'cancelled', cancelReason: '' }));
    await assertFails(updateDoc(ref, { status: 'cancelled', cancelReason: 'Erreur', amount: 1 }));
    await assertFails(updateDoc(doc(as(env, 'boss'), `${S}/expenses/e1`), { status: 'cancelled', cancelReason: 'Erreur' }));
    await assertSucceeds(updateDoc(ref, { status: 'cancelled', cancelReason: 'Erreur de saisie' }));
    await assertFails(updateDoc(ref, { status: 'valid' }));
  });
  it('les dépenses restent entre le chef et l’économe', async () => {
    for (const uid of ['boss', 'eco']) await assertSucceeds(getDocs(collection(as(env, uid), `${S}/expenses`)));
    for (const db of [as(env, 'edu'), as(env, 'teach'), anon(env, 'mum'), as(env, 'other')]) await assertFails(getDocs(collection(db, `${S}/expenses`)));
  });
  it('caisse et banque : saisie par l’économe seul, cohérente', async () => {
    const db = as(env, 'eco');
    const good = [{}, { kind: 'opening', amount: 0, payer: '', category: '' }, { kind: 'transfer', toAccount: 'bank', payer: '', category: '' }];
    for (const [i, over] of good.entries()) await assertSucceeds(setDoc(doc(db, `${S}/treasury/n${i}`), movement('eco', over)));
    const bad = [{ amount: 0 }, { amount: -1 }, { account: 'poche' }, { payer: '' }, { toAccount: 'bank' }, { kind: 'transfer', toAccount: 'cash' }, { kind: 'transfer', toAccount: '' }, { kind: 'transfer', toAccount: 'bank', amount: 0 }, { kind: 'pret' }, { recordedBy: 'boss' }, { status: 'cancelled' }];
    for (const over of bad) await assertFails(setDoc(doc(db, `${S}/treasury/x`), movement('eco', over)));
    for (const uid of ['boss', 'edu', 'teach']) await assertFails(setDoc(doc(as(env, uid), `${S}/treasury/x`), movement(uid)));
  });
  it('caisse et banque : annulation avec motif, lecture réservée', async () => {
    const ref = doc(as(env, 'eco'), `${S}/treasury/t1`);
    await assertFails(updateDoc(ref, { amount: 1 }));
    await assertFails(deleteDoc(ref));
    await assertFails(updateDoc(ref, { status: 'cancelled', cancelReason: '' }));
    await assertSucceeds(updateDoc(ref, { status: 'cancelled', cancelReason: 'Erreur' }));
    await assertFails(updateDoc(ref, { status: 'valid' }));
    await assertSucceeds(getDocs(collection(as(env, 'boss'), `${S}/treasury`)));
    for (const db of [as(env, 'edu'), as(env, 'teach'), anon(env, 'mum'), as(env, 'other')]) await assertFails(getDocs(collection(db, `${S}/treasury`)));
  });
  it('enseignants et éducateurs ne voient pas la caisse ; le chef la voit', async () => {
    await assertFails(getDocs(collection(as(env, 'teach'), `${S}/payments`)));
    await assertFails(getDocs(collection(as(env, 'edu'), `${S}/payments`)));
    await assertSucceeds(getDocs(collection(as(env, 'boss'), `${S}/payments`)));
    await assertFails(getDocs(collection(as(env, 'eco'), `${S}/grades`)));
  });
});

describe('vie de l’établissement', () => {
  it('le chef modifie l’école, pas les autres', async () => {
    await assertSucceeds(updateDoc(doc(as(env, 'boss'), S), { name: 'Nouveau nom', logo: 'data:image/png;base64,AA' }));
    await assertFails(updateDoc(doc(as(env, 'edu'), S), { name: 'X' }));
    await assertFails(updateDoc(doc(as(env, 'boss'), S), { ownerId: 'edu' }));
    await assertSucceeds(setDoc(doc(as(env, 'z'), 'schools/school-z'), { ...schoolDoc, ownerId: 'z' }));
  });
  it('inscription avec code parent en un seul lot', async () => {
    const db = as(env, 'edu');
    const b = writeBatch(db);
    b.set(doc(db, `${S}/students/s5`), student({ parentAccessCode: 'PAR-EEEE-EEEE' }));
    b.set(doc(db, 'accessCodes/PAR-EEEE-EEEE'), code({ kind: 'parent', role: 'parent', studentId: 's5' }));
    await assertSucceeds(b.commit());
    await assertFails(setDoc(doc(as(env, 'teach'), `${S}/students/s6`), student()));
  });
  it('appel : éducateur et enseignant ; publication : chef et éducateur', async () => {
    const att = { ownerId: OWNER, schoolId: SID, classId: 'c1', studentId: 's1', parentEmail: '', date: '2026-10-01', status: 'absent', reason: '', alertSentSms: false, alertSentEmail: false };
    await assertSucceeds(setDoc(doc(as(env, 'edu'), `${S}/attendance/a1`), att));
    await assertSucceeds(setDoc(doc(as(env, 'teach'), `${S}/attendance/a2`), att));
    await assertFails(setDoc(doc(as(env, 'boss'), `${S}/attendance/a3`), att));
    const rep = { ownerId: OWNER, schoolId: SID, studentId: 's1', subjects: [] };
    await assertSucceeds(setDoc(doc(as(env, 'boss'), `${S}/reports/n1`), rep));
    await assertFails(setDoc(doc(as(env, 'teach'), `${S}/reports/n2`), rep));
  });
  it('messages : chacun signe de son vrai rôle', async () => {
    const msg = (senderUid: string, senderRole: string, studentId = 's1') => ({ ownerId: OWNER, schoolId: SID, studentId, parentEmail: '', senderUid, senderName: 'N', senderRole, text: 'Bonjour', createdAt: '' });
    await assertSucceeds(setDoc(doc(anon(env, 'mum'), `${S}/messages/1`), msg('mum', 'parent')));
    await assertFails(setDoc(doc(anon(env, 'mum'), `${S}/messages/2`), msg('mum', 'parent', 's2')));
    await assertFails(setDoc(doc(anon(env, 'mum'), `${S}/messages/3`), msg('mum', 'director')));
    await assertSucceeds(setDoc(doc(as(env, 'edu'), `${S}/messages/4`), msg('edu', 'educator')));
    await assertFails(setDoc(doc(as(env, 'edu'), `${S}/messages/5`), msg('edu', 'teacher')));
  });
  it('l’enseignant lit les élèves de ses classes', async () => {
    await assertSucceeds(getDocs(query(collection(as(env, 'teach'), `${S}/students`), where('classId', 'in', ['c1']))));
  });
});
