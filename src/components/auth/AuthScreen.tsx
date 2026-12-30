import { ArrowRight, Building2, KeyRound, LogIn, LogOut, MailCheck, Users } from 'lucide-react';
import React, { useState } from 'react';
import { authErrorMessage, loadLegacyDataset, Session, workspaceKey } from '../../hooks/useSession';
import { currentAcademicYear } from '../../data/defaultSeed';
import { School, SchoolType } from '../../types';
import { SCHOOL_TYPES } from '../../utils/presets';
import { ROLE_LABELS } from '../../utils/roles';
import { Field, inputCls } from '../ui';

const Frame: React.FC<{ title: string; subtitle: string; wide?: boolean; children: React.ReactNode }> = ({ title, subtitle, wide, children }) => (
  <div className="min-h-screen bg-gradient-to-br from-primary-900 via-primary-950 to-[#001a11] flex items-center justify-center p-4">
    <main className={`w-full ${wide ? 'max-w-2xl' : 'max-w-md'} bg-white rounded-3xl shadow-2xl overflow-hidden`}>
      <div className="ci-flag-stripe h-1.5" aria-hidden="true" />
      <div className="p-6 sm:p-8 space-y-6">
        <header className="flex items-center gap-3">
          <img src="/icon.svg" alt="" className="w-12 h-12 rounded-xl" />
          <div>
            <h1 className="text-xl font-extrabold text-slate-900">{title}</h1>
            <p className="text-sm text-slate-600">{subtitle}</p>
          </div>
        </header>
        {children}
      </div>
    </main>
  </div>
);

/** Runs an action with a busy flag and a readable error. */
function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (err) {
      console.warn(err);
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}

const ErrorText: React.FC<{ children: string }> = ({ children }) =>
  children ? (
    <p role="alert" className="text-sm font-semibold text-red-700 bg-red-50 rounded-lg px-3 py-2">
      {children}
    </p>
  ) : null;

const CodeForm: React.FC<{ session: Session; label: string; placeholder: string; askName?: boolean; submit: string }> = ({ session, label, placeholder, askName, submit }) => {
  const { busy, error, run } = useAction();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => session.redeemCode(code, name.trim() || undefined));
      }}
    >
      <Field label={label}>
        <input
          required
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder={placeholder}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          className={`${inputCls} text-center text-lg font-mono-num tracking-wider`}
        />
      </Field>
      {askName && (
        <Field label="Votre nom (facultatif)">
          <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={120} className={inputCls} />
        </Field>
      )}
      <ErrorText>{error}</ErrorText>
      <button type="submit" disabled={busy} className="btn btn-primary w-full">
        {busy ? 'Vérification…' : submit}
        <ArrowRight className="w-4 h-4" />
      </button>
    </form>
  );
};

const StaffForm: React.FC<{ session: Session }> = ({ session }) => {
  const { busy, error, run } = useAction();
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [info, setInfo] = useState('');
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setInfo('');
    run(async () => {
      if (mode === 'login') await session.signInWithEmail(email, password);
      else if (mode === 'register') await session.registerWithEmail(name, email, password);
      else {
        await session.resetPassword(email);
        setInfo('Si un compte existe avec cet e-mail, un lien de réinitialisation vient d’être envoyé.');
      }
    });
  };
  const link = 'text-sm font-semibold text-primary-700 hover:underline';
  return (
    <div className="space-y-4">
      <button type="button" disabled={busy} onClick={() => run(session.signInWithGoogle)} className="btn btn-ghost w-full">
        <LogIn className="w-4 h-4" />
        Continuer avec Google
      </button>
      <div className="flex items-center gap-3 text-xs text-slate-500">
        <span className="h-px flex-1 bg-slate-200" />
        ou avec un e-mail
        <span className="h-px flex-1 bg-slate-200" />
      </div>
      <form onSubmit={submit} className="space-y-3">
        {mode === 'register' && (
          <Field label="Nom et prénoms">
            <input required value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={120} className={inputCls} />
          </Field>
        )}
        <Field label="E-mail">
          <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className={inputCls} />
        </Field>
        {mode !== 'reset' && (
          <Field label="Mot de passe">
            <input
              required
              type="password"
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              className={inputCls}
            />
          </Field>
        )}
        <ErrorText>{error}</ErrorText>
        {info && <p className="text-sm text-primary-800 bg-primary-50 rounded-lg px-3 py-2">{info}</p>}
        <button type="submit" disabled={busy} className="btn btn-primary w-full">
          {mode === 'login' ? 'Se connecter' : mode === 'register' ? 'Créer mon compte' : 'Recevoir le lien'}
        </button>
      </form>
      <div className="flex flex-wrap justify-between gap-2">
        <button type="button" className={link} onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
          {mode === 'login' ? 'Créer un compte' : 'J’ai déjà un compte'}
        </button>
        {mode === 'login' && (
          <button type="button" className={link} onClick={() => setMode('reset')}>
            Mot de passe oublié ?
          </button>
        )}
      </div>
    </div>
  );
};

