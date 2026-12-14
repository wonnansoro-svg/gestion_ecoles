import {
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { DocumentReference } from 'firebase/firestore';
import { AppDataset, createInitialDataset, isDemoRecord, isDemoSchool, purgeDemoData } from '../data/defaultSeed';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import {
  AttendanceRecord,
  Grade,
  NotificationLog,
  PendingSyncOp,
  School,
  SchoolClass,
  SchoolMessage,
  Student,
  Subject,
  TuitionFee,
} from '../types';

const STORAGE_DATA_KEY = 'edunote_dataset_v1';
const STORAGE_QUEUE_KEY = 'edunote_pending_ops_v1';

/** Stored in Firestore for required school fields left empty (the rules need non-empty strings). */
const SCHOOL_PLACEHOLDER = '—';

function loadLocalDataset(): AppDataset {
  try {
    const raw = localStorage.getItem(STORAGE_DATA_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppDataset;
      if (parsed && parsed.school && Array.isArray(parsed.classes)) {
        // Drop the demo dataset shipped by earlier versions.
        return purgeDemoData(parsed).dataset;
      }
    }
  } catch {
    // ignore storage errors
  }
  return createInitialDataset();
}

function loadPendingQueue(): PendingSyncOp[] {
  try {
    const raw = localStorage.getItem(STORAGE_QUEUE_KEY);
    if (raw) {
      const ops = JSON.parse(raw) as PendingSyncOp[];
      // Never push demo records to the cloud.
      return ops.filter(
        (op) =>
          !isDemoRecord({
            id: op.docId,
            classId: op.payload?.classId as string | undefined,
            studentId: op.payload?.studentId as string | undefined,
          })
      );
    }
  } catch {
    // ignore
  }
  return [];
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120) || 'id-1';
}

/**
 * Writes a sub-collection document so that the security rules accept it:
 * - update first, without touching createdAt (rules require it to stay unchanged);
 * - create with createdAt only when the document does not exist yet.
 */
