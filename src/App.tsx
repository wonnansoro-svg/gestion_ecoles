import {
  ArrowLeftRight,
  ArrowRightLeft,
  Bell,
  BookOpen,
  Building2,
  Calculator,
  CalendarRange,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  CreditCard,
  FileText,
  Globe,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Monitor,
  Phone,
  School as SchoolIcon,
  Search,
  SlidersHorizontal,
  Table2,
  UserCog,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import React, { Component, ErrorInfo, lazy, ReactNode, Suspense, useCallback, useMemo, useRef, useState } from 'react';
import { LoadingScreen, LoginView, VerifyEmailView, WorkspaceGate } from './components/auth/AuthScreen';
import { WindowsInstallModal } from './components/WindowsInstallModal';
import { Empty } from './components/ui';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { usePWAInstall } from './hooks/usePWAInstall';
import { useSchoolStore } from './hooks/useSchoolStore';
import { Session, useSession, workspaceKey } from './hooks/useSession';
import { getTranslations } from './i18n';
import { Language, NavTab, Term, Workspace } from './types';
import { classResults, termLabel, termsOf } from './utils/calculations';
import { hasPrimary, hasSecondary } from './utils/presets';
import { isPrimaryClass } from './utils/primary';
import { requestPushPermission, sendBrowserPushNotification } from './utils/pushNotifications';
import { buildReports } from './utils/reports';
import { permissionsOf, pick, ROLE_LABELS, ROLE_TABS } from './utils/roles';
import { normalizeSearchText, studentMatchesQuery } from './utils/studentSearch';

// Each profile only downloads its own pages.
const page = <T extends object>(load: () => Promise<T>, name: keyof T) =>
  lazy(async () => ({ default: (await load())[name] as React.FC<any> })); // eslint-disable-line @typescript-eslint/no-explicit-any
const dashboards = () => import('./components/roles/Dashboards');
const DASHBOARDS = {
  director: page(dashboards, 'DirectorDashboard'),
  educator: page(dashboards, 'EducatorDashboard'),
  teacher: page(dashboards, 'TeacherDashboard'),
  accountant: page(dashboards, 'AccountantDashboard'),
};
const AttendanceAlertsView = page(() => import('./components/AttendanceAlertsView'), 'AttendanceAlertsView');
const AveragesView = page(() => import('./components/AveragesView'), 'AveragesView');
const ClassRosterView = page(() => import('./components/ClassRosterView'), 'ClassRosterView');
const ContactsView = page(() => import('./components/roles/ContactsView'), 'ContactsView');
const EvaluationsView = page(() => import('./components/roles/EvaluationsView'), 'EvaluationsView');
const FinanceView = page(() => import('./components/finance/FinanceView'), 'FinanceView');
const GradeEntryView = page(() => import('./components/GradeEntryView'), 'GradeEntryView');
const GradingView = page(() => import('./components/roles/GradingView'), 'GradingView');
const MessagingView = page(() => import('./components/MessagingView'), 'MessagingView');
const ParentPortalView = page(() => import('./components/ParentPortalView'), 'ParentPortalView');
const PrimarySchoolView = page(() => import('./components/PrimarySchoolView'), 'PrimarySchoolView');
const ProfileView = page(() => import('./components/roles/ProfileView'), 'ProfileView');
const ReportCardView = page(() => import('./components/ReportCardView'), 'ReportCardView');
const StaffView = page(() => import('./components/roles/StaffView'), 'StaffView');
const StructureView = page(() => import('./components/roles/StructureView'), 'StructureView');
const StudentsView = page(() => import('./components/roles/StudentsView'), 'StudentsView');
const YearView = page(() => import('./components/roles/YearView'), 'YearView');
const TransfersView = page(() => import('./components/roles/TransfersView'), 'TransfersView');

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(err: Error): ErrorBoundaryState {
    return { hasError: true, message: err.message };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application Error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-xl overflow-hidden">
            <div className="ci-flag-stripe h-1.5 -mx-6 -mt-6 mb-2" aria-hidden="true" />
            <h2 className="text-lg font-bold text-slate-900">Une erreur est survenue</h2>
            <p className="text-xs font-mono-num text-red-600 break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] w-full rounded-lg bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold"
            >
              Recharger l’application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <AppErrorBoundary>
      <Gate />
    </AppErrorBoundary>
  );
}