/** The only page visible without an account. */
export const LoginView: React.FC<{ session: Session }> = ({ session }) => {
  const [tab, setTab] = useState<'parent' | 'staff'>('parent');
  return (
    <Frame title="EduNote Pro" subtitle="Connexion à votre espace">
      <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-xl" role="tablist">
        {(
          [
            ['parent', 'Parent', <Users key="p" className="w-4 h-4" />],
            ['staff', 'Personnel', <Building2 key="s" className="w-4 h-4" />],
          ] as const
        ).map(([id, label, icon]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg text-sm font-bold transition ${
              tab === id ? 'bg-white text-primary-800 shadow-sm' : 'text-slate-600'
            }`}
          >
            {icon}
            {label}
          </button>
        ))}
      </div>
      {tab === 'parent' ? (
        <>
          <p className="text-sm text-slate-600">Entrez le code remis par l’école pour consulter les résultats, les absences et la scolarité de votre enfant.</p>
          <CodeForm session={session} label="Code parent" placeholder="PAR-XXXX-XXXX" askName submit="Voir le dossier de mon enfant" />
        </>
      ) : (
        <>
          <p className="text-sm text-slate-600">Chef d’établissement, enseignant, éducateur ou économe.</p>
          <StaffForm session={session} />
        </>
      )}
    </Frame>
  );
};

export const VerifyEmailView: React.FC<{ session: Session }> = ({ session }) => {
  const { busy, error, run } = useAction();
  const [info, setInfo] = useState('');
  return (
    <Frame title="Confirmez votre e-mail" subtitle={session.user?.email ?? ''}>
      <p className="text-sm text-slate-700 flex gap-3">
        <MailCheck className="w-6 h-6 text-primary-700 shrink-0" />
        Ouvrez le message que nous venons d’envoyer et cliquez sur le lien, puis revenez ici. Pensez à regarder dans les courriers indésirables.
      </p>
      <ErrorText>{error}</ErrorText>
      {info && <p className="text-sm text-slate-700 bg-slate-100 rounded-lg px-3 py-2">{info}</p>}
      <div className="space-y-2">
        <button
          type="button"
          disabled={busy}
          className="btn btn-primary w-full"
          onClick={() => run(async () => setInfo((await session.checkVerification()) ? '' : 'L’adresse n’est pas encore confirmée.'))}
        >
          J’ai cliqué sur le lien
        </button>
        <button
          type="button"
          disabled={busy}
          className="btn btn-ghost w-full"
          onClick={() => run(async () => { await session.resendVerification(); setInfo('Message renvoyé.'); })}
        >
          Renvoyer le message
        </button>
        <button type="button" className="btn w-full text-slate-600" onClick={() => session.logout()}>
          Utiliser un autre compte
        </button>
      </div>
    </Frame>
  );
};

const CreateSchoolForm: React.FC<{ session: Session; onBack: () => void }> = ({ session, onBack }) => {
  const { busy, error, run } = useAction();
  const [legacy] = useState(loadLegacyDataset);
  const [importLegacy, setImportLegacy] = useState(true);
  const [form, setForm] = useState<Omit<School, 'id' | 'ownerId'>>({
    name: legacy?.school.name ?? '',
    country: 'Côte d’Ivoire',
    region: legacy?.school.region ?? '',
    drren: legacy?.school.drren ?? '',
    ief: legacy?.school.ief ?? '',
    academicYear: legacy?.school.academicYear || currentAcademicYear(),
    directorName: legacy?.school.directorName || session.user?.displayName || '',
    phone: legacy?.school.phone ?? '',
    email: '',
    currency: legacy?.school.currency ?? 'FCFA',
    type: 'primaire',
  });
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => session.createSchool({ ...form, name: form.name.trim() }, !!legacy && importLegacy));
      }}
    >
      <fieldset>
        <legend className="text-xs font-semibold text-slate-700 mb-2">Type d’établissement</legend>
        <div className="grid grid-cols-2 gap-2">
          {SCHOOL_TYPES.map((t) => (
            <label
              key={t.id}
              className={`cursor-pointer rounded-xl border p-3 text-sm has-focus-visible:ring-2 has-focus-visible:ring-accent-500 ${
                form.type === t.id ? 'border-primary-600 bg-primary-50 ring-1 ring-primary-600' : 'border-slate-300 hover:border-slate-400'
              }`}
            >
              <input type="radio" name="type" className="sr-only" checked={form.type === t.id} onChange={() => set({ type: t.id as SchoolType })} />
              <span className="block font-bold text-slate-900">{t.label}</span>
              <span className="text-xs text-slate-600">{t.detail}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Nom de l’établissement *" className="sm:col-span-2">
          <input required maxLength={160} value={form.name} onChange={(e) => set({ name: e.target.value })} className={inputCls} />
        </Field>
        <Field label="Chef d’établissement *">
          <input required maxLength={120} value={form.directorName} onChange={(e) => set({ directorName: e.target.value })} className={inputCls} />
        </Field>
        <Field label="Téléphone">
          <input type="tel" maxLength={40} value={form.phone} onChange={(e) => set({ phone: e.target.value })} className={inputCls} />
        </Field>
        <Field label="DRENA">
          <input maxLength={120} value={form.drren} onChange={(e) => set({ drren: e.target.value })} className={inputCls} />
        </Field>
        <Field label="IEPP">
          <input maxLength={120} value={form.ief} onChange={(e) => set({ ief: e.target.value })} className={inputCls} />
        </Field>
        <Field label="Ville / Région">
          <input maxLength={100} value={form.region} onChange={(e) => set({ region: e.target.value })} className={inputCls} />
        </Field>
        <Field label="Année scolaire *">
          <input required minLength={4} maxLength={32} value={form.academicYear} onChange={(e) => set({ academicYear: e.target.value })} className={inputCls} />
        </Field>
      </div>
      {legacy && (
        <label className="flex gap-3 rounded-xl bg-accent-50 border border-accent-200 p-3 text-sm text-slate-800">
          <input type="checkbox" checked={importLegacy} onChange={(e) => setImportLegacy(e.target.checked)} className="mt-0.5 h-4 w-4 accent-primary-600" />
          <span>
            Reprendre les données déjà saisies sur cet appareil : {legacy.classes.length} classe(s), {legacy.students.length} élève(s),{' '}
            {legacy.grades.length} note(s).
          </span>
        </label>
      )}
      <ErrorText>{error}</ErrorText>
      <div className="flex gap-2">
        <button type="button" onClick={onBack} className="btn btn-ghost">
          Retour
        </button>
        <button type="submit" disabled={busy} className="btn btn-primary flex-1">
          {busy ? 'Création en cours…' : 'Créer l’établissement'}
        </button>
      </div>
    </form>
  );
};

/** Signed in, no space opened yet: choose one, join a school, or create one. */
export const WorkspaceGate: React.FC<{ session: Session }> = ({ session }) => {
  const [view, setView] = useState<'home' | 'create' | 'join'>('home');
  const workspaces = session.workspaces ?? [];
  const anonymous = !!session.user?.isAnonymous;
  if (view === 'create') {
    return (
      <Frame wide title="Créer mon établissement" subtitle="Ces informations figurent sur les bulletins et les reçus. Tout reste modifiable.">
        <CreateSchoolForm session={session} onBack={() => setView('home')} />
      </Frame>
    );
  }
  const choice = 'w-full text-left rounded-xl border border-slate-300 p-4 flex items-center gap-4 hover:border-primary-600 hover:bg-primary-50 transition';
  return (
    <Frame title="Mes espaces" subtitle={session.user?.displayName || session.user?.email || 'Espace parent'}>
      {workspaces.map((w) => (
        <button key={workspaceKey(w)} type="button" onClick={() => session.selectWorkspace(w)} className={choice}>
          <span className="w-10 h-10 rounded-lg bg-primary-600 text-white font-bold flex items-center justify-center shrink-0">{w.schoolName.slice(0, 1).toUpperCase()}</span>
          <span className="min-w-0 flex-1">
            <span className="block font-bold text-slate-900 truncate">{w.schoolName}</span>
            <span className="text-sm text-slate-600">{ROLE_LABELS[w.role].fr}</span>
          </span>
          <ArrowRight className="w-4 h-4 text-slate-500" />
        </button>
      ))}
      {view === 'join' ? (
        <CodeForm session={session} label="Code remis par l’établissement" placeholder="ENS-XXXX-XXXX" submit="Rejoindre" />
      ) : (
        <button type="button" onClick={() => setView('join')} className={choice}>
          <KeyRound className="w-6 h-6 text-accent-700 shrink-0" />
          <span>
            <span className="block font-bold text-slate-900">J’ai un code</span>
            <span className="text-sm text-slate-600">{anonymous ? 'Code parent remis par l’école' : 'Enseignant, éducateur, économe ou parent'}</span>
          </span>
        </button>
      )}
      {!anonymous && (
        <button type="button" onClick={() => setView('create')} className={choice}>
          <Building2 className="w-6 h-6 text-primary-700 shrink-0" />
          <span>
            <span className="block font-bold text-slate-900">Créer mon établissement</span>
            <span className="text-sm text-slate-600">Réservé au chef d’établissement</span>
          </span>
        </button>
      )}
      <button type="button" onClick={() => session.logout()} className="btn w-full text-slate-600">
        <LogOut className="w-4 h-4" />
        Déconnexion
      </button>
    </Frame>
  );
};

export const LoadingScreen: React.FC = () => (
  <div className="min-h-screen bg-primary-950 flex flex-col items-center justify-center gap-4 text-primary-100" role="status">
    <img src="/icon.svg" alt="" className="w-16 h-16 rounded-2xl animate-pulse" />
    <p className="text-sm">Ouverture de votre espace…</p>
  </div>
);
