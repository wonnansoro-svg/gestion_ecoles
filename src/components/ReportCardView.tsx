import { Download, FileSpreadsheet, Printer, Send, Undo2 } from 'lucide-react';
import { OfficialLetterhead } from './OfficialLetterhead';
import React, { useMemo, useState } from 'react';
import { AppDataset } from '../data/defaultSeed';
import { getTranslations } from '../i18n';
import { ClassStatistics, Language, StudentTermResult, Term } from '../types';
import { formatAverage, formatRank, termLabel } from '../utils/calculations';
import { exportAllReportCardsPDF, exportStudentReportCardPDF, joinParts } from '../utils/exports';
import { formatBirthDate, studentMatchesQuery } from '../utils/studentSearch';
import { TermTabs } from './ui';
import { StudentSearchInput } from './StudentSearchInput';

interface ReportCardViewProps {
  dataset: AppDataset;
  selectedClassId: string;
  onSelectClass: (id: string) => void;
  selectedTerm: Term;
  onSelectTerm: (term: Term) => void;
  results: StudentTermResult[];
  stats: ClassStatistics;
  lang: Language;
  preferredStudentId?: string;
  /** Absent for profiles that cannot validate results. */
  publication?: { publishedAt: string | null; onPublish: () => void; onUnpublish: () => void };
}

