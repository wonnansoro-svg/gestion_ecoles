import { Download, FileSpreadsheet, Printer } from 'lucide-react';
import React, { useState } from 'react';
import { AppDataset } from '../data/defaultSeed';
import { getTranslations } from '../i18n';
import { ClassStatistics, Language, StudentTermResult, Term } from '../types';
import { formatRank } from '../utils/calculations';
import { exportClassRosterExcel, exportClassRosterPDF, joinParts } from '../utils/exports';
import { studentMatchesQuery } from '../utils/studentSearch';
import { StudentSearchInput } from './StudentSearchInput';
import { OfficialLetterhead } from './OfficialLetterhead';

interface ClassRosterViewProps {
  dataset: AppDataset;
  selectedClassId: string;
  onSelectClass: (id: string) => void;
  selectedTerm: Term;
  onSelectTerm: (term: Term) => void;
  results: StudentTermResult[];
  stats: ClassStatistics;
  lang: Language;
}

export const ClassRosterView: React.FC<ClassRosterViewProps> = ({
  dataset,
  selectedClassId,
  onSelectClass,
  selectedTerm,
  onSelectTerm,
  results,
  stats,
  lang,
}) => {
  const t = getTranslations(lang);
  const school = dataset.school;
  const schoolClass = dataset.classes.find((c) => c.id === selectedClassId);

  const [search, setSearch] = useState('');
  const sorted = [...results].filter((r) => studentMatchesQuery(r.student, search)).sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999));
  const boysCount = results.filter((r) => r.student.gender === 'M').length;
  const girlsCount = results.filter((r) => r.student.gender === 'F').length;

  return (
    <div className="space-y-5">
      <div className="no-print bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{t.roster.title}</h1>
          <p className="text-sm text-slate-600 mt-0.5">{t.roster.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <StudentSearchInput value={search} onChange={setSearch} placeholder={t.common.search} />
          <select
            value={selectedClassId}
            onChange={(e) => onSelectClass(e.target.value)}
            className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium"
          >
            {dataset.classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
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
                T{term}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Printer className="w-4 h-4" />
            {t.common.print}
          </button>

          {schoolClass && (
            <>
              <button
                type="button"
                onClick={() => exportClassRosterPDF(school, schoolClass, results, stats, selectedTerm, lang)}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700 whitespace-nowrap shrink-0"
              >
                <Download className="w-4 h-4" />
                {t.common.exportPdf}
              </button>
              <button
                type="button"
                onClick={() =>
                  exportClassRosterExcel(
                    school,
                    schoolClass,
                    dataset.subjects,
                    results,
                    stats,
                    selectedTerm,
                    lang
                  )
                }
                className="min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-primary-700 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-800 whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-4 h-4" />
                {t.common.exportExcel}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Printable Roster Sheet */}
      <div className="print-sheet bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <OfficialLetterhead leftLines={["Ministère de l'Éducation Nationale", school.drren, school.ief]} rightLines={["République de Côte d'Ivoire", "Union – Discipline – Travail", `Année scolaire ${school.academicYear}`]} />
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <p className="text-xs text-slate-500">
              {joinParts([school.country, school.region], ' · ')}
            </p>
            <h2 className="text-lg font-bold text-slate-900 mt-0.5">
              {school.name} — {t.common.classLabel} {schoolClass?.name}
            </h2>
          </div>
          <div className="text-sm text-slate-700 sm:text-right">
            <p>
              {t.school.teacherName}: <span className="font-semibold">{schoolClass?.teacherName}</span>
            </p>
            <p className="text-xs text-slate-500 font-mono-num">
              {school.academicYear} · {lang === 'fr' ? `Trimestre ${selectedTerm}` : `Term ${selectedTerm}`}
            </p>
          </div>
        </div>

        {/* Global Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-sm">
          <div>
            <span className="text-xs text-slate-500 block">{t.roster.totalStudents}</span>
            <span className="font-mono-num font-bold text-slate-900">
              {stats.totalStudents} ({boysCount} {t.roster.boys} / {girlsCount} {t.roster.girls})
            </span>
          </div>
          <div>
            <span className="text-xs text-slate-500 block">{t.bulletins.classGeneralAvg}</span>
            <span className="font-mono-num font-bold text-primary-700">
              {stats.classAverage?.toFixed(2) ?? '—'} / 20
            </span>
          </div>
          <div>
            <span className="text-xs text-slate-500 block">{t.dashboard.passRate}</span>
            <span className="font-mono-num font-bold text-primary-700">{stats.passRate}%</span>
          </div>
          <div>
            <span className="text-xs text-slate-500 block">{t.bulletins.highestAvg}</span>
            <span className="font-mono-num font-bold text-slate-900">
              {stats.highestAverage?.toFixed(2) ?? '—'}
            </span>
          </div>
          <div>
            <span className="text-xs text-slate-500 block">{t.bulletins.lowestAvg}</span>
            <span className="font-mono-num font-bold text-slate-900">
              {stats.lowestAverage?.toFixed(2) ?? '—'}
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-200 text-xs font-bold text-slate-700">
                <th className="py-2.5 px-3">{t.grades.rank}</th>
                <th className="py-2.5 px-3">{t.school.matricule}</th>
                <th className="py-2.5 px-3">{t.grades.student}</th>
                <th className="py-2.5 px-2 text-center">{t.school.gender}</th>
                <th className="py-2.5 px-3 text-right">{t.roster.t1}</th>
                <th className="py-2.5 px-3 text-right">{t.roster.t2}</th>
                <th className="py-2.5 px-3 text-right">{t.roster.t3}</th>
                <th className="py-2.5 px-3 text-right">{t.roster.annualAvg}</th>
                <th className="py-2.5 px-3">{t.grades.appreciation}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {sorted.map((r) => (
                <tr key={r.student.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-3 font-mono-num font-bold text-slate-900">
                    {formatRank(r.rank, lang)}
                  </td>
                  <td className="py-2.5 px-3 font-mono-num text-xs text-slate-600">{r.student.matricule}</td>
                  <td className="py-2.5 px-3 font-semibold text-slate-900">
                    {r.student.lastName.toUpperCase()} {r.student.firstName}
                  </td>
                  <td className="py-2.5 px-2 text-center text-xs text-slate-600">{r.student.gender}</td>
                  <td className="py-2.5 px-3 text-right font-mono-num">
                    {r.termAverages.term1?.toFixed(2) ?? '—'}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono-num">
                    {r.termAverages.term2?.toFixed(2) ?? '—'}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono-num">
                    {r.termAverages.term3?.toFixed(2) ?? '—'}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono-num font-bold text-primary-700">
                    {r.termAverages.annual?.toFixed(2) ?? '—'}
                  </td>
                  <td className="py-2.5 px-3 text-xs font-medium text-slate-700">
                    {lang === 'fr' ? r.appreciation.fr : r.appreciation.en}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
