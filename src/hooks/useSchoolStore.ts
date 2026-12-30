import {
  arrayRemove,
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  QueryConstraint,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppDataset, createInitialDataset, isDemoRecord, isDemoSchool } from '../data/defaultSeed';
import { db } from '../firebase';
import {
  AccessCode,
  AttendanceRecord,
  Evaluation,
  Expense,
  FeeAdjustment,
  FeeType,
  Grade,
  Member,
  NotificationLog,
  Payment,
  PublishedReport,
  Role,
  School,
  SchoolClass,
  SchoolMessage,
  StaffRole,
  Student,
  Subject,
  Transfer,
  TreasuryMovement,
  Workspace,
} from '../types';
import { generateAccessCode, isStrongCode } from '../utils/roles';
import type { YearPlan } from '../utils/yearChange';

/** Placeholder stored by the first versions for fields left empty. */
const SCHOOL_PLACEHOLDER = '—';
const LEGACY_QUEUE_KEY = 'edunote_pending_ops_v1';

/** Fields to write. A school of the first versions may have no name yet: a blank one is refused, so leave it as it is. */
function schoolData({ id: _id, name, ...rest }: School): Record<string, unknown> {
  return name.trim() ? { ...rest, name } : rest;
}

type ListName = Exclude<keyof AppDataset, 'school'>;
type Write = { path: string; data?: Record<string, unknown>; remove?: boolean; update?: boolean; replace?: boolean };

/** Whole-school lists of each profile. Teachers get grades and students through their classes. */
const LISTS: Record<Exclude<Role, 'parent'>, ListName[]> = {
  director: ['classes', 'subjects', 'students', 'fees', 'messages', 'notifications', 'feeTypes', 'feeAdjustments', 'payments', 'expenses', 'treasury', 'transfers', 'reports', 'members'],
  educator: ['classes', 'subjects', 'students', 'messages', 'notifications', 'transfers', 'reports'],
  teacher: ['classes', 'subjects'],
  accountant: ['classes', 'students', 'fees', 'feeTypes', 'feeAdjustments', 'payments', 'expenses', 'treasury', 'notifications'],
};
/** Read class by class, so that closed years are not downloaded again every day. */
const CLASS_LISTS: ListName[] = ['grades', 'attendance'];
const TEACHER_CLASS_LISTS: ListName[] = ['students', 'grades', 'attendance', 'evaluations'];
/** Lists a parent reads one child at a time. */
const CHILD_LISTS: ListName[] = ['reports', 'attendance', 'fees', 'feeAdjustments', 'payments', 'messages', 'notifications'];

const chunk = <T,>(items: T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));