export const ReportCardView: React.FC<ReportCardViewProps> = ({
  dataset,
  selectedClassId,
  onSelectClass,
  selectedTerm,
  onSelectTerm,
  results,
  stats,
  lang,
  preferredStudentId,
  publication,
}) => {
  const t = getTranslations(lang);
  const [selectedStudentId, setSelectedStudentId] = useState<string>(preferredStudentId || '');
  const [search, setSearch] = useState('');
  const matchingResults = useMemo(
    () => results.filter((r) => studentMatchesQuery(r.student, search)),
    [results, search]
  );

  const activeResult = useMemo(() => {
    if (matchingResults.length === 0) return null;
    return matchingResults.find((r) => r.student.id === selectedStudentId) ?? matchingResults[0];
  }, [matchingResults, selectedStudentId]);

  const school = dataset.school;
  const schoolClass = dataset.classes.find((c) => c.id === selectedClassId);

  return (
    <div className="space-y-5">
      {/* Action Toolbar (hidden when printing) */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{t.bulletins.title}</h1>
          <p className="text-sm text-slate-600 mt-0.5">{t.bulletins.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <StudentSearchInput value={search} onChange={setSearch} placeholder={t.common.search} className="w-56" />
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

          <select
            value={activeResult?.student.id || ''}
            onChange={(e) => setSelectedStudentId(e.target.value)}
            className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium"
          >
            {matchingResults.map((r) => (
              <option key={r.student.id} value={r.student.id}>
                {r.student.lastName.toUpperCase()} {r.student.firstName} · {r.student.matricule} ({formatRank(r.rank, lang)})
              </option>
            ))}
          </select>

          <TermTabs school={dataset.school} value={selectedTerm} onChange={onSelectTerm} lang={lang} />

          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Printer className="w-4 h-4" />
            {t.common.print}
          </button>

          {activeResult && schoolClass && (
            <button
              type="button"
              onClick={() =>
                exportStudentReportCardPDF(school, schoolClass, activeResult, stats, selectedTerm, lang)
              }
              className="min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700 whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              {t.common.exportPdf}
            </button>
          )}

          {schoolClass && results.length > 0 && (
            <button
              type="button"
              onClick={() =>
                exportAllReportCardsPDF(school, schoolClass, results, stats, selectedTerm, lang)
              }
              className="min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-accent-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-accent-400 whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-4 h-4" />
              {t.bulletins.exportAllPdf}
            </button>
          )}
        </div>
      </div>

      {publication && schoolClass && (
        <div className="no-print card p-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-700">
            {publication.publishedAt
              ? `${lang === 'fr' ? 'Résultats visibles par les parents depuis le' : 'Visible to parents since'} ${new Date(publication.publishedAt).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })}`
              : lang === 'fr'
                ? 'Les parents ne voient pas encore ces résultats.'
                : 'Parents cannot see these results yet.'}
          </p>
          <div className="flex gap-2">
            {publication.publishedAt && (
              <button type="button" onClick={publication.onUnpublish} className="btn btn-ghost">
                <Undo2 className="w-4 h-4" />
                {lang === 'fr' ? 'Retirer' : 'Withdraw'}
              </button>
            )}
            <button type="button" onClick={publication.onPublish} disabled={stats.evaluatedCount === 0} className="btn btn-primary">
              <Send className="w-4 h-4" />
              {publication.publishedAt ? (lang === 'fr' ? 'Mettre à jour' : 'Update') : lang === 'fr' ? 'Publier aux parents' : 'Publish to parents'}
            </button>
          </div>
        </div>
      )}

      {/* Printable Official Bulletin Sheet */}
      {activeResult && schoolClass ? (
        <div className="print-sheet bg-white border border-slate-200 rounded-xl p-6 sm:p-8 max-w-4xl mx-auto shadow-sm">
          {/* Official School / Country / DRREN / IEF Header */}
          <OfficialLetterhead className="mb-4" leftLines={["Ministère de l'Éducation Nationale", school.drren, school.ief]} rightLines={["République de Côte d'Ivoire", "Union – Discipline – Travail", `Année scolaire ${school.academicYear}`]} />
          <div className="ci-flag-stripe print-color-exact h-1.5 rounded-t-lg" aria-hidden="true" />
          <div className="print-color-exact bg-gradient-to-br from-primary-800 to-primary-950 text-white rounded-b-lg p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-4">
              {school.logo && <img src={school.logo} alt="" className="w-16 h-16 rounded-lg bg-white object-contain p-1" />}
              <div>
              <p className="text-xs text-primary-100">
                {joinParts([school.country, school.region], ' · ')}
              </p>
              <h2 className="text-xl font-bold mt-1.5">{school.name}</h2>
              </div>
            </div>
            <div className="sm:text-right">
                            <p className="text-base font-bold mt-1">
                {t.bulletins.officialHeader}
              </p>
              <p className="text-sm text-accent-300 font-semibold">
                {termLabel(school, selectedTerm, lang)}
              </p>
            </div>
          </div>

          {/* Student Personal Information at Top of Bulletin */}
          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 border border-slate-200 rounded-lg p-4">
            <div>
              <p className="text-xs font-medium text-slate-500">{t.bulletins.studentInfo}</p>
              <p className="text-lg font-bold text-slate-900 mt-0.5">
                {activeResult.student.lastName.toUpperCase()} {activeResult.student.firstName}
              </p>
              <p className="text-xs text-slate-600 mt-1 font-mono-num">
                {t.school.matricule}: {activeResult.student.matricule} · {t.school.dob}:{' '}
                {activeResult.student.dateOfBirth ? formatBirthDate(activeResult.student.dateOfBirth, lang) : '—'} ({activeResult.student.gender})
              </p>
            </div>
            <div className="sm:text-right">
              <p className="text-sm font-bold text-slate-900">
                {t.common.classLabel}: {schoolClass.name} ({schoolClass.level})
              </p>
              <p className="text-xs text-slate-600 mt-1">
                {t.school.teacherName}: <span className="font-semibold">{schoolClass.teacherName}</span>
              </p>
              <p className="text-xs text-slate-600 mt-0.5">
                {t.school.parentName}: {joinParts([activeResult.student.parentName, activeResult.student.parentPhone], ' · ') || '—'}
              </p>
            </div>
          </div>

          {/* Grades Table */}
          <div className="mt-5 overflow-x-auto">
            <table className="w-full text-left border-collapse border border-slate-200">
              <thead>
                <tr className="bg-slate-100 text-xs font-bold text-slate-700 border-b border-slate-200">
                  <th className="py-2.5 px-3 border-r border-slate-200">{t.bulletins.subject}</th>
                  <th className="py-2.5 px-3 text-right border-r border-slate-200">{t.bulletins.grade}</th>
                  <th className="py-2.5 px-2 text-center border-r border-slate-200">{t.bulletins.coeff}</th>
                  <th className="py-2.5 px-3 text-right border-r border-slate-200">{t.bulletins.weighted}</th>
                  <th className="py-2.5 px-3 text-right border-r border-slate-200">{t.bulletins.classSubjectAvg}</th>
                  <th className="py-2.5 px-3">{t.bulletins.remark}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {activeResult.subjectDetails.map((sd) => (
                  <tr key={sd.subject.id}>
                    <td className="py-2 px-3 font-medium text-slate-900 border-r border-slate-200">
                      {sd.subject.name}
                    </td>
                    <td className="py-2 px-3 text-right font-mono-num font-bold text-slate-900 border-r border-slate-200">
                      {sd.score !== null ? `${sd.score.toFixed(2)}/${sd.subject.scale}` : '—'}
                    </td>
                    <td className="py-2 px-2 text-center font-mono-num text-slate-700 border-r border-slate-200">
                      {sd.subject.coefficient}
                    </td>
                    <td className="py-2 px-3 text-right font-mono-num text-slate-700 border-r border-slate-200">
                      {sd.score !== null ? sd.weightedPoints.toFixed(2) : '—'}
                    </td>
                    <td className="py-2 px-3 text-right font-mono-num text-xs text-slate-600 border-r border-slate-200">
                      {sd.classSubjectAvg !== null ? `${sd.classSubjectAvg.toFixed(2)}/${activeResult.base === 20 ? 20 : sd.subject.scale}` : '—'}
                    </td>
                    <td className="py-2 px-3 text-xs text-slate-700">{sd.remark || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Term Summary & Class Statistics */}
          <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4 print-break-inside-avoid">
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2">
              <h3 className="text-sm font-bold text-slate-900">{t.bulletins.termSummary}</h3>
              <div className="flex justify-between text-sm">
                <span className="text-slate-600">{t.bulletins.totalPoints}</span>
                <span className="font-mono-num font-bold text-slate-900">
                  {activeResult.totalWeightedPoints.toFixed(2)}
                  {activeResult.base ? ` / ${(activeResult.totalCoefficients * activeResult.base).toFixed(0)}` : ''}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-slate-600">{t.bulletins.studentAvg}</span>
                <span className="font-mono-num font-bold text-primary-700 text-base">
                  {formatAverage(activeResult.averageOn20, activeResult.base)}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-slate-600">{t.bulletins.rankLabel}</span>
                <span className="font-mono-num font-bold text-slate-900">
                  {formatRank(activeResult.rank, lang)} / {activeResult.totalStudents}
                </span>
              </div>
              <div className="flex justify-between text-sm pt-1 border-t border-slate-200">
                <span className="text-slate-600">{t.bulletins.decision}</span>
                <span className="font-semibold text-primary-700">
                  {lang === 'fr' ? activeResult.appreciation.fr : activeResult.appreciation.en}
                </span>
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2">
              <h3 className="text-sm font-bold text-slate-900">
                {lang === 'fr' ? 'Statistiques de la Classe' : 'Class Benchmarks'}
              </h3>
              <div className="flex justify-between text-sm">
                <span className="text-slate-600">{t.bulletins.classGeneralAvg}</span>
                <span className="font-mono-num font-semibold text-slate-900">
                  {formatAverage(stats.classAverage, stats.base)}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-slate-600">{t.bulletins.highestAvg}</span>
                <span className="font-mono-num font-semibold text-primary-700">
                  {formatAverage(stats.highestAverage, stats.base)}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-slate-600">{t.bulletins.lowestAvg}</span>
                <span className="font-mono-num font-semibold text-slate-700">
                  {formatAverage(stats.lowestAverage, stats.base)}
                </span>
              </div>
              <div className="flex justify-between text-sm pt-1 border-t border-slate-200">
                <span className="text-slate-600">{t.roster.annualAvg}</span>
                <span className="font-mono-num font-bold text-slate-900">
                  {formatAverage(activeResult.termAverages.annual, activeResult.base)}
                </span>
              </div>
            </div>
          </div>

          {/* Official Signatures */}
          <div className="mt-6 pt-4 border-t border-slate-200 grid grid-cols-3 gap-4 text-center text-xs text-slate-600 print-break-inside-avoid">
            <div>
              <p className="font-semibold text-slate-800">{t.bulletins.teacherSignature}</p>
              <p className="mt-8 font-medium">{schoolClass.teacherName}</p>
            </div>
            <div>
              <p className="font-semibold text-slate-800">{t.bulletins.parentSignature}</p>
              <p className="mt-8 font-medium">{activeResult.student.parentName}</p>
            </div>
            <div>
              <p className="font-semibold text-slate-800">{t.bulletins.directorSignature}</p>
              <p className="mt-8 font-medium">{school.directorName}</p>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-slate-500">
          {t.common.noData}
        </div>
      )}
    </div>
  );
};
