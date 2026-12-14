import {
  Bell,
  BookOpen,
  Building2,
  Calculator,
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
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import React, { Component, ErrorInfo, ReactNode, useMemo, useState } from 'react';
import { AttendanceAlertsView } from './components/AttendanceAlertsView';
import { AveragesView } from './components/AveragesView';
import { ClassRosterView } from './components/ClassRosterView';
import { DashboardView } from './components/DashboardView';
import { FeesModuleView } from './components/FeesModuleView';
import { GradeEntryView } from './components/GradeEntryView';
import { MessagingView } from './components/MessagingView';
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
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-lg font-bold text-slate-900">Une erreur est survenue</h2>
            <p className="text-xs font-mono-num text-red-600 break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] w-full rounded-lg bg-slate-900 text-white text-sm font-semibold"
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
  const [selectedClassId, setSelectedClassId] = useState<string>('cls-6a');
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

  const { isOnline, simulatedOffline, setSimulatedOffline } = useOnlineStatus();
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

  return (
    <AppErrorBoundary>
      <div className="min-h-screen bg-slate-50 text-slate-900 flex">
        {/* Mobile/Tablet Drawer Backdrop */}
        {sidebarOpen && (
          <div
            onClick={() => setSidebarOpen(false)}
            className="no-print fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          />
        )}

        {/* Sidebar Navigation */}
        <aside
          className={`no-print fixed inset-y-0 left-0 z-40 w-[268px] bg-slate-900 text-slate-100 flex flex-col justify-between transition-transform duration-200 lg:static lg:translate-x-0 ${
            sidebarOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className="p-4 space-y-5 overflow-y-auto">
            {/* Brand */}
            <div className="flex items-center justify-between px-2 pt-1">
              <div className="flex items-center gap-2.5">
                <img src="/icon.svg" alt="EduNote Pro" className="w-8 h-8 rounded-lg" />
                <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap">
                  {t.appName}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white"
                aria-label={t.common.close}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Workspace Switcher: Teacher vs Parent Portal */}
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setPortalMode('teacher');
                  if (activeTab === 'parent_portal') setActiveTab('dashboard');
                  setSidebarOpen(false);
                }}
                className={`min-h-[38px] px-2 py-1.5 rounded-md text-xs font-semibold transition whitespace-nowrap ${
                  portalMode === 'teacher'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {t.teacherSpace}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPortalMode('parent');
                  setActiveTab('parent_portal');
                  setSidebarOpen(false);
                }}
                className={`min-h-[38px] px-2 py-1.5 rounded-md text-xs font-semibold transition whitespace-nowrap ${
                  portalMode === 'parent'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {t.parentSpace}
              </button>
            </div>

            {/* Navigation Links */}
            {portalMode === 'teacher' ? (
              <nav className="space-y-1">
                {navItems.map((item) => {
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        setSidebarOpen(false);
                      }}
                      className={`w-full min-h-[44px] flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition text-left ${
                        active
                          ? 'bg-slate-800 text-white font-semibold'
                          : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
                      }`}
                    >
                      <span className={active ? 'text-blue-400' : 'text-slate-400'}>{item.icon}</span>
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            ) : (
              <div className="space-y-2 px-1">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('parent_portal');
                    setSidebarOpen(false);
                  }}
                  className="w-full min-h-[44px] flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold bg-slate-800 text-white"
                >
                  <Users className="w-4 h-4 text-emerald-400" />
                  {t.nav.parent_portal}
                </button>
                <p className="text-xs text-slate-400 px-2 leading-relaxed">
                  {t.parentPortal.accessPrompt}
                </p>
              </div>
            )}
          </div>

          {/* Sidebar Footer Utilities: Offline, Push, Windows App, Auth */}
          <div className="p-4 border-t border-slate-800 space-y-2.5">
            {/* Connectivity & Offline Toggle */}
            <div className="p-2.5 rounded-lg bg-slate-800/70 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  {isOnline ? (
                    <>
                      <Wifi className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="text-emerald-300">{t.online}</span>
                    </>
                  ) : (
                    <>
                      <WifiOff className="w-3.5 h-3.5 text-amber-400" />
                      <span className="text-amber-300">{t.offline}</span>
                    </>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => setSimulatedOffline(!simulatedOffline)}
                  className="text-[11px] text-slate-300 hover:text-white underline"
                >
                  {simulatedOffline ? (lang === 'fr' ? 'Reconnecter' : 'Go Online') : t.simulateOffline}
                </button>
              </div>

              {store.pendingOps.length > 0 && (
                <div className="flex items-center justify-between text-[11px] text-amber-200">
                  <span className="font-mono-num">
                    {store.pendingOps.length} {t.pendingSync}
                  </span>
                  {isOnline && store.user && (
                    <button
                      type="button"
                      onClick={() => store.syncPendingNow()}
                      disabled={store.syncing}
                      className="inline-flex items-center gap-1 font-semibold text-blue-300 hover:text-blue-200"
                    >
                      <RefreshCw className={`w-3 h-3 ${store.syncing ? 'animate-spin' : ''}`} />
                      {t.syncNow}
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Push Notifications Button */}
            <button
              type="button"
              onClick={handleEnablePush}
              className="w-full min-h-[40px] flex items-center justify-center gap-2 rounded-lg bg-slate-800 hover:bg-slate-700 px-3 text-xs font-medium text-slate-200 transition"
            >
              <Bell className="w-3.5 h-3.5 text-blue-400" />
              {pushState === 'granted' ? t.pushEnabled : t.enablePush}
            </button>

            {/* Windows / Tablet Install Button */}
            {!isInstalled && (
              <button
                type="button"
                onClick={() => setInstallModalOpen(true)}
                className="w-full min-h-[40px] flex items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 px-3 text-xs font-semibold text-white transition"
              >
                <Monitor className="w-3.5 h-3.5" />
                {t.installWindows}
              </button>
            )}

            {/* Google Cloud Sync Auth */}
            {store.user ? (
              <div className="flex items-center justify-between gap-2 pt-1">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white truncate">
                    {store.user.displayName || store.user.email}
                  </p>
                  <p className="text-[11px] text-emerald-400 inline-flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3" /> Cloud Sync
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => store.logout()}
                  className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                  title={t.signOut}
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => store.signInWithGoogle()}
                className="w-full min-h-[40px] flex items-center justify-center gap-2 rounded-lg border border-slate-700 hover:bg-slate-800 px-3 text-xs font-semibold text-slate-200 transition"
              >
                <LogIn className="w-3.5 h-3.5" />
                {t.signInGoogle}
              </button>
            )}
          </div>
        </aside>

        {/* Main Viewport */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Top Bar (3-zone contract) */}
          <header className="no-print sticky top-0 z-20 bg-white border-b border-slate-200 px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="lg:hidden min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-700"
                aria-label="Menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <span className="text-sm sm:text-base font-bold text-slate-900 truncate">
                {store.dataset.school.name}
              </span>
            </div>

            {portalMode === 'teacher' && (
              <div className="relative flex-1 max-w-md min-w-0">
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
                  className="w-full min-h-[40px] pl-9 pr-3 rounded-lg border border-slate-300 bg-slate-50 text-sm focus:bg-white"
                />
                {globalSearchOpen && normalizeSearchText(globalQuery) && (
                  <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-white border border-slate-200 rounded-lg shadow-lg overflow-hidden">
                    {globalMatches.length === 0 ? (
                      <p className="px-3 py-3 text-sm text-slate-500">{t.common.noResults}</p>
                    ) : (
                      globalMatches.map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => openStudentAverages(st.id)}
                          className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-center justify-between gap-3"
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
                  </div>
                )}
              </div>
            )}

            <div className="hidden xl:flex items-center gap-2 text-xs text-slate-500 whitespace-nowrap">
              <span>{store.dataset.school.drren}</span>
              <span aria-hidden="true">·</span>
              <span>{store.dataset.school.ief}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">{store.dataset.school.academicYear}</span>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {/* Language Switcher FR | EN */}
              <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
                <Globe className="w-3.5 h-3.5 text-slate-500 ml-1.5 mr-1" />
                {(['fr', 'en'] as Language[]).map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setLang(code)}
                    className={`min-h-[30px] px-2.5 text-xs font-bold uppercase rounded-md transition whitespace-nowrap shrink-0 ${
                      lang === code ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    {code}
                  </button>
                ))}
              </div>
            </div>
          </header>

          {/* Offline Notice Banner (only shown when actually offline) */}
          {!isOnline && (
            <div className="no-print bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-2.5 flex items-center justify-between gap-4 text-xs font-semibold text-amber-900">
              <span className="inline-flex items-center gap-2">
                <WifiOff className="w-4 h-4 text-amber-700" />
                {lang === 'fr'
                  ? 'Mode Hors-Ligne actif — Toutes vos saisies (notes, présences, reçus, PDF) sont sauvegardées localement et seront synchronisées automatiquement au retour d’internet.'
                  : 'Offline Mode active — All changes (grades, attendance, receipts, PDFs) are saved locally and will auto-sync once reconnected.'}
              </span>
              {simulatedOffline && (
                <button
                  type="button"
                  onClick={() => setSimulatedOffline(false)}
                  className="underline font-bold whitespace-nowrap"
                >
                  {lang === 'fr' ? 'Quitter simulation' : 'Exit simulation'}
                </button>
              )}
            </div>
          )}

          {/* Active Page Content */}
          <main className="flex-1 p-4 sm:p-6 max-w-[1400px] w-full mx-auto">
            {portalMode === 'parent' || activeTab === 'parent_portal' ? (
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
          </main>
        </div>

        {/* Toast Notification */}
        {toast && (
          <div className="no-print fixed bottom-5 right-5 z-50 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-lg">
            {toast}
          </div>
        )}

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
    </AppErrorBoundary>
  );
}