export function useSchoolStore(workspace: Workspace, user: User, onWriteError: (message: string) => void) {
  const { schoolId, role } = workspace;
  const [school, setSchool] = useState<School | null>(null);
  const [denied, setDenied] = useState(false);
  const [member, setMember] = useState<Member | null>(null);
  const [childIds, setChildIds] = useState<string[] | null>(null);
  /** Listener key → items; several listeners can feed the same list. */
  const [parts, setParts] = useState<Record<string, { list: ListName; items: { id: string }[] }>>({});
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const errorRef = useRef(onWriteError);
  errorRef.current = onWriteError;

  /** Live listener. Local writes show at once, even offline: Firestore keeps and replays them. */
  const listen = useCallback(
    (key: string, list: ListName, path: string, constraints: QueryConstraint[] = []) => {
      const unsub = onSnapshot(
        query(collection(db, path), ...constraints),
        { includeMetadataChanges: true },
        (snap) => {
          setPending((p) => (!!p[key] === snap.metadata.hasPendingWrites ? p : { ...p, [key]: snap.metadata.hasPendingWrites }));
          setParts((prev) => {
            if (prev[key] && snap.docChanges().length === 0) return prev;
            const items = snap.docs.map((d) => ({ ...d.data(), id: d.id })).filter((i) => !isDemoRecord(i));
            return { ...prev, [key]: { list, items } };
          });
        },
        (err) => console.warn(`Lecture refusée : ${path}`, err.code)
      );
      return () => {
        unsub();
        setParts(({ [key]: _gone, ...rest }) => rest);
        setPending(({ [key]: _gone, ...rest }) => rest);
      };
    },
    []
  );

  // School details and own rights
  useEffect(() => {
    const unsubs = [
      onSnapshot(
        doc(db, 'schools', schoolId),
        (snap) => {
          if (!snap.exists()) return;
          const s = { ...snap.data(), id: snap.id } as School;
          const demo = isDemoSchool(s);
          const clean = (v: string | undefined) => (!v || v === SCHOOL_PLACEHOLDER || demo ? '' : v);
          setDenied(false);
          setSchool({
            ...s,
            name: clean(s.name),
            region: clean(s.region),
            drren: clean(s.drren),
            ief: clean(s.ief),
            directorName: clean(s.directorName),
            country: !s.country || s.country === SCHOOL_PLACEHOLDER ? 'Côte d’Ivoire' : s.country,
          });
        },
        () => setDenied(true)
      ),
    ];
    if (role === 'parent') {
      unsubs.push(
        onSnapshot(
          doc(db, 'schools', schoolId, 'parentLinks', user.uid),
          (snap) => setChildIds((snap.data()?.studentIds as string[]) ?? []),
          () => setChildIds([])
        )
      );
    } else if (role !== 'director') {
      unsubs.push(
        onSnapshot(
          doc(db, 'schools', schoolId, 'members', user.uid),
          (snap) => {
            setMember(snap.exists() ? ({ ...snap.data(), id: snap.id } as Member) : null);
            setDenied(!snap.exists() || snap.data().status !== 'active');
          },
          () => setDenied(true)
        )
      );
    }
    return () => unsubs.forEach((u) => u());
  }, [schoolId, role, user.uid]);

  const ready = !!school && !denied;

  useEffect(() => {
    if (!ready || role === 'parent') return;
    const unsubs = LISTS[role].map((list) => listen(list, list, `schools/${schoolId}/${list}`));
    if (role === 'director') {
      unsubs.push(listen('accessCodes', 'accessCodes', 'accessCodes', [where('schoolId', '==', schoolId), where('kind', '==', 'staff')]));
    }
    return () => unsubs.forEach((u) => u());
  }, [ready, role, schoolId, listen]);

  const allClasses = parts.classes?.items as SchoolClass[] | undefined;
  const openClassKey = useMemo(
    () => (role === 'director' || role === 'educator' ? (allClasses ?? []).filter((c) => !c.archived).map((c) => c.id).sort().join(',') : ''),
    [role, allClasses]
  );
  useEffect(() => {
    if (!ready || !openClassKey) return;
    const unsubs = chunk(openClassKey.split(','), 30).flatMap((ids, i) =>
      CLASS_LISTS.map((list) => listen(`${list}#${i}`, list, `schools/${schoolId}/${list}`, [where('classId', 'in', ids)]))
    );
    return () => unsubs.forEach((u) => u());
  }, [ready, openClassKey, schoolId, listen]);

  // Teacher: only the classes held or taught
  const allSubjects = parts.subjects?.items as Subject[] | undefined;
  const taughtKey = useMemo(() => {
    if (role !== 'teacher' || !member || !allSubjects) return '';
    const ids = new Set(member.classIds);
    allSubjects.forEach((s) => member.subjectIds.includes(s.id) && ids.add(s.classId));
    return [...ids].sort().join(',');
  }, [role, member, allSubjects]);

  useEffect(() => {
    if (!ready || !taughtKey) return;
    // "in" accepts 30 values at most.
    const unsubs = chunk(taughtKey.split(','), 30).flatMap((ids, i) =>
      TEACHER_CLASS_LISTS.map((list) => listen(`${list}#${i}`, list, `schools/${schoolId}/${list}`, [where('classId', 'in', ids)]))
    );
    return () => unsubs.forEach((u) => u());
  }, [ready, taughtKey, schoolId, listen]);

  const taughtStudents = role === 'teacher' ? Object.entries(parts).filter(([k]) => k.startsWith('students#')).flatMap(([, p]) => p.items.map((s) => s.id)).sort().join(',') : '';
  useEffect(() => {
    if (!taughtStudents) return;
    const unsubs = chunk(taughtStudents.split(','), 30).map((ids, i) =>
      listen(`messages#${i}`, 'messages', `schools/${schoolId}/messages`, [where('studentId', 'in', ids)])
    );
    return () => unsubs.forEach((u) => u());
  }, [taughtStudents, schoolId, listen]);

  // Parent: one set of listeners per child
  const childKey = childIds?.join(',') ?? '';
  useEffect(() => {
    if (!ready || role !== 'parent' || !childKey) return;
    const unsubs = childKey.split(',').flatMap((id) => [
      onSnapshot(
        doc(db, 'schools', schoolId, 'students', id),
        (snap) => {
          if (snap.exists()) setParts((p) => ({ ...p, [`students#${id}`]: { list: 'students', items: [{ ...snap.data(), id }] } }));
        },
        () => undefined
      ),
      ...CHILD_LISTS.map((list) => listen(`${list}#${id}`, list, `schools/${schoolId}/${list}`, [where('studentId', '==', id)])),
    ]);
    unsubs.push(listen('feeTypes', 'feeTypes', `schools/${schoolId}/feeTypes`));
    return () => unsubs.forEach((u) => u());
  }, [ready, role, childKey, schoolId, listen]);

  const { dataset, archivedStudents, past } = useMemo(() => {
    const data = createInitialDataset();
    if (school) data.school = school;
    const lists = data as unknown as Record<ListName, unknown[]>;
    for (const { list, items } of Object.values(parts)) lists[list] = [...lists[list], ...items];
    const archived = data.students.filter((s) => s.archived);
    // Parents keep the file of a child who finished: report cards and receipts stay useful.
    data.students = data.students.filter((s) => !s.archived || (role === 'parent' && !!s.history?.length));
    const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'fr', { numeric: true });
    data.classes.sort(byName);
    const closed = new Set(data.classes.filter((c) => c.archived).map((c) => c.id));
    const pastData = { classes: data.classes.filter((c) => c.archived), subjects: data.subjects.filter((s) => closed.has(s.classId)) };
    data.classes = data.classes.filter((c) => !c.archived);
    data.subjects = data.subjects.filter((s) => !closed.has(s.classId));
    if (role === 'teacher') {
      const mine = new Set(taughtKey.split(','));
      data.classes = data.classes.filter((c) => mine.has(c.id));
      data.subjects = data.subjects.filter((s) => mine.has(s.classId));
    }
    data.payments.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
    data.notifications.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    data.transfers.sort((a, b) => b.date.localeCompare(a.date));
    return { dataset: data, archivedStudents: archived, past: pastData };
  }, [parts, school, role, taughtKey]);

  // ---------- Writes ----------
  const commit = useCallback(
    async (writes: Write[], atomic = false) => {
      try {
        for (const group of atomic ? [writes] : chunk(writes, 400)) {
          const batch = writeBatch(db);
          for (const w of group) {
            const ref = doc(db, w.path);
            if (w.remove) batch.delete(ref);
            else if (w.update) batch.update(ref, { ...w.data, updatedAt: serverTimestamp() });
            else if (w.replace) batch.set(ref, { ...w.data, updatedAt: serverTimestamp() });
            else batch.set(ref, { ...w.data, updatedAt: serverTimestamp() }, { merge: true });
          }
          const done = batch.commit();
          // Offline, the promise only settles after reconnection: the local cache already has the write.
          if (navigator.onLine) await done;
          else done.catch((err) => reportError(err));
        }
        return true;
      } catch (err) {
        reportError(err);
        return false;
      }
      function reportError(err: unknown) {
        console.warn('Écriture refusée', err);
        errorRef.current(
          (err as { code?: string }).code === 'permission-denied'
            ? 'Modification refusée : votre profil n’a pas ce droit, ou la période est clôturée.'
            : 'Enregistrement impossible. Vérifiez la connexion et réessayez.'
        );
      }
    },
    []
  );

  const ownerId = school?.ownerId ?? '';
  const toWrite = useCallback(
    <T extends { id: string }>(list: ListName, item: T): Write => {
      const { id, ...data } = item;
      return { path: `schools/${schoolId}/${list}/${id}`, data: { ...data, ownerId, schoolId } };
    },
    [schoolId, ownerId]
  );
  const save = useCallback((list: ListName, ...items: { id: string }[]) => commit(items.map((i) => toWrite(list, i))), [commit, toWrite]);
  const remove = useCallback((list: ListName, id: string) => commit([{ path: `schools/${schoolId}/${list}/${id}`, remove: true }]), [commit, schoolId]);

  const parentCodeWrite = useCallback(
    (code: string, studentId: string): Write => ({
      path: `accessCodes/${code}`,
      data: { kind: 'parent', role: 'parent', studentId, schoolId, schoolName: school?.name ?? '', active: true },
    }),
    [schoolId, school?.name]
  );

  const actions = useMemo(
    () => ({
      updateSchool: async (next: School) => {
        return commit([{ path: `schools/${schoolId}`, data: schoolData(next) }]);
      },
      /** One single batch: the whole school changes year, or nothing does. */
      changeYear: (plan: YearPlan) => {
        const data = schoolData(plan.school);
        return commit(
          [
            ...plan.closedClasses.map((c) => toWrite('classes', c)),
            ...plan.classes.map((c) => toWrite('classes', c)),
            ...plan.subjects.map((s) => toWrite('subjects', s)),
            ...plan.students.map((s) => toWrite('students', s)),
            ...plan.members.map((m) => ({ path: `schools/${schoolId}/members/${m.id}`, update: true, data: { classIds: m.classIds, subjectIds: m.subjectIds } })),
            { path: `schools/${schoolId}`, data },
          ],
          true
        );
      },
      /** Grades of a closed class, read on demand. */
      loadPastGrades: async (classId: string): Promise<Grade[]> => {
        const snap = await getDocs(query(collection(db, `schools/${schoolId}/grades`), where('classId', '==', classId)));
        return snap.docs.map((d) => ({ ...(d.data() as Grade), id: d.id }));
      },
      saveClasses: (...c: SchoolClass[]) => save('classes', ...c),
      deleteClass: (c: SchoolClass, subjectIds: string[]) =>
        commit([
          { path: `schools/${schoolId}/classes/${c.id}`, remove: true },
          ...subjectIds.map((id) => ({ path: `schools/${schoolId}/subjects/${id}`, remove: true })),
        ]),
      createClass: (c: SchoolClass, subjects: Subject[]) =>
        commit([toWrite('classes', c), ...subjects.map((s) => toWrite('subjects', s))]),
      saveSubjects: (...s: Subject[]) => save('subjects', ...s),
      deleteSubject: (id: string) => remove('subjects', id),
      /** Creates or updates students; new ones get an online parent code in the same write. */
      saveStudents: (...students: Student[]) =>
        commit(
          students.flatMap((s) => {
            if (isStrongCode(s.parentAccessCode)) return [toWrite('students', s)];
            const code = generateAccessCode('parent');
            return [toWrite('students', { ...s, parentAccessCode: code }), parentCodeWrite(code, s.id)];
          })
        ),
      /** The old code stops working and the parents linked to this student lose access. */
      renewParentCode: async (student: Student) => {
        const code = generateAccessCode('parent');
        const writes: Write[] = [toWrite('students', { ...student, parentAccessCode: code }), parentCodeWrite(code, student.id)];
        if (isStrongCode(student.parentAccessCode)) writes.push({ path: `accessCodes/${student.parentAccessCode}`, remove: true });
        const links = await getDocs(query(collection(db, `schools/${schoolId}/parentLinks`), where('studentIds', 'array-contains', student.id)));
        links.forEach((l) => writes.push({ path: l.ref.path, update: true, data: { studentIds: arrayRemove(student.id) } }));
        return commit(writes);
      },
      saveGrades: (...g: Grade[]) => save('grades', ...g),
      deleteGrade: (id: string) => remove('grades', id),
      saveEvaluation: (e: Evaluation, grades: Grade[], removedGradeIds: string[]) =>
        commit([
          // Whole document: a merge would keep the scores that were erased.
          { ...toWrite('evaluations', e), replace: true },
          ...grades.map((g) => toWrite('grades', g)),
          ...removedGradeIds.map((id) => ({ path: `schools/${schoolId}/grades/${id}`, remove: true })),
        ]),
      deleteEvaluation: (id: string, grades: Grade[], removedGradeIds: string[]) =>
        commit([
          { path: `schools/${schoolId}/evaluations/${id}`, remove: true },
          ...grades.map((g) => toWrite('grades', g)),
          ...removedGradeIds.map((gid) => ({ path: `schools/${schoolId}/grades/${gid}`, remove: true })),
        ]),
      saveAttendance: (...a: AttendanceRecord[]) => save('attendance', ...a),
      publishReports: (reports: PublishedReport[]) => save('reports', ...reports),
      unpublishReports: (ids: string[]) => commit(ids.map((id) => ({ path: `schools/${schoolId}/reports/${id}`, remove: true }))),
      transferStudents: (students: Student[], grades: Grade[], transfers: Transfer[]) =>
        commit([
          ...students.map((s) => toWrite('students', s)),
          ...grades.map((g) => ({
            path: `schools/${schoolId}/grades/${g.id}`,
            update: true,
            data: { classId: g.classId, subjectId: g.subjectId, subjectName: g.subjectName ?? '', coefficient: g.coefficient ?? 1, details: g.details ?? [] },
          })),
          ...transfers.map((t) => toWrite('transfers', t)),
        ]),
      saveFeeTypes: (...f: FeeType[]) => save('feeTypes', ...f),
      saveFeeAdjustment: (a: FeeAdjustment) => save('feeAdjustments', a),
      deleteFeeAdjustment: (id: string) => remove('feeAdjustments', id),
      addPayments: (...p: Payment[]) => save('payments', ...p),
      cancelPayment: (id: string, cancelReason: string, cancelledByName: string) =>
        commit([{ path: `schools/${schoolId}/payments/${id}`, update: true, data: { status: 'cancelled', cancelReason, cancelledByName } }]),
      addExpense: (e: Expense) => save('expenses', e),
      cancelExpense: (id: string, cancelReason: string, cancelledByName: string) =>
        commit([{ path: `schools/${schoolId}/expenses/${id}`, update: true, data: { status: 'cancelled', cancelReason, cancelledByName } }]),
      addTreasuryMovement: (m: TreasuryMovement) => save('treasury', m),
      cancelTreasuryMovement: (id: string, cancelReason: string, cancelledByName: string) =>
        commit([{ path: `schools/${schoolId}/treasury/${id}`, update: true, data: { status: 'cancelled', cancelReason, cancelledByName } }]),
      addMessage: (m: SchoolMessage) => save('messages', m),
      addNotifications: (...n: NotificationLog[]) => save('notifications', ...n),
      updateMember: (id: string, data: Partial<Omit<Member, 'id'>>, related: { classes?: SchoolClass[]; subjects?: Subject[] } = {}) =>
        commit([
          { path: `schools/${schoolId}/members/${id}`, update: true, data },
          ...(related.classes ?? []).map((c) => toWrite('classes', c)),
          ...(related.subjects ?? []).map((s) => toWrite('subjects', s)),
        ]),
      /** Replaces the joining code of a profile: the old one stops working, members already in stay. */
      renewStaffCode: (staffRole: StaffRole, oldCodes: AccessCode[]) =>
        commit([
          ...oldCodes.map((c) => ({ path: `accessCodes/${c.id}`, remove: true })),
          {
            path: `accessCodes/${generateAccessCode(staffRole)}`,
            data: { kind: 'staff', role: staffRole, schoolId, schoolName: school?.name ?? '', active: true },
          },
        ]),
      setCodeActive: (id: string, active: boolean) => commit([{ path: `accessCodes/${id}`, update: true, data: { active } }]),
    }),
    [commit, save, remove, toWrite, parentCodeWrite, schoolId, school?.name]
  );

  // Writes left in the queue of the first versions: sent once from the owner's space.
  const replayed = useRef(false);
  useEffect(() => {
    if (!ready || role !== 'director' || !navigator.onLine) return;
    const raw = localStorage.getItem(LEGACY_QUEUE_KEY);
    if (!raw || replayed.current) return;
    replayed.current = true;
    (async () => {
      let ops: { collection: string; docId: string; type: string; payload?: Record<string, unknown> }[] = [];
      try {
        ops = JSON.parse(raw);
      } catch {
        return;
      }
      const failed: typeof ops = [];
      for (const op of ops) {
        if (op.collection === 'schools' || isDemoRecord({ id: op.docId })) continue;
        const ref = doc(db, 'schools', schoolId, op.collection, op.docId);
        try {
          if (op.type === 'delete') await deleteDoc(ref);
          else await setDoc(ref, { ...op.payload, ownerId, schoolId, imported: true, updatedAt: serverTimestamp() }, { merge: true });
        } catch {
          failed.push(op);
        }
      }
      localStorage.removeItem(LEGACY_QUEUE_KEY);
      if (failed.length > 0) localStorage.setItem(`${LEGACY_QUEUE_KEY}_failed`, JSON.stringify(failed));
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, role, schoolId]);

  return {
    dataset,
    archivedStudents,
    /** Classes and subjects of closed years. */
    past,
    member,
    childIds,
    ready,
    denied,
    /** Lists still waiting for the server. */
    hasPendingWrites: Object.values(pending).some(Boolean),
    ...actions,
  };
}

export type SchoolStore = ReturnType<typeof useSchoolStore>;