/** Nothing of a school is loaded before the sign-in and the choice of a space. */
function Gate() {
  const session = useSession();
  const [choosing, setChoosing] = useState(false);
  if (!session.authReady) return <LoadingScreen />;
  if (!session.user) return <LoginView session={session} />;
  if (!session.verified) return <VerifyEmailView session={session} />;
  if (!session.workspaces) return <LoadingScreen />;
  if (!session.active || choosing) {
    return (
      <WorkspaceGate
        session={{
          ...session,
          selectWorkspace: (w) => {
            session.selectWorkspace(w);
            setChoosing(false);
          },
          redeemCode: async (code, name) => {
            await session.redeemCode(code, name);
            setChoosing(false);
          },
          createSchool: async (input, importLegacy) => {
            await session.createSchool(input, importLegacy);
            setChoosing(false);
          },
        }}
      />
    );
  }
  return <Shell key={workspaceKey(session.active)} session={session} workspace={session.active} onSwitch={() => setChoosing(true)} />;
}

function Shell({ session, workspace, onSwitch }: { session: Session; workspace: Workspace; onSwitch: () => void }) {
  const { role } = workspace;
  const user = session.user!;
  const [lang, setLang] = useState<Language>('fr');
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [selectedTerm, setSelectedTerm] = useState<Term>(1);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [averagesStudentId, setAveragesStudentId] = useState<string>('');
  const [globalQuery, setGlobalQuery] = useState('');
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [pushState, setPushState] = useState<NotificationPermission>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'default'
  );

  const { isOnline } = useOnlineStatus();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 4000);
  }, []);
  const store = useSchoolStore(workspace, user, showToast);
  const t = getTranslations(lang);
  const L = pick(lang);
  const can = permissionsOf(role);
  const { dataset } = store;
  const { school } = dataset;
  const userName = store.member?.displayName || user.displayName || user.email || ROLE_LABELS[role][lang];
  // A school going from terms to semesters has no third period any more.
  const term = termsOf(school).includes(selectedTerm) ? selectedTerm : 1;
  const termOpen = !(school.closedTerms ?? []).includes(term);

  const effectiveClassId = dataset.classes.some((c) => c.id === selectedClassId) ? selectedClassId : dataset.classes[0]?.id || '';
  const currentClass = dataset.classes.find((c) => c.id === effectiveClassId);
  // Weighted averages on 20 only concern secondary classes; primary has its own page.
  const secondary = useMemo(() => {
    const classes = dataset.classes.filter((c) => !isPrimaryClass(c));
    const ids = new Set(classes.map((c) => c.id));
    return { ...dataset, classes, students: dataset.students.filter((s) => ids.has(s.classId)) };
  }, [dataset]);
  const secondaryClassId = secondary.classes.some((c) => c.id === effectiveClassId) ? effectiveClassId : secondary.classes[0]?.id || '';

  const needsResults = ['bulletins', 'roster', 'grades'].includes(activeTab);
  const resultsClassId = activeTab === 'bulletins' ? effectiveClassId : secondaryClassId;
  const { results, stats } = useMemo(
    () => classResults(dataset, needsResults ? resultsClassId : '', term),
    [dataset, needsResults, resultsClassId, term]
  );

  // Header search across every class: matches name or matricule.
  const globalMatches = useMemo(() => {
    if (!normalizeSearchText(globalQuery)) return [];
    return dataset.students.filter((s) => studentMatchesQuery(s, globalQuery)).slice(0, 8);
  }, [dataset.students, globalQuery]);

  const openStudent = (studentId: string) => {
    const st = dataset.students.find((s) => s.id === studentId);
    if (!st) return;
    setSelectedClassId(st.classId);
    setAveragesStudentId(st.id);
    setActiveTab('bulletins');
    setGlobalQuery('');
    setGlobalSearchOpen(false);
  };
  const open = (tab: NavTab, classId?: string) => {
    if (classId) setSelectedClassId(classId);
    setActiveTab(tab);
  };

  const cls = 'w-4 h-4';
  const navItems: { id: NavTab; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', label: t.nav.dashboard, icon: <LayoutDashboard className={cls} /> },
    { id: 'profile', label: L('Établissement', 'School profile'), icon: <Building2 className={cls} /> },
    { id: 'school', label: L('Classes & Matières', 'Classes & Subjects'), icon: <SchoolIcon className={cls} /> },
    { id: 'students', label: L('Élèves', 'Students'), icon: <Users className={cls} /> },
    { id: 'staff', label: L('Personnel & Codes', 'Staff & Codes'), icon: <UserCog className={cls} /> },
    { id: 'grading', label: L('Calcul des notes', 'Grading setup'), icon: <SlidersHorizontal className={cls} /> },
    { id: 'year', label: L('Années scolaires', 'School years'), icon: <CalendarRange className={cls} /> },
    { id: 'evaluations', label: L('Devoirs & Interrogations', 'Assessments'), icon: <ClipboardList className={cls} /> },
    { id: 'grades', label: t.nav.grades, icon: <BookOpen className={cls} /> },
    { id: 'primary', label: t.nav.primary, icon: <GraduationCap className={cls} /> },
    { id: 'averages', label: L('Moyennes', 'Averages'), icon: <Calculator className={cls} /> },
    { id: 'bulletins', label: L('Bulletins', 'Report cards'), icon: <FileText className={cls} /> },
    { id: 'roster', label: t.nav.roster, icon: <Table2 className={cls} /> },
    { id: 'attendance', label: t.nav.attendance, icon: <ClipboardCheck className={cls} /> },
    { id: 'transfers', label: L('Permutations', 'Transfers'), icon: <ArrowRightLeft className={cls} /> },
    { id: 'contacts', label: L('Contacts parents', 'Parent contacts'), icon: <Phone className={cls} /> },
    { id: 'messages', label: t.nav.messages, icon: <MessageSquare className={cls} /> },
    { id: 'fees', label: t.nav.fees, icon: <CreditCard className={cls} /> },
  ];
  const showPrimary = dataset.classes.some(isPrimaryClass) || (role === 'director' && hasPrimary(school.type) && school.type !== undefined);
  const showSecondary = secondary.classes.length > 0 || hasSecondary(school.type);
  const allowed = new Set(
    role === 'parent'
      ? []
      : ROLE_TABS[role].filter((id) => (id === 'primary' ? showPrimary : ['averages', 'roster', 'grades'].includes(id) ? showSecondary : true))
  );
  const group = (title: string, ids: NavTab[]) => ({ title, items: navItems.filter((i) => ids.includes(i.id) && allowed.has(i.id)) });
  const groupedNav = [
    group(t.navGroups.overview, ['dashboard']),
    group(t.navGroups.school, ['profile', 'school', 'students', 'staff', 'grading', 'year']),
    group(t.navGroups.assessment, ['evaluations', 'grades', 'primary', 'averages', 'bulletins', 'roster']),
    group(t.navGroups.schoolLife, ['attendance', 'transfers', 'contacts', 'messages', 'fees']),
  ].filter((g) => g.items.length > 0);

  const handleEnablePush = async () => {
    const perm = await requestPushPermission();
    setPushState(perm);
    if (perm === 'granted') {
      await sendBrowserPushNotification('EduNote Pro', L('Les alertes s’affichent sur cet appareil quand votre espace est ouvert.', 'Alerts show on this device while your space is open.'));
      showToast(t.pushEnabled);
    }
  };

  const schoolName = school.name.trim() || workspace.schoolName;
  const currentTitle = role === 'parent' ? t.nav.parent_portal : navItems.find((i) => i.id === activeTab)?.label ?? '';

  const publish = async () => {
    if (!currentClass) return;
    if (!window.confirm(L(`Publier les résultats de ${currentClass.name} (${termLabel(school, term)}) ? Les parents les verront aussitôt.`, `Publish ${currentClass.name} results to parents?`))) return;
    if (await store.publishReports(buildReports(school, currentClass, results, stats, term, userName))) showToast(L('Résultats publiés aux parents', 'Results published'));
  };
  const publishedHere = dataset.reports.filter((r) => r.classId === effectiveClassId && r.term === term);
  const unpublish = async () => {
    if (await store.unpublishReports(publishedHere.map((r) => r.id))) showToast(L('Résultats retirés de l’espace parent', 'Results withdrawn'));
  };

  const renderPage = () => {
    if (store.denied) {
      return (
        <Empty icon={<UserCog className="w-6 h-6" />} title={L('Accès fermé', 'Access closed')} text={L('Votre accès à cet établissement a été suspendu ou retiré. Contactez le chef d’établissement.', 'Your access was suspended. Contact the head of school.')}>
          <button type="button" onClick={onSwitch} className="btn btn-primary">{L('Mes espaces', 'My spaces')}</button>
        </Empty>
      );
    }
    if (!store.ready) return <p className="py-20 text-center text-sm text-slate-600" role="status">{L('Chargement…', 'Loading…')}</p>;
    const me = { uid: user.uid, name: userName };
    if (role === 'parent') {
      return <ParentPortalView store={store} lang={lang} user={me} onAddChild={onSwitch} onSendMessage={store.addMessage} />;
    }
    const classProps = { selectedClassId: effectiveClassId, onSelectClass: setSelectedClassId, lang, onToast: showToast };
    const secondaryProps = { dataset: secondary, ...classProps, selectedClassId: secondaryClassId, selectedTerm: term, onSelectTerm: setSelectedTerm, results, stats };
    const member = store.member;
    switch (allowed.has(activeTab) ? activeTab : 'dashboard') {
      case 'profile':
        return <ProfileView store={store} lang={lang} onToast={showToast} />;
      case 'school':
        return <StructureView store={store} {...classProps} />;
      case 'students':
        return <StudentsView store={store} {...classProps} />;
      case 'staff':
        return <StaffView store={store} lang={lang} onToast={showToast} />;
      case 'grading':
        return <GradingView store={store} lang={lang} onToast={showToast} />;
      case 'year':
        return <YearView store={store} lang={lang} canChange={can.configure} onToast={showToast} onOpen={open} />;
      case 'evaluations':
        return <EvaluationsView store={store} {...classProps} term={term} onSelectTerm={setSelectedTerm} />;
      case 'grades':
        return (
          <GradeEntryView
            {...secondaryProps}
            canEdit={can.grade && termOpen}
            canEditSubject={(id: string) => !!member && (member.classIds.includes(secondaryClassId) || member.subjectIds.includes(id))}
            onUpsertGrade={store.saveGrades}
            onDeleteGrade={store.deleteGrade}
          />
        );
      case 'primary':
        return (
          <PrimarySchoolView
            dataset={dataset}
            {...classProps}
            selectedTerm={term}
            onSelectTerm={setSelectedTerm}
            onUpsertClass={store.saveClasses}
            onUpsertSubject={store.saveSubjects}
            onUpsertGrade={store.saveGrades}
            onDeleteGrade={store.deleteGrade}
            canGrade={can.grade && termOpen}
            canConfigure={can.configure}
          />
        );
      case 'averages':
        return <AveragesView dataset={secondary} lang={lang} selectedStudentId={averagesStudentId} onSelectStudent={setAveragesStudentId} onOpenTab={open} />;
      case 'bulletins':
        return (
          <ReportCardView
            dataset={dataset}
            {...classProps}
            selectedTerm={term}
            onSelectTerm={setSelectedTerm}
            results={results}
            stats={stats}
            preferredStudentId={averagesStudentId}
            publication={can.publish ? { publishedAt: publishedHere[0]?.publishedAtIso ?? null, onPublish: publish, onUnpublish: unpublish } : undefined}
          />
        );
      case 'roster':
        return <ClassRosterView {...secondaryProps} />;
      case 'attendance':
        return (
          <AttendanceAlertsView
            dataset={dataset}
            {...classProps}
            isOnline={isOnline}
            canEdit={can.attendance}
            onUpsertAttendance={store.saveAttendance}
            onAddNotification={store.addNotifications}
          />
        );
      case 'transfers':
        return <TransfersView store={store} lang={lang} userName={userName} onToast={showToast} />;
      case 'contacts':
        return <ContactsView store={store} {...classProps} role={role} />;
      case 'fees':
        return <FinanceView store={store} lang={lang} canWrite={can.finance} user={me} onToast={showToast} />;
      case 'messages':
        return <MessagingView dataset={dataset} selectedClassId={effectiveClassId} onSelectClass={setSelectedClassId} lang={lang} senderRole={role} senderUid={user.uid} senderName={userName} onSendMessage={store.addMessage} />;
      default: {
        const Dashboard = DASHBOARDS[role];
        return <Dashboard store={store} lang={lang} term={term} onSelectTerm={setSelectedTerm} onOpen={open} />;
      }
    }
  };

  return (
    <>
      <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-canvas text-slate-900 flex">
        {/* Mobile/Tablet Drawer Backdrop */}
        <AnimatePresence>
          {sidebarOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSidebarOpen(false)}
              className="no-print fixed inset-0 z-30 bg-primary-950/50 backdrop-blur-[2px] lg:hidden"
            />
          )}
        </AnimatePresence>

        {/* Sidebar Navigation */}
        <aside
          className={`no-print fixed inset-y-0 left-0 z-40 w-[272px] bg-gradient-to-b from-primary-900 via-primary-950 to-[#001a11] text-primary-50 flex flex-col transition-transform duration-300 ease-out lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
            sidebarOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
          }`}
        >
          <div className="ci-flag-stripe h-1.5 shrink-0" aria-hidden="true" />
          <div className="flex-1 min-h-0 overflow-y-auto sidebar-scroll p-4 space-y-5">
            {/* Brand */}
            <div className="flex items-center justify-between px-1 pt-1">
              <div className="flex items-center gap-3 min-w-0">
                <img src={school.logo || '/icon.svg'} alt="" className={`w-10 h-10 rounded-xl shadow-lg shadow-black/20 ${school.logo ? 'bg-white object-contain p-0.5' : ''}`} />
                <div className="min-w-0">
                  <span className="block font-display text-lg font-extrabold tracking-tight text-white leading-tight">
                    {t.appName}
                  </span>
                  <span className="block text-xs text-primary-200 truncate">{ROLE_LABELS[role][lang]}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="lg:hidden p-2 rounded-lg text-primary-200 hover:text-white hover:bg-white/10"
                aria-label={t.common.close}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Navigation Links */}
            {role !== 'parent' ? (
              <nav className="space-y-4" aria-label="Navigation principale">
                {groupedNav.map((group) => (
                  <div key={group.title}>
                    <p className="px-3 mb-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-primary-300/80">
                      {group.title}
                    </p>
                    <div className="space-y-0.5">
                      {group.items.map((item) => {
                        const active = activeTab === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              setActiveTab(item.id);
                              setSidebarOpen(false);
                            }}
                            aria-current={active ? 'page' : undefined}
                            className={`group relative w-full min-h-[42px] flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors text-left ${
                              active
                                ? 'bg-white/10 text-white font-semibold'
                                : 'text-primary-100/90 hover:bg-white/5 hover:text-white font-medium'
                            }`}
                          >
                            {active && (
                              <motion.span
                                layoutId="nav-indicator"
                                className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full bg-accent-500"
                                transition={{ type: 'spring', stiffness: 500, damping: 38 }}
                              />
                            )}
                            <span
                              className={`transition-colors ${active ? 'text-accent-400' : 'text-primary-300 group-hover:text-accent-300'}`}
                            >
                              {item.icon}
                            </span>
                            <span className="truncate">{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </nav>
            ) : (
              <div className="space-y-2 px-1">
                <div className="w-full min-h-[44px] flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold bg-white/10 text-white">
                  <Users className="w-4 h-4 text-accent-400" />
                  {t.nav.parent_portal}
                </div>
                <p className="text-xs text-primary-200 px-2 leading-relaxed">{L('Résultats, absences, scolarité et messages de vos enfants.', 'Your children’s results, attendance, fees and messages.')}</p>
              </div>
            )}
          </div>

          {/* Sidebar Footer Utilities: Connectivity, Push, Install, Auth */}
          <div className="shrink-0 p-4 border-t border-white/10 space-y-2.5 bg-black/15">
            <div className="flex flex-col items-start gap-1 px-1 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold whitespace-nowrap" aria-live="polite">
                {isOnline ? (
                  <>
                    <span className="relative flex w-2 h-2">
                      <span className="absolute inline-flex h-full w-full rounded-full bg-primary-400 opacity-60 animate-ping" />
                      <span className="relative inline-flex w-2 h-2 rounded-full bg-primary-400" />
                    </span>
                    <span className="text-primary-100">{store.hasPendingWrites ? L('En ligne · envoi en cours', 'Online · syncing') : t.online}</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="w-3.5 h-3.5 text-accent-400" />
                    <span className="text-accent-200">{t.offline}</span>
                  </>
                )}
              </span>
              {store.hasPendingWrites && !isOnline && <span className="text-xs text-accent-200">{L('Saisies en attente d’envoi', 'Waiting to sync')}</span>}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleEnablePush}
                className="min-h-[40px] flex items-center justify-center gap-1.5 rounded-lg bg-white/5 hover:bg-white/10 ring-1 ring-white/10 px-2 text-xs font-semibold text-primary-50 transition"
                title={pushState === 'granted' ? t.pushEnabled : t.enablePush}
              >
                <Bell className={`w-3.5 h-3.5 ${pushState === 'granted' ? 'text-primary-300' : 'text-accent-400'}`} />
                <span className="truncate">{pushState === 'granted' ? t.pushEnabledShort : t.enablePushShort}</span>
              </button>
              {!isInstalled ? (
                <button
                  type="button"
                  onClick={() => setInstallModalOpen(true)}
                  className="min-h-[40px] flex items-center justify-center gap-1.5 rounded-lg bg-white/5 hover:bg-white/10 ring-1 ring-white/10 px-2 text-xs font-semibold text-primary-50 transition"
                  title={t.installWindows}
                >
                  <Monitor className="w-3.5 h-3.5 text-accent-400" />
                  <span className="truncate">{t.installShort}</span>
                </button>
              ) : (
                <span />
              )}
            </div>

            <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-white/5 ring-1 ring-white/10">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-8 h-8 shrink-0 rounded-full bg-accent-500 text-slate-950 text-xs font-bold flex items-center justify-center">
                  {(userName || '?').slice(0, 1).toUpperCase()}
                </span>
                <p className="text-xs font-semibold text-white truncate">{userName}</p>
              </div>
              <span className="flex">
                <button type="button" onClick={onSwitch} className="p-2 rounded-lg text-primary-200 hover:text-white hover:bg-white/10" title={L('Mes espaces', 'My spaces')} aria-label={L('Mes espaces', 'My spaces')}>
                  <ArrowLeftRight className="w-4 h-4" />
                </button>
                <button type="button" onClick={() => session.logout()} className="p-2 rounded-lg text-primary-200 hover:text-white hover:bg-white/10" title={t.signOut} aria-label={t.signOut}>
                  <LogOut className="w-4 h-4" />
                </button>
              </span>
            </div>
          </div>
        </aside>

        {/* Main Viewport */}
        <div className="flex-1 flex flex-col min-w-0">
          <header className="no-print sticky top-0 z-20 bg-white/85 backdrop-blur-md border-b border-slate-200/80">
            <div className="ci-flag-stripe h-1 lg:hidden" aria-hidden="true" />
            <div className="px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setSidebarOpen(true)}
                  className="lg:hidden min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
                  aria-label="Menu"
                >
                  <Menu className="w-5 h-5" />
                </button>
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wider text-accent-700 truncate">{currentTitle}</p>
                  <p className="text-sm sm:text-base font-bold text-slate-900 truncate font-display">{schoolName}</p>
                </div>
              </div>

              {(role === 'director' || role === 'educator' || role === 'teacher') && dataset.classes.length > 0 && (
                <div className="relative flex-1 max-w-md min-w-0 hidden sm:block">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={globalQuery}
                    onChange={(e) => {
                      setGlobalQuery(e.target.value);
                      setGlobalSearchOpen(true);
                    }}
                    onFocus={() => setGlobalSearchOpen(true)}
                    onBlur={() => setTimeout(() => setGlobalSearchOpen(false), 150)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && globalMatches[0]) openStudent(globalMatches[0].id);
                      if (e.key === 'Escape') setGlobalSearchOpen(false);
                    }}
                    placeholder={t.common.globalSearch}
                    aria-label={t.common.globalSearch}
                    className="w-full min-h-[40px] pl-9 pr-3 rounded-full border border-slate-200 bg-slate-100/80 text-sm transition focus:bg-white focus:border-primary-500"
                  />
                  <AnimatePresence>
                    {globalSearchOpen && normalizeSearchText(globalQuery) && (
                      <motion.div
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.15 }}
                        className="absolute left-0 right-0 top-full mt-2 z-30 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden"
                      >
                        {globalMatches.length === 0 ? (
                          <p className="px-4 py-3 text-sm text-slate-500">{t.common.noResults}</p>
                        ) : (
                          globalMatches.map((st) => (
                            <button
                              key={st.id}
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => openStudent(st.id)}
                              className="w-full text-left px-4 py-2.5 hover:bg-primary-50 flex items-center justify-between gap-3 transition-colors"
                            >
                              <span className="text-sm font-semibold text-slate-900 truncate">
                                {st.lastName.toUpperCase()} {st.firstName}
                              </span>
                              <span className="text-xs font-mono-num text-slate-500 whitespace-nowrap">
                                {st.matricule} ·{' '}
                                {dataset.classes.find((c) => c.id === st.classId)?.name ?? '—'}
                              </span>
                            </button>
                          ))
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}

              <div className="flex items-center gap-3 shrink-0">
                {dataset.school.academicYear && (
                  <span className="hidden xl:inline-flex items-center rounded-full bg-primary-50 px-3 py-1 text-xs font-semibold text-primary-800 font-mono-num ring-1 ring-primary-100">
                    {dataset.school.academicYear}
                  </span>
                )}
                <div className="inline-flex items-center p-1 bg-slate-100 rounded-full" role="group" aria-label="Langue">
                  <Globe className="w-3.5 h-3.5 text-slate-500 ml-1.5 mr-0.5" />
                  {(['fr', 'en'] as Language[]).map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => setLang(code)}
                      aria-pressed={lang === code}
                      className={`min-h-[30px] px-2.5 text-xs font-bold uppercase rounded-full transition ${
                        lang === code ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      {code}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </header>

          {/* Offline Notice Banner (only shown when actually offline) */}
          <AnimatePresence>
            {!isOnline && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="no-print overflow-hidden bg-accent-50 border-b border-accent-200"
              >
                <p className="px-4 sm:px-6 py-2.5 flex items-center gap-2 text-xs font-semibold text-accent-900">
                  <WifiOff className="w-4 h-4 text-accent-700 shrink-0" />
                  {t.offlineBanner}
                </p>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Active Page Content */}
          <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22, ease: 'easeOut' }}
              >
                <Suspense fallback={<p className="py-20 text-center text-sm text-slate-600">{L('Chargement…', 'Loading…')}</p>}>{renderPage()}</Suspense>
              </motion.div>
            </AnimatePresence>
          </main>

          <footer className="no-print px-6 py-4 text-center text-xs text-slate-600">
            <span className="ci-flag-dots mr-2" aria-hidden="true" />
            {t.appName} · {t.footer}
          </footer>
        </div>

        {/* Toast Notification */}
        <div className="no-print fixed bottom-5 right-5 z-50" aria-live="polite">
          <AnimatePresence>
            {toast && (
              <motion.div
                key={toast}
                initial={{ opacity: 0, y: 16, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.98 }}
                transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                className="flex items-center gap-2.5 rounded-xl bg-primary-950 pl-3 pr-4 py-3 text-sm font-medium text-white shadow-2xl ring-1 ring-white/10"
              >
                <CheckCircle2 className="w-5 h-5 text-accent-400 shrink-0" />
                {toast}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Windows / Tablet Install Modal */}
        <WindowsInstallModal
          open={installModalOpen}
          onClose={() => setInstallModalOpen(false)}
          lang={lang}
          isInstallable={isInstallable}
          isInstalled={isInstalled}
          isIOS={isIOS}
          onTriggerInstall={install}
        />
      </div>
      </MotionConfig>
    </>
  );
}
