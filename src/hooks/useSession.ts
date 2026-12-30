import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInAnonymously,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import { collection, doc, getDoc, onSnapshot, query, serverTimestamp, setDoc, where, writeBatch } from 'firebase/firestore';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppDataset, isDemoSchool, purgeDemoData } from '../data/defaultSeed';
import { auth, db, googleProvider } from '../firebase';
import { AccessCode, School, StaffRole, Workspace } from '../types';
import { generateAccessCode, normalizeCode, STAFF_ROLES } from '../utils/roles';

const LEGACY_DATA_KEY = 'edunote_dataset_v1';
const ACTIVE_KEY = 'edunote_active_workspace';

/** The first versions created an empty school, without a name, for anyone who signed in. */
const UNNAMED_SCHOOL = 'Établissement sans nom';
const displayName = (s: School) => (!s.name || s.name === '—' || isDemoSchool(s) ? UNNAMED_SCHOOL : s.name);

export const workspaceKey = (w: Workspace) => `${w.schoolId}:${w.role}`;

/** Error carrying a message meant for the user. */
export class UserError extends Error {}

/** Data typed on this device with the first versions, before accounts existed. */
export function loadLegacyDataset(): AppDataset | null {
  try {
    const raw = localStorage.getItem(LEGACY_DATA_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AppDataset;
    if (!parsed?.school || !Array.isArray(parsed.classes)) return null;
    const { dataset } = purgeDemoData(parsed);
    return dataset.classes.length > 0 ? dataset : null;
  } catch {
    return null;
  }
}

export function authErrorMessage(err: unknown): string {
  if (err instanceof UserError) return err.message;
  switch ((err as { code?: string }).code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'E-mail ou mot de passe incorrect.';
    case 'auth/email-already-in-use':
      return 'Un compte existe déjà avec cet e-mail : connectez-vous.';
    case 'auth/weak-password':
      return 'Mot de passe trop court : 6 caractères au minimum.';
    case 'auth/invalid-email':
      return 'Adresse e-mail invalide.';
    case 'auth/too-many-requests':
      return 'Trop d’essais. Patientez quelques minutes.';
    case 'auth/network-request-failed':
    case 'unavailable':
      return 'Connexion Internet indisponible.';
    case 'auth/operation-not-allowed':
    case 'auth/admin-restricted-operation':
      return 'Ce mode de connexion n’est pas encore activé pour l’application. Contactez l’administrateur.';
    case 'auth/unauthorized-domain':
      return 'La connexion Google n’est pas encore autorisée sur cette adresse. Utilisez votre e-mail, ou contactez l’administrateur.';
    case 'auth/user-disabled':
      return 'Ce compte est désactivé. Contactez l’administrateur.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return '';
    case 'auth/popup-blocked':
      return 'La fenêtre Google a été bloquée par le navigateur : autorisez les fenêtres pour ce site.';
    case 'permission-denied':
      return 'Accès refusé par la base de données.';
    default:
      return 'Une erreur est survenue. Réessayez.';
  }
}

export function useSession() {
  const [user, setUser] = useState<User | null>(null);
  const [verified, setVerified] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [saved, setSaved] = useState<Workspace[] | null>(null);
  const [owned, setOwned] = useState<Workspace[] | null>(null);
  /** School being written: opened only once the server has it, otherwise the rules refuse every read. */
  const [creatingId, setCreatingId] = useState<string | null>(null);
  /** First parent sign-in under way: the login page stays until the code is accepted. */
  const [joining, setJoining] = useState(false);
  const [activeKey, setActiveKey] = useState<string | null>(() => localStorage.getItem(ACTIVE_KEY));

  useEffect(
    () =>
      onAuthStateChanged(auth, (u) => {
        setSaved(null);
        setOwned(null);
        setUser(u);
        setVerified(!!u && (u.isAnonymous || u.emailVerified));
        setAuthReady(true);
      }),
    []
  );

  useEffect(() => {
    if (!user || !verified) return;
    // An empty first answer from the cache only counts once the server confirmed it, or when offline.
    const settled = (empty: boolean, fromCache: boolean) => !empty || !fromCache || !navigator.onLine;
    const unsubs = [
      onSnapshot(
        doc(db, 'users', user.uid),
        { includeMetadataChanges: true },
        (snap) => {
          if (settled(!snap.exists(), snap.metadata.fromCache)) setSaved((snap.data()?.workspaces as Workspace[]) ?? []);
        },
        () => setSaved([])
      ),
    ];
    if (user.isAnonymous) setOwned([]);
    else {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'schools'), where('ownerId', '==', user.uid)),
          { includeMetadataChanges: true },
          (snap) => {
            if (settled(snap.empty, snap.metadata.fromCache)) {
              setOwned(snap.docs.map((d) => ({ role: 'director', schoolId: d.id, schoolName: displayName(d.data() as School) })));
            }
          },
          () => setOwned([])
        )
      );
    }
    return () => unsubs.forEach((u) => u());
  }, [user, verified]);

  const workspaces = useMemo(
    () => (saved && owned ? [...owned.filter((w) => w.schoolId !== creatingId), ...saved.filter((w) => w.role !== 'director')] : null),
    [saved, owned, creatingId]
  );
  const active = useMemo(() => {
    if (!workspaces) return null;
    const only = workspaces.length === 1 && workspaces[0].schoolName !== UNNAMED_SCHOOL ? workspaces[0] : null;
    return workspaces.find((w) => workspaceKey(w) === activeKey) ?? only;
  }, [workspaces, activeKey]);

  const selectWorkspace = useCallback((w: Workspace | null) => {
    const key = w ? workspaceKey(w) : null;
    if (key) localStorage.setItem(ACTIVE_KEY, key);
    else localStorage.removeItem(ACTIVE_KEY);
    setActiveKey(key);
  }, []);

  const rememberWorkspace = useCallback(
    async (u: User, w: Workspace) => {
      const ref = doc(db, 'users', u.uid);
      const current = ((await getDoc(ref)).data()?.workspaces as Workspace[] | undefined) ?? [];
      const next = [...current.filter((x) => workspaceKey(x) !== workspaceKey(w)), w];
      await setDoc(
        ref,
        {
          uid: u.uid,
          email: u.email ?? '',
          displayName: (u.displayName ?? u.email ?? 'Parent').slice(0, 120),
          workspaces: next,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      selectWorkspace(w);
    },
    [selectWorkspace]
  );

  const signInWithGoogle = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  }, []);

  const registerWithEmail = useCallback(async (name: string, email: string, password: string) => {
    const { user: u } = await createUserWithEmailAndPassword(auth, email.trim(), password);
    await updateProfile(u, { displayName: name.trim() });
    await sendEmailVerification(u);
  }, []);

  const resetPassword = useCallback((email: string) => sendPasswordResetEmail(auth, email.trim()), []);

  const resendVerification = useCallback(async () => {
    if (auth.currentUser) await sendEmailVerification(auth.currentUser);
  }, []);

  /** After the click in the e-mail: the ID token must be renewed for the rules to see it. */
  const checkVerification = useCallback(async () => {
    const u = auth.currentUser;
    if (!u) return false;
    await u.reload();
    if (!u.emailVerified) return false;
    await u.getIdToken(true);
    setVerified(true);
    return true;
  }, []);

  const logout = useCallback(async () => {
    selectWorkspace(null);
    await signOut(auth);
  }, [selectWorkspace]);

  const redeem = useCallback(
    async (code: string, displayName?: string) => {
      if (!/^[A-Z]{3}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code)) {
        throw new UserError('Code incomplet : il a la forme PAR-XXXX-XXXX.');
      }
      let u = auth.currentUser;
      if (!u) {
        if (!code.startsWith('PAR-')) throw new UserError('Ce code est réservé au personnel : connectez-vous d’abord dans l’onglet « Personnel ».');
        u = (await signInAnonymously(auth)).user;
      }
      const snap = await getDoc(doc(db, 'accessCodes', code));
      const access = snap.data() as Omit<AccessCode, 'id'> | undefined;
      if (!access || !access.active) {
        throw new UserError('Code inconnu ou désactivé. Vérifiez-le auprès de l’établissement.');
      }
      const workspace: Workspace = { role: access.role, schoolId: access.schoolId, schoolName: access.schoolName };

      if (access.kind === 'parent') {
        const ref = doc(db, 'schools', access.schoolId, 'parentLinks', u.uid);
        const link = await getDoc(ref);
        const ids = (link.data()?.studentIds as string[] | undefined) ?? [];
        if (!ids.includes(access.studentId!)) {
          await setDoc(ref, {
            schoolId: access.schoolId,
            studentIds: [...ids, access.studentId],
            lastCode: code,
            lastStudentId: access.studentId,
            displayName: (displayName ?? u.displayName ?? '').slice(0, 120),
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        if (u.isAnonymous) throw new UserError('Ce code est réservé au personnel : connectez-vous avec un compte.');
        const ref = doc(db, 'schools', access.schoolId, 'members', u.uid);
        const existing = await getDoc(ref);
        if (existing.exists()) {
          if (existing.data().role !== access.role) {
            throw new UserError('Vous avez déjà un autre profil dans cet établissement. Demandez au chef d’établissement de le changer.');
          }
        } else {
          await setDoc(ref, {
            schoolId: access.schoolId,
            role: access.role,
            displayName: (displayName || u.displayName || u.email || 'Personnel').slice(0, 120),
            email: u.email,
            status: 'active',
            classIds: [],
            subjectIds: [],
            code,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      await rememberWorkspace(u, workspace);
    },
    [rememberWorkspace]
  );

  const redeemCode = useCallback(
    async (raw: string, displayName?: string) => {
      const guest = !auth.currentUser;
      setJoining(guest);
      try {
        await redeem(normalizeCode(raw), displayName);
      } catch (err) {
        // No empty account left behind after a mistyped code.
        if (guest && auth.currentUser?.isAnonymous) await auth.currentUser.delete().catch(() => signOut(auth));
        throw err;
      } finally {
        setJoining(false);
      }
    },
    [redeem]
  );

  const createSchool = useCallback(
    async (input: Omit<School, 'id' | 'ownerId'>, importLegacy: boolean) => {
      const u = auth.currentUser;
      if (!u) throw new UserError('Connectez-vous d’abord.');
      const schoolId = `school-${u.uid.slice(0, 8)}-${Date.now().toString(36)}`;
      const stamp = { createdAt: serverTimestamp(), updatedAt: serverTimestamp() };
      setCreatingId(schoolId);
      try {
        await setDoc(doc(db, 'schools', schoolId), { ...input, ownerId: u.uid, ...stamp });

        const writes: [string[], Record<string, unknown>][] = STAFF_ROLES.map((role: StaffRole) => [
          ['accessCodes', generateAccessCode(role)],
          { kind: 'staff', role, schoolId, schoolName: input.name, active: true },
        ]);
        const legacy = importLegacy ? loadLegacyDataset() : null;
        if (legacy) {
          const add = (name: string, items: { id: string }[], extra: object = {}) =>
            items.forEach(({ id, ...item }) =>
              writes.push([['schools', schoolId, name, id], { ...item, ...extra, ownerId: u.uid, schoolId }])
            );
          const students = legacy.students.map((s) => ({ ...s, parentAccessCode: generateAccessCode('parent') }));
          add('classes', legacy.classes);
          add('subjects', legacy.subjects);
          add('students', students);
          add('grades', legacy.grades, { imported: true });
          add('attendance', legacy.attendance, { imported: true });
          add('fees', legacy.fees);
          students.forEach((s) =>
            writes.push([['accessCodes', s.parentAccessCode], { kind: 'parent', role: 'parent', studentId: s.id, schoolId, schoolName: input.name, active: true }])
          );
        }
        for (let i = 0; i < writes.length; i += 400) {
          const batch = writeBatch(db);
          writes.slice(i, i + 400).forEach(([path, data]) => batch.set(doc(db, path.join('/')), { ...data, ...stamp }));
          await batch.commit();
        }
        if (legacy) {
          // Kept under another name: a safety copy, no longer offered for import.
          localStorage.setItem(`${LEGACY_DATA_KEY}_imported`, localStorage.getItem(LEGACY_DATA_KEY) ?? '');
          localStorage.removeItem(LEGACY_DATA_KEY);
        }
        selectWorkspace({ role: 'director', schoolId, schoolName: input.name });
      } finally {
        setCreatingId(null);
      }
    },
    [selectWorkspace]
  );

  return {
    user: joining ? null : user,
    verified,
    authReady,
    workspaces,
    active,
    selectWorkspace,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    resetPassword,
    resendVerification,
    checkVerification,
    logout,
    redeemCode,
    createSchool,
  };
}

export type Session = ReturnType<typeof useSession>;
