import {
  Bell,
  BookOpen,
  Building2,
  Calculator,
  CheckCircle2,
  ClipboardCheck,
  CreditCard,
  FileText,
  GraduationCap,
  Globe,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  MessageSquare,
  Monitor,
  RefreshCw,
  Search,
  ShieldCheck,
  Table2,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import React, { Component, ErrorInfo, ReactNode, useMemo, useState } from 'react';
import { AttendanceAlertsView } from './components/AttendanceAlertsView';
import { AveragesView } from './components/AveragesView';
import { ClassRosterView } from './components/ClassRosterView';
import { DashboardView } from './components/DashboardView';
import { FeesModuleView } from './components/FeesModuleView';
import { GradeEntryView } from './components/GradeEntryView';
import { MessagingView } from './components/MessagingView';
import { OnboardingView } from './components/OnboardingView';
import { ParentPortalView } from './components/ParentPortalView';
import { PrimarySchoolView } from './components/PrimarySchoolView';
import { ReportCardView } from './components/ReportCardView';
import { SchoolSetupView } from './components/SchoolSetupView';
import { WindowsInstallModal } from './components/WindowsInstallModal';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { usePWAInstall } from './hooks/usePWAInstall';
import { useSchoolStore } from './hooks/useSchoolStore';
import { getTranslations } from './i18n';
import { Language, NavTab, PortalMode, Term } from './types';
import { computeClassResults } from './utils/calculations';
import { requestPushPermission, sendBrowserPushNotification } from './utils/pushNotifications';
import { normalizeSearchText, studentMatchesQuery } from './utils/studentSearch';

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
  const [lang, setLang] = useState<Language>('fr');
  const [portalMode, setPortalMode] = useState<PortalMode>('teacher');
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [selectedTerm, setSelectedTerm] = useState<Term>(1);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [averagesStudentId, setAveragesStudentId] = useState<string>('');
  const [globalQuery, setGlobalQuery] = useState('');
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [pushState, setPushState] = useState<NotificationPermission>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'default'
  );

  const { isOnline } = useOnlineStatus();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const store = useSchoolStore(isOnline);
  const t = getTranslations(lang);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  // Ensure selectedClassId stays valid if classes change
  const effectiveClassId = useMemo(() => {
    if (store.dataset.classes.some((c) => c.id === selectedClassId)) {
      return selectedClassId;
    }
    return store.dataset.classes[0]?.id || '';
  }, [store.dataset.classes, selectedClassId]);

  const { results, stats } = useMemo(
    () =>
      computeClassResults(
        store.dataset.students,
        store.dataset.subjects,
        store.dataset.grades,
        effectiveClassId,
        selectedTerm
      ),
    [store.dataset.students, store.dataset.subjects, store.dataset.grades, effectiveClassId, selectedTerm]
  );

  // Header search across every class: matches name or matricule.
  const globalMatches = useMemo(() => {
    if (!normalizeSearchText(globalQuery)) return [];
    return store.dataset.students.filter((s) => studentMatchesQuery(s, globalQuery)).slice(0, 8);
  }, [store.dataset.students, globalQuery]);

  const openStudentAverages = (studentId: string) => {
    const st = store.dataset.students.find((s) => s.id === studentId);
    if (!st) return;
    setSelectedClassId(st.classId);
    setAveragesStudentId(st.id);
    setActiveTab('averages');
    setGlobalQuery('');
    setGlobalSearchOpen(false);
  };

  const navItems: { id: NavTab; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', label: t.nav.dashboard, icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'school', label: t.nav.school, icon: <Building2 className="w-4 h-4" /> },
    { id: 'grades', label: t.nav.grades, icon: <BookOpen className="w-4 h-4" /> },
    { id: 'averages', label: t.nav.averages, icon: <Calculator className="w-4 h-4" /> },
    { id: 'primary', label: t.nav.primary, icon: <GraduationCap className="w-4 h-4" /> },
    { id: 'bulletins', label: t.nav.bulletins, icon: <FileText className="w-4 h-4" /> },
    { id: 'roster', label: t.nav.roster, icon: <Table2 className="w-4 h-4" /> },
    { id: 'attendance', label: t.nav.attendance, icon: <ClipboardCheck className="w-4 h-4" /> },
    { id: 'fees', label: t.nav.fees, icon: <CreditCard className="w-4 h-4" /> },
    { id: 'messages', label: t.nav.messages, icon: <MessageSquare className="w-4 h-4" /> },
  ];

  const handleEnablePush = async () => {
    const perm = await requestPushPermission();
    setPushState(perm);
    if (perm === 'granted') {
      await sendBrowserPushNotification(
        'EduNote Pro',
        lang === 'fr'
          ? 'Les notifications push sont maintenant activées sur cet appareil.'
          : 'Push notifications are now active on this device.'
      );
      showToast(t.pushEnabled);
    }
  };

  const groupedNav: { title: string; items: typeof navItems }[] = [
    { title: t.navGroups.overview, items: navItems.filter((i) => i.id === 'dashboard') },
    { title: t.navGroups.school, items: navItems.filter((i) => i.id === 'school' || i.id === 'primary') },
    {
      title: t.navGroups.assessment,
      items: navItems.filter((i) => ['grades', 'averages', 'bulletins', 'roster'].includes(i.id)),
    },
    {
      title: t.navGroups.schoolLife,
      items: navItems.filter((i) => ['attendance', 'fees', 'messages'].includes(i.id)),
    },
  ];

  const hasClasses = store.dataset.classes.length > 0;
  const showOnboarding =
    portalMode === 'teacher' && !hasClasses && activeTab !== 'school' && activeTab !== 'primary';
  const schoolName = store.dataset.school.name.trim() || t.appName;
  const currentTitle =
    portalMode === 'parent' ? t.nav.parent_portal : navItems.find((i) => i.id === activeTab)?.label ?? '';

  return (
    <AppErrorBoundary>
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
                <img src="/icon.svg" alt="" className="w-10 h-10 rounded-xl shadow-lg shadow-black/20" />
                <div className="min-w-0">
                  <span className="block font-display text-lg font-extrabold tracking-tight text-white leading-tight">
                    {t.appName}
                  </span>
                  <span className="block text-[11px] text-primary-200 truncate">{t.tagline}</span>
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

            {/* Workspace Switcher: Teacher vs Parent Portal */}
            <div className="relative grid grid-cols-2 p-1 bg-black/25 rounded-xl ring-1 ring-white/10">
              {(['teacher', 'parent'] as PortalMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    setPortalMode(mode);
                    if (mode === 'parent') setActiveTab('parent_portal');
                    else if (activeTab === 'parent_portal') setActiveTab('dashboard');
                    setSidebarOpen(false);
                  }}
                  className={`relative z-10 min-h-[38px] px-2 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                    portalMode === mode ? 'text-slate-950' : 'text-primary-100 hover:text-white'
                  }`}
                >
                  {portalMode === mode && (
                    <motion.span
                      layoutId="portal-pill"
                      className="absolute inset-0 -z-10 rounded-lg bg-accent-500 shadow-md shadow-accent-900/30"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    />
                  )}
                  <span title={mode === 'teacher' ? t.teacherSpace : t.parentSpace}>{mode === 'teacher' ? t.teacherSpaceShort : t.parentSpaceShort}</span>
                </button>
              ))}
            </div>

            {/* Navigation Links */}
            {portalMode === 'teacher' ? (
              <nav className="space-y-4" aria-label="Navigation principale">
                {groupedNav.map((group) => (
                  <div key={group.title}>
                    <p className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-primary-300/80">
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
                <p className="text-xs text-primary-200 px-2 leading-relaxed">{t.parentPortal.accessPrompt}</p>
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
                    <span className="text-primary-100">{t.online}</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="w-3.5 h-3.5 text-accent-400" />
                    <span className="text-accent-200">{t.offline}</span>
                  </>
                )}
              </span>
              {store.pendingOps.length > 0 && (
                <span className="font-mono-num text-[11px] text-accent-200">
                  {store.pendingOps.length} {t.pendingSync}
                </span>
              )}
            </div>
            {store.pendingOps.length > 0 && isOnline && store.user && (
              <button
                type="button"
                onClick={() => store.syncPendingNow()}
                disabled={store.syncing}
                className="w-full min-h-[36px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${store.syncing ? 'animate-spin' : ''}`} />
                {t.syncNow}
              </button>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleEnablePush}
                className="min-h-[40px] flex items-center justify-center gap-1.5 rounded-lg bg-white/5 hover:bg-white/10 ring-1 ring-white/10 px-2 text-[11px] font-semibold text-primary-50 transition"
                title={pushState === 'granted' ? t.pushEnabled : t.enablePush}
              >
                <Bell className={`w-3.5 h-3.5 ${pushState === 'granted' ? 'text-primary-300' : 'text-accent-400'}`} />
                <span className="truncate">{pushState === 'granted' ? t.pushEnabledShort : t.enablePushShort}</span>
              </button>
              {!isInstalled ? (
                <button
                  type="button"
                  onClick={() => setInstallModalOpen(true)}
                  className="min-h-[40px] flex items-center justify-center gap-1.5 rounded-lg bg-white/5 hover:bg-white/10 ring-1 ring-white/10 px-2 text-[11px] font-semibold text-primary-50 transition"
                  title={t.installWindows}
                >
                  <Monitor className="w-3.5 h-3.5 text-accent-400" />
                  <span className="truncate">{t.installShort}</span>
                </button>
              ) : (
                <span />
              )}
            </div>

            {store.user ? (
              <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-white/5 ring-1 ring-white/10">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-8 h-8 shrink-0 rounded-full bg-accent-500 text-slate-950 text-xs font-bold flex items-center justify-center">
                    {(store.user.displayName || store.user.email || '?').slice(0, 1).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">
                      {store.user.displayName || store.user.email}
                    </p>
                    <p className="text-[11px] text-primary-300 inline-flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3" /> {t.cloudSync}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => store.logout()}
                  className="p-2 rounded-lg text-primary-200 hover:text-white hover:bg-white/10"
                  title={t.signOut}
                  aria-label={t.signOut}
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => store.signInWithGoogle()}
                className="w-full min-h-[42px] flex items-center justify-center gap-2 rounded-lg bg-accent-500 hover:bg-accent-400 px-3 text-xs font-bold text-slate-950 shadow-md shadow-black/20 transition"
              >
                <LogIn className="w-4 h-4" />
                {t.signInGoogle}
              </button>
            )}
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
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-accent-700 truncate">{currentTitle}</p>
                  <p className="text-sm sm:text-base font-bold text-slate-900 truncate font-display">{schoolName}</p>
                </div>
              </div>

              {portalMode === 'teacher' && hasClasses && (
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
                      if (e.key === 'Enter' && globalMatches[0]) openStudentAverages(globalMatches[0].id);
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
                              onClick={() => openStudentAverages(st.id)}
                              className="w-full text-left px-4 py-2.5 hover:bg-primary-50 flex items-center justify-between gap-3 transition-colors"
                            >
                              <span className="text-sm font-semibold text-slate-900 truncate">
                                {st.lastName.toUpperCase()} {st.firstName}
                              </span>
                              <span className="text-xs font-mono-num text-slate-500 whitespace-nowrap">
                                {st.matricule} ·{' '}
                                {store.dataset.classes.find((c) => c.id === st.classId)?.name ?? '—'}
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
                {store.dataset.school.academicYear && (
                  <span className="hidden xl:inline-flex items-center rounded-full bg-primary-50 px-3 py-1 text-xs font-semibold text-primary-800 font-mono-num ring-1 ring-primary-100">
                    {store.dataset.school.academicYear}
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
                key={`${portalMode}-${showOnboarding ? 'onboarding' : activeTab}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22, ease: 'easeOut' }}
              >
            {showOnboarding ? (
              <OnboardingView
                lang={lang}
                schoolConfigured={!!store.dataset.school.name.trim()}
                hasStudents={store.dataset.students.length > 0}
                onOpen={(tab) => setActiveTab(tab)}
              />
            ) : portalMode === 'parent' || activeTab === 'parent_portal' ? (
              <ParentPortalView
                dataset={store.dataset}
                lang={lang}
                userEmail={store.user?.email}
                onUpsertFee={async (f) => {
                  await store.upsertFee(f);
                }}
                onSendMessage={async (m) => {
                  await store.addMessage(m);
                }}
                onToast={showToast}
              />
            ) : activeTab === 'dashboard' ? (
              <DashboardView
                dataset={store.dataset}
                selectedClassId={effectiveClassId}
                onSelectClass={setSelectedClassId}
                selectedTerm={selectedTerm}
                onSelectTerm={setSelectedTerm}
                results={results}
                stats={stats}
                lang={lang}
                onNavigateTab={(tab) => setActiveTab(tab)}
              />
            ) : activeTab === 'school' ? (
              <SchoolSetupView
                dataset={store.dataset}
                selectedClassId={effectiveClassId}
                onSelectClass={setSelectedClassId}
                lang={lang}
                onSaveSchool={async (s) => {
                  await store.updateSchool(s);
                }}
                onUpsertClass={async (c) => {
                  await store.upsertClass(c);
                }}
                onUpsertSubject={async (s) => {
                  await store.upsertSubject(s);
                }}
                onDeleteSubject={async (id) => {
                  await store.deleteSubject(id);
                }}
                onUpsertStudent={async (st) => {
                  await store.upsertStudent(st);
                }}
                onDeleteStudent={async (id) => {
                  await store.deleteStudent(id);
                }}
                onToast={showToast}
              />
            ) : activeTab === 'grades' ? (
              <GradeEntryView
                dataset={store.dataset}
                selectedClassId={effectiveClassId}
                onSelectClass={setSelectedClassId}
                selectedTerm={selectedTerm}
                onSelectTerm={setSelectedTerm}
                results={results}
                lang={lang}
                onUpsertGrade={async (g) => {
                  await store.upsertGrade(g);
                }}
              />
            ) : activeTab === 'averages' ? (
              <AveragesView
                dataset={store.dataset}
                lang={lang}
                selectedStudentId={averagesStudentId}
                onSelectStudent={setAveragesStudentId}
                onOpenTab={(tab, classId) => {
                  setSelectedClassId(classId);
                  setActiveTab(tab);
                }}
              />
            ) : activeTab === 'primary' ? (
              <PrimarySchoolView
                dataset={store.dataset}
                lang={lang}
                selectedClassId={effectiveClassId}
                onSelectClass={setSelectedClassId}
                selectedTerm={selectedTerm}
                onSelectTerm={setSelectedTerm}
                onUpsertClass={async (c) => {
                  await store.upsertClass(c);
                }}
                onUpsertSubject={async (s) => {
                  await store.upsertSubject(s);
                }}
                onDeleteSubject={async (id) => {
                  await store.deleteSubject(id);
                }}
                onUpsertStudent={async (st) => {
                  await store.upsertStudent(st);
                }}
                onUpsertGrade={async (g) => {
                  await store.upsertGrade(g);
                }}
                onDeleteGrade={async (id) => {
                  await store.deleteGrade(id);
                }}
                onToast={showToast}
              />
            ) : activeTab === 'bulletins' ? (
              <ReportCardView
                dataset={store.dataset}
                selectedClassId={effectiveClassId}
                onSelectClass={setSelectedClassId}
                selectedTerm={selectedTerm}
                onSelectTerm={setSelectedTerm}
                results={results}
                stats={stats}
                lang={lang}
                preferredStudentId={averagesStudentId}
              />
            ) : activeTab === 'roster' ? (
              <ClassRosterView
                dataset={store.dataset}
                selectedClassId={effectiveClassId}
                onSelectClass={setSelectedClassId}
                selectedTerm={selectedTerm}
                onSelectTerm={setSelectedTerm}
                results={results}
                stats={stats}
                lang={lang}
              />
            ) : activeTab === 'attendance' ? (
              <AttendanceAlertsView
                dataset={store.dataset}
                selectedClassId={effectiveClassId}
                onSelectClass={setSelectedClassId}
                lang={lang}
                isOnline={isOnline}
                onUpsertAttendance={async (a) => {
                  await store.upsertAttendance(a);
                }}
                onAddNotification={async (n) => {
                  await store.addNotificationLog(n);
                }}
                onToast={showToast}
              />
            ) : activeTab === 'fees' ? (
              <FeesModuleView
                dataset={store.dataset}
                selectedClassId={effectiveClassId}
                onSelectClass={setSelectedClassId}
                lang={lang}
                onUpsertFee={async (f) => {
                  await store.upsertFee(f);
                }}
                onToast={showToast}
              />
            ) : (
              <MessagingView
                dataset={store.dataset}
                selectedClassId={effectiveClassId}
                lang={lang}
                senderRole="teacher"
                senderUid={store.user?.uid || store.dataset.school.ownerId}
                senderName={
                  store.dataset.classes.find((c) => c.id === effectiveClassId)?.teacherName ||
                  store.dataset.school.directorName
                }
                onSendMessage={async (m) => {
                  await store.addMessage(m);
                }}
              />
            )}
              </motion.div>
            </AnimatePresence>
          </main>

          <footer className="no-print px-6 py-4 text-center text-[11px] text-slate-400">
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
    </AppErrorBoundary>
  );
}