async function writeSchoolDoc(
  ref: DocumentReference,
  payload: Record<string, unknown> | undefined,
  ownerId: string,
  schoolId: string
) {
  const data = { ...payload, ownerId, schoolId };
  try {
    await updateDoc(ref, { ...data, updatedAt: serverTimestamp() });
  } catch (err) {
    // A missing document can surface as not-found, or as permission-denied because the
    // update rule reads the existing document. Either way, try a create; if the write was
    // genuinely refused, the create is refused too and the error propagates (op stays queued).
    const code = (err as { code?: string }).code;
    if (code !== 'not-found' && code !== 'permission-denied') throw err;
    await setDoc(ref, { ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  }
}

export function useSchoolStore(isOnline: boolean) {
  const [dataset, setDataset] = useState<AppDataset>(() => loadLocalDataset());
  const [pendingOps, setPendingOps] = useState<PendingSyncOp[]>(() => loadPendingQueue());
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [activeCloudSchoolId, setActiveCloudSchoolId] = useState<string | null>(null);
  const seededForUserRef = useRef<string | null>(null);

  // Persist dataset locally on every change (offline-first)
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_DATA_KEY, JSON.stringify(dataset));
    } catch {
      // ignore quota
    }
  }, [dataset]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_QUEUE_KEY, JSON.stringify(pendingOps));
    } catch {
      // ignore quota
    }
  }, [pendingOps]);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const signInWithGoogle = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
    setActiveCloudSchoolId(null);
    seededForUserRef.current = null;
  }, []);

  // Discover or initialize user's cloud school when signed in
  useEffect(() => {
    if (!authReady || !user || !isOnline) return;
    let cancelled = false;

    async function discoverSchool() {
      if (!user) return;
      try {
        // Ensure user profile exists
        const userRef = doc(db, 'users', user.uid);
        await setDoc(
          userRef,
          {
            uid: user.uid,
            email: user.email || '',
            displayName: user.displayName || user.email || 'Teacher',
            role: 'teacher',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );

        const q = query(collection(db, 'schools'), where('ownerId', '==', user.uid), limit(1));
        const snap = await getDocs(q);
        if (cancelled) return;

        if (!snap.empty) {
          setActiveCloudSchoolId(snap.docs[0].id);
        } else if (seededForUserRef.current !== user.uid) {
          seededForUserRef.current = user.uid;
          // Push initial local dataset to user's Firestore school in chunks
          const schoolId = sanitizeId(`school-${user.uid.slice(0, 12)}`);
          const local = loadLocalDataset();

          const orPlaceholder = (v: string) => v.trim() || SCHOOL_PLACEHOLDER;
          const schoolPayload = {
            ownerId: user.uid,
            name: orPlaceholder(local.school.name),
            country: orPlaceholder(local.school.country),
            region: orPlaceholder(local.school.region),
            drren: orPlaceholder(local.school.drren),
            ief: orPlaceholder(local.school.ief),
            academicYear: local.school.academicYear.trim() || '2026-2027',
            directorName: orPlaceholder(local.school.directorName),
            phone: local.school.phone || '',
            email: local.school.email || '',
            currency: local.school.currency,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(doc(db, 'schools', schoolId), schoolPayload);

          const batch = writeBatch(db);
          local.classes.forEach((c) => {
            batch.set(doc(db, 'schools', schoolId, 'classes', c.id), {
              ownerId: user.uid,
              schoolId,
              name: c.name,
              level: c.level,
              teacherName: c.teacherName,
              academicYear: c.academicYear,
              ...(c.divisor !== undefined ? { divisor: c.divisor } : {}),
              ...(c.passMark !== undefined ? { passMark: c.passMark } : {}),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          });
          local.subjects.forEach((s) => {
            batch.set(doc(db, 'schools', schoolId, 'subjects', s.id), {
              ownerId: user.uid,
              schoolId,
              classId: s.classId,
              name: s.name,
              coefficient: s.coefficient,
              scale: s.scale,
              teacherName: s.teacherName || '',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          });
          local.students.forEach((st) => {
            batch.set(doc(db, 'schools', schoolId, 'students', st.id), {
              ownerId: user.uid,
              schoolId,
              classId: st.classId,
              matricule: st.matricule,
              firstName: st.firstName,
              lastName: st.lastName,
              gender: st.gender,
              dateOfBirth: st.dateOfBirth,
              parentName: st.parentName,
              parentPhone: st.parentPhone,
              parentEmail: st.parentEmail,
              parentAccessCode: st.parentAccessCode,
              className: st.className || '',
              teacherName: st.teacherName || '',
              schoolName: local.school.name,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          });
          await batch.commit();

          const batch2 = writeBatch(db);
          local.grades.slice(0, 80).forEach((g) => {
            batch2.set(doc(db, 'schools', schoolId, 'grades', g.id), {
              ownerId: user.uid,
              schoolId,
              classId: g.classId,
              studentId: g.studentId,
              subjectId: g.subjectId,
              parentEmail: g.parentEmail,
              term: g.term,
              score: g.score,
              scale: g.scale,
              remark: g.remark,
              subjectName: g.subjectName || '',
              coefficient: g.coefficient || 1,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          });
          local.attendance.forEach((a) => {
            batch2.set(doc(db, 'schools', schoolId, 'attendance', a.id), {
              ownerId: user.uid,
              schoolId,
              classId: a.classId,
              studentId: a.studentId,
              parentEmail: a.parentEmail,
              date: a.date,
              status: a.status,
              reason: a.reason,
              alertSentSms: a.alertSentSms,
              alertSentEmail: a.alertSentEmail,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          });
          local.fees.forEach((f) => {
            batch2.set(doc(db, 'schools', schoolId, 'fees', f.id), {
              ownerId: user.uid,
              schoolId,
              classId: f.classId,
              studentId: f.studentId,
              parentEmail: f.parentEmail,
              label: f.label,
              amountDue: f.amountDue,
              amountPaid: f.amountPaid,
              currency: f.currency,
              method: f.method,
              status: f.status,
              paidAt: f.paidAt,
              receiptNumber: f.receiptNumber,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          });
          await batch2.commit();

          setActiveCloudSchoolId(schoolId);
        }
      } catch (err) {
        console.warn('Cloud school discovery deferred (offline or permissions):', err);
      }
    }

    discoverSchool();
    return () => {
      cancelled = true;
    };
  }, [authReady, user, isOnline]);

  // Live Firestore listeners when connected to a cloud school
  useEffect(() => {
    if (!authReady || !user || !activeCloudSchoolId) return;
    const sid = activeCloudSchoolId;

    const unsubs: (() => void)[] = [];

    unsubs.push(
      onSnapshot(
        doc(db, 'schools', sid),
        (snap) => {
          if (snap.exists()) {
            const d = snap.data() as Omit<School, 'id'>;
            const school = { ...d, id: snap.id } as School;
            // Show placeholders and the old demo school as empty fields to fill in.
            const blankDemo = isDemoSchool(school);
            const clean = (v: string | undefined) => (!v || v === SCHOOL_PLACEHOLDER || blankDemo ? '' : v);
            setDataset((prev) => ({
              ...prev,
              school: {
                ...school,
                name: clean(school.name),
                region: clean(school.region),
                drren: clean(school.drren),
                ief: clean(school.ief),
                directorName: clean(school.directorName),
                phone: blankDemo ? '' : school.phone,
                email: blankDemo ? '' : school.email,
              },
            }));
          }
        },
        (error) => handleFirestoreError(error, OperationType.GET, `schools/${sid}`)
      )
    );

    const bindCollection = <T extends { id: string }>(
      subName: keyof Omit<AppDataset, 'school'>,
      limitCount = 200
    ) => {
      const path = `schools/${sid}/${subName}`;
      const q = query(collection(db, path), where('ownerId', '==', user.uid), limit(limitCount));
      const u = onSnapshot(
        q,
        (snap) => {
          const all = snap.docs.map((d) => ({ ...(d.data() as Omit<T, 'id'>), id: d.id } as T));
          // Delete demo records uploaded by earlier versions, and never show them.
          const items = all.filter((item) => {
            if (!isDemoRecord(item as { id: string; classId?: string; studentId?: string })) return true;
            deleteDoc(doc(db, path, item.id)).catch(() => undefined);
            return false;
          });
          if (items.length > 0 || !snap.metadata.fromCache) {
            setDataset((prev) => ({ ...prev, [subName]: items }));
          }
        },
        (error) => handleFirestoreError(error, OperationType.LIST, path)
      );
      unsubs.push(u);
    };

    bindCollection<SchoolClass>('classes', 200);
    bindCollection<Subject>('subjects', 2000);
    bindCollection<Student>('students', 2000);
    bindCollection<Grade>('grades', 20000);
    bindCollection<AttendanceRecord>('attendance', 300);
    bindCollection<TuitionFee>('fees', 300);
    bindCollection<SchoolMessage>('messages', 200);
    bindCollection<NotificationLog>('notifications', 100);

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, user, activeCloudSchoolId]);

  // Helper to commit or queue a Firestore operation
  const commitOrQueue = useCallback(
    async (op: Omit<PendingSyncOp, 'id' | 'createdAt'>) => {
      if (!user || !activeCloudSchoolId || !isOnline) {
        setPendingOps((prev) => [
          ...prev,
          {
            ...op,
            id: `op-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            createdAt: new Date().toISOString(),
          },
        ]);
        return false; // queued offline
      }

      const sid = activeCloudSchoolId;
      try {
        if (op.collection === 'schools') {
          await setDoc(
            doc(db, 'schools', sid),
            { ...op.payload, ownerId: user.uid, updatedAt: serverTimestamp() },
            { merge: true }
          );
        } else {
          const ref = doc(db, 'schools', sid, op.collection, op.docId);
          if (op.type === 'delete') {
            await deleteDoc(ref);
          } else {
            await writeSchoolDoc(ref, op.payload, user.uid, sid);
          }
        }
        return true;
      } catch (err) {
        console.warn('Queued after write failure:', err);
        setPendingOps((prev) => [
          ...prev,
          {
            ...op,
            id: `op-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            createdAt: new Date().toISOString(),
          },
        ]);
        return false;
      }
    },
    [user, activeCloudSchoolId, isOnline]
  );

  // Flush pending offline queue when online & authenticated
  const syncPendingNow = useCallback(async () => {
    if (!user || !activeCloudSchoolId || !isOnline || pendingOps.length === 0) return 0;
    setSyncing(true);
    let syncedCount = 0;
    const remaining: PendingSyncOp[] = [];
    const sid = activeCloudSchoolId;

    for (const op of pendingOps) {
      try {
        if (op.collection === 'schools') {
          await setDoc(
            doc(db, 'schools', sid),
            { ...op.payload, ownerId: user.uid, updatedAt: serverTimestamp() },
            { merge: true }
          );
        } else {
          const ref = doc(db, 'schools', sid, op.collection, op.docId);
          if (op.type === 'delete') {
            await deleteDoc(ref);
          } else {
            await writeSchoolDoc(ref, op.payload, user.uid, sid);
          }
        }
        syncedCount++;
      } catch {
        remaining.push(op);
      }
    }

    setPendingOps(remaining);
    setSyncing(false);
    return syncedCount;
  }, [user, activeCloudSchoolId, isOnline, pendingOps]);

  useEffect(() => {
    if (isOnline && user && activeCloudSchoolId && pendingOps.length > 0) {
      syncPendingNow();
    }
  }, [isOnline, user, activeCloudSchoolId, pendingOps.length, syncPendingNow]);

  // Parent cloud fetch by verified email (collectionGroup)
  const fetchParentCloudStudents = useCallback(async () => {
    if (!user?.email || !isOnline) return [];
    try {
      const q = query(
        collectionGroup(db, 'students'),
        where('parentEmail', '==', user.email),
        limit(20)
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ ...(d.data() as Omit<Student, 'id'>), id: d.id }));
    } catch {
      return [];
    }
  }, [user, isOnline]);

  // Domain Mutations
  const updateSchool = useCallback(
    async (school: School) => {
      setDataset((prev) => ({ ...prev, school }));
      const { id: _id, ...rest } = school;
      const fill = (v: string) => v.trim() || SCHOOL_PLACEHOLDER;
      const payload = {
        ...rest,
        name: fill(rest.name),
        country: fill(rest.country),
        region: fill(rest.region),
        drren: fill(rest.drren),
        ief: fill(rest.ief),
        directorName: fill(rest.directorName),
      };
      return commitOrQueue({ collection: 'schools', docId: school.id, type: 'set', payload });
    },
    [commitOrQueue]
  );

  const upsertClass = useCallback(
    async (cls: SchoolClass) => {
      setDataset((prev) => ({
        ...prev,
        classes: prev.classes.some((c) => c.id === cls.id)
          ? prev.classes.map((c) => (c.id === cls.id ? cls : c))
          : [...prev.classes, cls],
      }));
      const { id: _id, ...payload } = cls;
      return commitOrQueue({ collection: 'classes', docId: cls.id, type: 'set', payload });
    },
    [commitOrQueue]
  );

  const upsertSubject = useCallback(
    async (subj: Subject) => {
      setDataset((prev) => ({
        ...prev,
        subjects: prev.subjects.some((s) => s.id === subj.id)
          ? prev.subjects.map((s) => (s.id === subj.id ? subj : s))
          : [...prev.subjects, subj],
      }));
      const { id: _id, ...payload } = subj;
      return commitOrQueue({ collection: 'subjects', docId: subj.id, type: 'set', payload });
    },
    [commitOrQueue]
  );

  const deleteSubject = useCallback(
    async (subjectId: string) => {
      setDataset((prev) => ({
        ...prev,
        subjects: prev.subjects.filter((s) => s.id !== subjectId),
      }));
      return commitOrQueue({ collection: 'subjects', docId: subjectId, type: 'delete' });
    },
    [commitOrQueue]
  );

  const upsertStudent = useCallback(
    async (student: Student) => {
      setDataset((prev) => ({
        ...prev,
        students: prev.students.some((s) => s.id === student.id)
          ? prev.students.map((s) => (s.id === student.id ? student : s))
          : [...prev.students, student],
      }));
      const { id: _id, ...payload } = student;
      return commitOrQueue({ collection: 'students', docId: student.id, type: 'set', payload });
    },
    [commitOrQueue]
  );

  const deleteStudent = useCallback(
    async (studentId: string) => {
      setDataset((prev) => ({
        ...prev,
        students: prev.students.filter((s) => s.id !== studentId),
        grades: prev.grades.filter((g) => g.studentId !== studentId),
      }));
      return commitOrQueue({ collection: 'students', docId: studentId, type: 'delete' });
    },
    [commitOrQueue]
  );

  const upsertGrade = useCallback(
    async (grade: Grade) => {
      setDataset((prev) => ({
        ...prev,
        grades: prev.grades.some((g) => g.id === grade.id)
          ? prev.grades.map((g) => (g.id === grade.id ? grade : g))
          : [...prev.grades, grade],
      }));
      const { id: _id, ...payload } = grade;
      return commitOrQueue({ collection: 'grades', docId: grade.id, type: 'set', payload });
    },
    [commitOrQueue]
  );

  const deleteGrade = useCallback(
    async (gradeId: string) => {
      setDataset((prev) => ({
        ...prev,
        grades: prev.grades.filter((g) => g.id !== gradeId),
      }));
      return commitOrQueue({ collection: 'grades', docId: gradeId, type: 'delete' });
    },
    [commitOrQueue]
  );

  const upsertAttendance = useCallback(
    async (record: AttendanceRecord) => {
      setDataset((prev) => ({
        ...prev,
        attendance: prev.attendance.some((a) => a.id === record.id)
          ? prev.attendance.map((a) => (a.id === record.id ? record : a))
          : [record, ...prev.attendance],
      }));
      const { id: _id, ...payload } = record;
      return commitOrQueue({ collection: 'attendance', docId: record.id, type: 'set', payload });
    },
    [commitOrQueue]
  );

  const upsertFee = useCallback(
    async (fee: TuitionFee) => {
      setDataset((prev) => ({
        ...prev,
        fees: prev.fees.some((f) => f.id === fee.id)
          ? prev.fees.map((f) => (f.id === fee.id ? fee : f))
          : [fee, ...prev.fees],
      }));
      const { id: _id, ...payload } = fee;
      return commitOrQueue({ collection: 'fees', docId: fee.id, type: 'set', payload });
    },
    [commitOrQueue]
  );

  const addMessage = useCallback(
    async (msg: SchoolMessage) => {
      setDataset((prev) => ({
        ...prev,
        messages: [...prev.messages, msg],
      }));
      const { id: _id, ...payload } = msg;
      return commitOrQueue({ collection: 'messages', docId: msg.id, type: 'set', payload });
    },
    [commitOrQueue]
  );

  const addNotificationLog = useCallback(
    async (log: NotificationLog) => {
      setDataset((prev) => ({
        ...prev,
        notifications: [log, ...prev.notifications],
      }));
      const { id: _id, ...payload } = log;
      return commitOrQueue({ collection: 'notifications', docId: log.id, type: 'set', payload });
    },
    [commitOrQueue]
  );

  return {
    dataset,
    user,
    authReady,
    activeCloudSchoolId,
    pendingOps,
    syncing,
    signInWithGoogle,
    logout,
    syncPendingNow,
    fetchParentCloudStudents,
    updateSchool,
    upsertClass,
    upsertSubject,
    deleteSubject,
    upsertStudent,
    deleteStudent,
    upsertGrade,
    deleteGrade,
    upsertAttendance,
    upsertFee,
    addMessage,
    addNotificationLog,
  };
}
