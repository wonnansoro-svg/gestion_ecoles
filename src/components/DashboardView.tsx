import { Award, Bell, TrendingUp, Users, Wallet } from 'lucide-react';
import React, { useMemo } from 'react';
import { getTranslations } from '../i18n';
import {
  ClassStatistics,
  Language,
  NotificationLog,
  School,
  SchoolClass,
  StudentTermResult,
  Term,
  TuitionFee,
} from '../types';
import { formatRank } from '../utils/calculations';
import { AppDataset } from '../data/defaultSeed';

interface DashboardViewProps {
  dataset: AppDataset;
  selectedClassId: string;
  onSelectClass: (id: string) => void;
  selectedTerm: Term;
  onSelectTerm: (term: Term) => void;
  results: StudentTermResult[];
  stats: ClassStatistics;
  lang: Language;
  onNavigateTab: (tab: 'bulletins' | 'grades' | 'attendance' | 'fees') => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  dataset,
  selectedClassId,
  onSelectClass,
  selectedTerm,
  onSelectTerm,
  results,
  stats,
  lang,
  onNavigateTab,
}) => {
  const t = getTranslations(lang);
  const subjectAverages = useMemo(() => {
    const classSubjects = dataset.subjects.filter((s) => s.classId === selectedClassId);
    return classSubjects.map((subj) => {
      const vals = results
        .map((r) => r.subjectDetails.find((sd) => sd.subject.id === subj.id)?.normalizedOn20 ?? null)
        .filter((v): v is number => v !== null);
      const avg = vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
      return { subject: subj, avg };
    });
  }, [dataset.subjects, selectedClassId, results]);

  const tuitionStats = useMemo(() => {
    const classFees: TuitionFee[] = dataset.fees.filter((f) => f.classId === selectedClassId);
    const due = classFees.reduce((a, b) => a + b.amountDue, 0);
    const paid = classFees.reduce((a, b) => a + b.amountPaid, 0);
    const pct = due > 0 ? Math.round((paid / due) * 100) : 0;
    return { due, paid, pct };
  }, [dataset.fees, selectedClassId]);

  const topPerformers = useMemo(() => {
    return [...results]
      .filter((r) => r.averageOn20 !== null)
      .sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999))
      .slice(0, 5);
  }, [results]);

  const currentClass: SchoolClass | undefined = dataset.classes.find((c) => c.id === selectedClassId);
  const school: School = dataset.school;
  const recentNotifications: NotificationLog[] = dataset.notifications.slice(0, 4);

  const tierItems = [
    { key: 'excellent', label: lang === 'fr' ? 'Très Bien (>=16)' : 'High Honors (>=16)', count: stats.tierCounts.excellent, color: 'bg-primary-600' },
    { key: 'good', label: lang === 'fr' ? 'Bien (14–15.9)' : 'Honors (14–15.9)', count: stats.tierCounts.good, color: 'bg-primary-600' },
    { key: 'average', label: lang === 'fr' ? 'Assez Bien (12–13.9)' : 'Above Avg (12–13.9)', count: stats.tierCounts.average, color: 'bg-sky-500' },
    { key: 'pass', label: lang === 'fr' ? 'Passable (10–11.9)' : 'Satisfactory (10–11.9)', count: stats.tierCounts.pass, color: 'bg-amber-500' },
    { key: 'low', label: lang === 'fr' ? 'Insuffisant (<10)' : 'Needs Support (<10)', count: stats.tierCounts.low, color: 'bg-red-600' },
  ];

  return (
    <div className="space-y-6">
      {/* Contextual Header + Selectors */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-white border border-slate-200 rounded-xl p-5">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            {[school.country, school.drren, school.ief, currentClass?.teacherName]
              .filter((part) => part && part.trim() && part.trim() !== '—')
              .map((part, index, parts) => (
                <span key={index} className={index === parts.length - 1 && currentClass ? 'font-medium text-slate-700' : undefined}>
                  {part}
                  {index < parts.length - 1 && <span aria-hidden="true" className="ml-2">·</span>}
                </span>
              ))}
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-1">{t.dashboard.title}</h1>
          <p className="text-sm text-slate-600 mt-0.5">{t.dashboard.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedClassId}
            onChange={(e) => onSelectClass(e.target.value)}
            aria-label={t.common.classLabel}
            className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary-600"
          >
            {dataset.classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} — {c.teacherName}
              </option>
            ))}
          </select>

          <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
            {([1, 2, 3] as Term[]).map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => onSelectTerm(term)}
                className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-md transition whitespace-nowrap shrink-0 ${
                  selectedTerm === term
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {lang === 'fr' ? `T${term}` : `Term ${term}`}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 4 KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">{t.dashboard.classAvg}</p>
            <p className="text-2xl font-bold text-slate-900 font-mono-num mt-1">
              {stats.classAverage !== null ? `${stats.classAverage.toFixed(2)}` : '—'}
            </p>
            <p className="text-xs text-slate-500 mt-1 font-mono-num">
              Max {stats.highestAverage?.toFixed(2) ?? '—'} · Min {stats.lowestAverage?.toFixed(2) ?? '—'}
            </p>
          </div>
          <div className="p-2.5 rounded-lg bg-primary-50 text-primary-700">
            <TrendingUp className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">{t.dashboard.passRate}</p>
            <p className="text-2xl font-bold text-primary-700 font-mono-num mt-1">{stats.passRate}%</p>
            <p className="text-xs text-slate-500 mt-1 font-mono-num">
              {stats.evaluatedCount} / {stats.totalStudents} {lang === 'fr' ? 'évalués' : 'graded'}
            </p>
          </div>
          <div className="p-2.5 rounded-lg bg-primary-50 text-primary-700">
            <Award className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">{t.dashboard.enrolled}</p>
            <p className="text-2xl font-bold text-slate-900 font-mono-num mt-1">{stats.totalStudents}</p>
            <button
              type="button"
              onClick={() => onNavigateTab('grades')}
              className="text-xs font-semibold text-primary-600 hover:underline mt-1"
            >
              {lang === 'fr' ? 'Saisir les notes →' : 'Enter grades →'}
            </button>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-100 text-slate-700">
            <Users className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">{t.dashboard.tuitionCollected}</p>
            <p className="text-2xl font-bold text-slate-900 font-mono-num mt-1">{tuitionStats.pct}%</p>
            <button
              type="button"
              onClick={() => onNavigateTab('fees')}
              className="text-xs font-semibold text-primary-600 hover:underline mt-1 font-mono-num"
            >
              {tuitionStats.paid.toLocaleString()} {school.currency}
            </button>
          </div>
          <div className="p-2.5 rounded-lg bg-amber-50 text-amber-700">
            <Wallet className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Main Analytics */}
      <div className="grid grid-cols-1 gap-6">
        {/* Performance Tier Distribution */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-base font-bold text-slate-900 mb-4">{t.dashboard.levelDistribution}</h2>
          <div className="space-y-3.5">
            {tierItems.map((item) => {
              const pct = stats.evaluatedCount > 0 ? Math.round((item.count / stats.evaluatedCount) * 100) : 0;
              return (
                <div key={item.key}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-medium text-slate-700">{item.label}</span>
                    <span className="font-mono-num text-slate-600">
                      {item.count} ({pct}%)
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div className={`h-full ${item.color} rounded-full`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Row: Subject Averages + Top Performers + Recent Notifications */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-base font-bold text-slate-900 mb-4">{t.dashboard.subjectPerformance}</h2>
          <div className="space-y-3">
            {subjectAverages.map(({ subject, avg }) => (
              <div key={subject.id} className="flex items-center justify-between gap-3 py-1.5 border-b border-slate-100 last:border-b-0">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-800 truncate">{subject.name}</p>
                  <p className="text-xs text-slate-500">
                    Coeff {subject.coefficient}
                  </p>
                </div>
                <span
                  className={`text-sm font-bold font-mono-num shrink-0 ${
                    avg !== null && avg >= 10 ? 'text-primary-700' : 'text-red-600'
                  }`}
                >
                  {avg !== null ? `${avg.toFixed(2)}` : '—'}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-slate-900">{t.dashboard.topPerformers}</h2>
            <button
              type="button"
              onClick={() => onNavigateTab('bulletins')}
              className="text-xs font-semibold text-primary-600 hover:underline"
            >
              {t.nav.bulletins} →
            </button>
          </div>
          <div className="space-y-2.5">
            {topPerformers.map((r) => (
              <div
                key={r.student.id}
                className="flex items-center justify-between py-2 border-b border-slate-100 last:border-b-0"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-8 h-8 rounded-lg bg-accent-500 text-slate-950 text-xs font-bold font-mono-num flex items-center justify-center shrink-0">
                    {formatRank(r.rank, lang)}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-800 truncate">
                      {r.student.lastName.toUpperCase()} {r.student.firstName}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      {lang === 'fr' ? r.appreciation.fr : r.appreciation.en}
                    </p>
                  </div>
                </div>
                <span className="text-sm font-bold font-mono-num text-primary-700 shrink-0">
                  {r.averageOn20?.toFixed(2)}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-slate-900">{t.dashboard.recentAlerts}</h2>
            <button
              type="button"
              onClick={() => onNavigateTab('attendance')}
              className="text-xs font-semibold text-primary-600 hover:underline"
            >
              {t.nav.attendance} →
            </button>
          </div>
          <div className="space-y-3">
            {recentNotifications.length === 0 ? (
              <p className="text-sm text-slate-500">{t.common.noData}</p>
            ) : (
              recentNotifications.map((n) => (
                <div key={n.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                      <Bell className="w-3.5 h-3.5 text-primary-600" />
                      {n.channel.toUpperCase()} · {n.recipient}
                    </span>
                    <span className="font-mono-num">{n.createdAt.slice(0, 10)}</span>
                  </div>
                  <p className="text-xs font-semibold text-slate-800 mt-1">{n.subject}</p>
                  <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">{n.body}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
