import { Download, FileSpreadsheet, Printer, Save } from 'lucide-react';
import { OFFICIAL_LOGO_URLS } from '../utils/officialLogos';
import React, { useEffect, useMemo, useState } from 'react';
import { AppDataset } from '../data/defaultSeed';
import { getTranslations } from '../i18n';
import { termShort, termsOf } from '../utils/calculations';
import { Grade, Language, SchoolClass, Subject, Term } from '../types';
import {
  computePrimaryResults,
  DEFAULT_PASS_MARK,
  defaultDivisor,
  formatPrimaryNumber,
  formatPrimaryRank,
  isPrimaryClass,
  primarySubjectScale,
  PrimaryRow,
  usePrimarySheetSettings,
} from '../utils/primary';
import { exportPrimaryRosterExcel, exportPrimaryRosterPDF } from '../utils/primaryExports';
import { studentMatchesQuery } from '../utils/studentSearch';
import { StudentSearchInput } from './StudentSearchInput';

type PrimaryTab = 'entry' | 'roster' | 'setup';

interface PrimarySchoolViewProps {
  dataset: AppDataset;
  lang: Language;
  selectedClassId: string;
  onSelectClass: (id: string) => void;
  selectedTerm: Term;
  onSelectTerm: (term: Term) => void;
  onUpsertClass: (c: SchoolClass) => Promise<void>;
  onUpsertSubject: (s: Subject) => Promise<void>;
  onUpsertGrade: (g: Grade) => Promise<void>;
  onDeleteGrade: (id: string) => Promise<void>;
  onToast: (msg: string) => void;
  /** Teacher of the class, term still open. */
  canGrade: boolean;
  /** Head of school: divisor and pass mark. */
  canConfigure: boolean;
}

const inputCls = 'min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm';

/** Parses "7,5" or "7.5"; returns undefined for an invalid entry, null for an empty one. */
function parseScore(raw: string): number | null | undefined {
  const v = raw.trim().replace(',', '.');
  if (v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}

export const PrimarySchoolView: React.FC<PrimarySchoolViewProps> = ({
  dataset,
  lang,
  selectedClassId,
  onSelectClass,
  selectedTerm,
  onSelectTerm,
  onUpsertClass,
  onUpsertSubject,
  onUpsertGrade,
  onDeleteGrade,
  onToast,
  canGrade,
  canConfigure,
}) => {
  const t = getTranslations(lang);
  const p = t.primary;
  const [tab, setTab] = useState<PrimaryTab>('entry');
  const [search, setSearch] = useState('');
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [cellError, setCellError] = useState<string | null>(null);
  const [settings, setSettings] = usePrimarySheetSettings(dataset.school.id);

  const primaryClasses = dataset.classes.filter(isPrimaryClass);
  const schoolClass =
    primaryClasses.find((c) => c.id === selectedClassId) ?? primaryClasses[0] ?? undefined;
  const classId = schoolClass?.id ?? '';

  const classSubjects = useMemo(
    () => dataset.subjects.filter((s) => s.classId === classId),
    [dataset.subjects, classId]
  );
  // "Coefficient diviseur" and pass mark are stored on the class (synced with Firestore).
  // Until the teacher enters one, the divisor defaults to the sum of the subject coefficients.
  const savedDivisor = schoolClass?.divisor;
  const divisor = savedDivisor && savedDivisor > 0 ? savedDivisor : defaultDivisor(classSubjects);
  const passMark = schoolClass?.passMark && schoolClass.passMark > 0 ? schoolClass.passMark : DEFAULT_PASS_MARK;
  const [divisorDraft, setDivisorDraft] = useState<string | null>(null);
  const [passMarkDraft, setPassMarkDraft] = useState<string | null>(null);

  // One-time move of values saved on this device by the previous version into the class.
  useEffect(() => {
    if (!schoolClass) return;
    const localDivisor = settings.divisors?.[schoolClass.id];
    const legacyPassMark = settings.passMark;
    const patch: Partial<SchoolClass> = {};
    if (schoolClass.divisor === undefined && localDivisor && localDivisor > 0) patch.divisor = localDivisor;
    if (schoolClass.passMark === undefined && legacyPassMark && legacyPassMark !== DEFAULT_PASS_MARK) {
      patch.passMark = legacyPassMark;
    }
    if (localDivisor !== undefined) {
      const { [schoolClass.id]: _moved, ...divisors } = settings.divisors;
      setSettings({ ...settings, divisors });
    }
    if (canConfigure && Object.keys(patch).length > 0) onUpsertClass({ ...schoolClass, ...patch });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schoolClass?.id]);

  const commitDivisor = async () => {
    if (divisorDraft === null || !schoolClass) return;
    const parsed = parseScore(divisorDraft);
    setDivisorDraft(null);
    if (parsed === null) return; // emptied: keep the current divisor
    if (parsed === undefined || parsed <= 0 || parsed > 1000) {
      onToast(p.invalidDivisor);
      return;
    }
    if (parsed !== schoolClass.divisor) await onUpsertClass({ ...schoolClass, divisor: parsed });
  };

  const commitPassMark = async () => {
    if (passMarkDraft === null || !schoolClass) return;
    const parsed = parseScore(passMarkDraft);
    setPassMarkDraft(null);
    if (parsed === undefined || parsed === null || parsed <= 0 || parsed > 1000) return;
    if (parsed !== schoolClass.passMark) await onUpsertClass({ ...schoolClass, passMark: parsed });
  };

  const { rows, stats, subjects } = useMemo(
    () =>
      computePrimaryResults(
        dataset.students,
        dataset.subjects,
        dataset.grades,
        classId,
        selectedTerm,
        divisor,
        passMark
      ),
    [dataset.students, dataset.subjects, dataset.grades, classId, selectedTerm, divisor, passMark]
  );

  // Entry grid keeps a stable alphabetical order so rows do not jump while typing.
  const visibleRows = rows
    .filter((r) => studentMatchesQuery(r.student, search))
    .sort((a, b) =>
      `${a.student.lastName} ${a.student.firstName}`.localeCompare(`${b.student.lastName} ${b.student.firstName}`, 'fr')
    );

  // ---------- Grade entry ----------
  const findGrade = (studentId: string, subjectId: string) =>
    dataset.grades.find(
      (g) => g.studentId === studentId && g.subjectId === subjectId && g.term === selectedTerm
    );

  const commitCell = async (row: PrimaryRow, subject: Subject) => {
    const key = `${row.student.id}::${subject.id}`;
    const raw = drafts[key];
    if (raw === undefined) return;
    const clearDraft = () =>
      setDrafts((d) => {
        const { [key]: _removed, ...rest } = d;
        return rest;
      });
    const parsed = parseScore(raw);
    const existing = findGrade(row.student.id, subject.id);
    const scale = primarySubjectScale(schoolClass, subject);

    if (parsed === undefined || (parsed !== null && (parsed < 0 || parsed > scale))) {
      setCellError(p.invalidScore.replace('{max}', String(scale)));
      clearDraft();
      return;
    }
    setCellError(null);
    clearDraft();

    if (parsed === null) {
      if (existing) await onDeleteGrade(existing.id);
      return;
    }
    if (existing && existing.score === parsed && existing.scale === scale) return;
    // Keep the subject's stored scale in step with the course rule (e.g. an older CE1 class saved /20).
    if (canConfigure && subject.scale !== scale) await onUpsertSubject({ ...subject, scale });
    await onUpsertGrade({
      id: existing?.id || `grd-${row.student.id}-${subject.id}-t${selectedTerm}`,
      ownerId: dataset.school.ownerId,
      schoolId: dataset.school.id,
      classId,
      studentId: row.student.id,
      subjectId: subject.id,
      parentEmail: row.student.parentEmail,
      term: selectedTerm,
      score: parsed,
      scale,
      remark: existing?.remark ?? '',
      subjectName: subject.name,
      coefficient: subject.coefficient,
    });
  };

  // Enter moves to the same subject on the next pupil (column-wise entry, as on paper).
  const handleCellKey = (e: React.KeyboardEvent<HTMLInputElement>, rowIdx: number, colIdx: number) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const next = document.querySelector<HTMLInputElement>(
      `[data-cell="${rowIdx + 1}-${colIdx}"]`
    );
    if (next) next.focus();
    else (e.target as HTMLInputElement).blur();
  };

  const exportInput = schoolClass
    ? { school: dataset.school, schoolClass, subjects, rows, stats, divisor, term: selectedTerm, settings }
    : null;

  // ---------- Render ----------
  const statItems: [string, string][] = [
    [p.enrolled, String(stats.enrolled)],
    [p.present, String(stats.present)],
    [p.absent, String(stats.absent)],
    [p.admitted, String(stats.admitted)],
    [p.refused, String(stats.refused)],
    [p.successRate, stats.successRate === null ? '—' : `${formatPrimaryNumber(stats.successRate)} %`],
  ];

  const tabs: { id: PrimaryTab; label: string }[] = [
    { id: 'entry', label: p.tabEntry },
    { id: 'roster', label: p.tabRoster },
    { id: 'setup', label: p.tabSetup },
  ];

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">{p.title}</h1>
            <p className="text-sm text-slate-600 mt-0.5">{p.subtitle}</p>
          </div>
          {schoolClass && (
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={classId}
                onChange={(e) => onSelectClass(e.target.value)}
                className={`${inputCls} font-medium`}
                aria-label={t.common.classLabel}
              >
                {primaryClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} — {c.teacherName}
                  </option>
                ))}
              </select>
              <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
                {termsOf(dataset.school).map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => onSelectTerm(term)}
                    className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-md transition whitespace-nowrap ${
                      selectedTerm === term ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    {termShort(dataset.school, term)}
                  </button>
                ))}
              </div>
              <label className="inline-flex items-center gap-2 rounded-lg bg-primary-50 px-3 py-1.5 text-xs font-bold text-primary-900">
                {p.divisor}
                <input
                  type="text"
                  inputMode="decimal"
                  disabled={!canConfigure}
                  value={divisorDraft ?? formatPrimaryNumber(divisor)}
                  onChange={(e) => setDivisorDraft(e.target.value)}
                  onBlur={commitDivisor}
                  onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                  onFocus={(e) => e.target.select()}
                  aria-label={p.divisor}
                  className="w-16 min-h-[34px] rounded-md border border-primary-300 bg-white px-1 text-center font-mono-num text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-600"
                />
              </label>
              <label className="inline-flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700">
                {p.passMark}
                <input
                  type="text"
                  inputMode="decimal"
                  disabled={!canConfigure}
                  value={passMarkDraft ?? formatPrimaryNumber(passMark)}
                  onChange={(e) => setPassMarkDraft(e.target.value)}
                  onBlur={commitPassMark}
                  onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                  onFocus={(e) => e.target.select()}
                  aria-label={p.passMark}
                  className="w-14 min-h-[34px] rounded-md border border-slate-300 bg-white px-1 text-center font-mono-num text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-600"
                />
              </label>
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-1 border-b border-slate-200">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`min-h-[40px] px-4 text-sm font-semibold border-b-2 -mb-px transition ${
                tab === item.id
                  ? 'border-accent-500 text-primary-800'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {!schoolClass && tab !== 'setup' && (
        <div className="bg-white border border-dashed border-slate-300 rounded-xl p-10 text-center space-y-3">
          <p className="text-sm text-slate-600">{p.noPrimaryClass}</p>
        </div>
      )}

      {/* ---------- Grade entry ---------- */}
      {schoolClass && tab === 'entry' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3 border-b border-slate-100">
            <div className="text-xs text-slate-600 space-y-1">
              <p className="font-semibold text-slate-800 font-mono-num">
                {p.formula.replace('{d}', formatPrimaryNumber(divisor))}
              </p>
              <p>{p.entryHelp}</p>
              {!(savedDivisor && savedDivisor > 0) && <p className="text-amber-700">{p.divisorDefaultHint}</p>}
            </div>
            <StudentSearchInput value={search} onChange={setSearch} placeholder={t.common.search} />
          </div>
          {cellError && (
            <p role="alert" className="px-4 py-2 text-sm font-semibold text-red-600 bg-red-50 border-b border-red-100">
              {cellError}
            </p>
          )}
          {subjects.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">{p.noSubjects}</p>
          ) : rows.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">{p.noStudents}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-700">
                    <th className="py-2.5 px-2 text-center">{p.rankShort}</th>
                    <th className="py-2.5 px-3 text-left sticky left-0 bg-slate-50 z-10 min-w-[220px]">{p.fullName}</th>
                    {subjects.map((s) => (
                      <th key={s.id} className="py-2.5 px-1.5 text-center whitespace-nowrap">
                        {s.name}
                        <span className="block text-[11px] font-semibold text-slate-500">/{primarySubjectScale(schoolClass, s)}</span>
                        {s.coefficient !== 1 && (
                          <span className="block text-[11px] font-semibold text-primary-700">coef. {formatPrimaryNumber(s.coefficient)}</span>
                        )}
                      </th>
                    ))}
                    <th className="py-2.5 px-2 text-center">{p.total}</th>
                    <th className="py-2.5 px-2 text-center">{p.average}</th>
                    <th className="py-2.5 px-2 text-center">{p.rank}</th>
                    <th className="py-2.5 px-3 text-left">{p.observation}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleRows.map((row, rowIdx) => (
                    <tr key={row.student.id} className="hover:bg-slate-50/70">
                      <td className="py-1.5 px-2 text-center font-mono-num font-bold text-slate-900">
                        {row.rank ?? ''}
                      </td>
                      <td className="py-1.5 px-3 sticky left-0 bg-white z-10 border-r border-slate-100">
                        <span
                          className={`block font-semibold ${
                            row.student.gender === 'F' ? 'text-red-600' : 'text-slate-900'
                          }`}
                        >
                          {row.student.lastName.toUpperCase()} {row.student.firstName.toUpperCase()}
                        </span>
                        <span className="block text-xs text-slate-500 font-mono-num">{row.student.matricule}</span>
                      </td>
                      {subjects.map((subject, colIdx) => {
                        const key = `${row.student.id}::${subject.id}`;
                        const stored = row.scores[colIdx];
                        const value = drafts[key] ?? (stored === null ? '' : formatPrimaryNumber(stored));
                        return (
                          <td key={subject.id} className="py-1.5 px-1 text-center">
                            <input
                              type="text"
                              inputMode="decimal"
                              data-cell={`${rowIdx}-${colIdx}`}
                              value={value}
                              disabled={!canGrade || !!findGrade(row.student.id, subject.id)?.details?.length}
                              onChange={(e) => setDrafts((d) => ({ ...d, [key]: e.target.value }))}
                              onBlur={() => commitCell(row, subject)}
                              onKeyDown={(e) => handleCellKey(e, rowIdx, colIdx)}
                              onFocus={(e) => e.target.select()}
                              placeholder="—"
                              aria-label={`${row.student.lastName} ${row.student.firstName} — ${subject.name}`}
                              className="w-14 min-h-[38px] rounded-md border border-slate-300 px-1 text-center font-mono-num text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-primary-600"
                            />
                          </td>
                        );
                      })}
                      <td className="py-1.5 px-2 text-center font-mono-num font-semibold text-slate-800">
                        {formatPrimaryNumber(row.total)}
                      </td>
                      <td
                        className={`py-1.5 px-2 text-center font-mono-num font-bold ${
                          row.admitted === null ? 'text-slate-500' : row.admitted ? 'text-primary-700' : 'text-red-600'
                        }`}
                      >
                        {formatPrimaryNumber(row.average)}
                      </td>
                      <td className="py-1.5 px-2 text-center font-mono-num text-xs font-semibold whitespace-nowrap">
                        {row.present ? formatPrimaryRank(row.rank) : ''}
                      </td>
                      <td className="py-1.5 px-3 text-xs text-slate-600 whitespace-nowrap">{row.observation}</td>
                    </tr>
                  ))}
                  {visibleRows.length === 0 && (
                    <tr>
                      <td colSpan={subjects.length + 6} className="py-6 text-center text-sm text-slate-500">
                        {t.common.noResults}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ---------- Class roster (official layout) ---------- */}
      {schoolClass && tab === 'roster' && exportInput && (
        <>
          <div className="no-print flex flex-wrap gap-2.5 justify-end">
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              <Printer className="w-4 h-4" />
              {t.common.print}
            </button>
            <button
              type="button"
              onClick={() => exportPrimaryRosterPDF(exportInput)}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-primary-600 px-4 text-sm font-semibold text-white hover:bg-primary-700"
            >
              <Download className="w-4 h-4" />
              {t.common.exportPdf}
            </button>
            <button
              type="button"
              onClick={() => exportPrimaryRosterExcel(exportInput)}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-primary-700 px-4 text-sm font-semibold text-white hover:bg-primary-800"
            >
              <FileSpreadsheet className="w-4 h-4" />
              {t.common.exportExcel}
            </button>
          </div>

          <div className="print-sheet bg-white border border-slate-300 rounded-xl p-6 sm:p-8 text-slate-900 space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="flex items-start gap-3">
                <img src={OFFICIAL_LOGO_URLS.men} alt="Ministère de l'Éducation Nationale" className="h-16 w-auto shrink-0 object-contain" />
                <div className="space-y-0.5">
                <p>DRENET : {dataset.school.drren}</p>
                <p>IEPP : {dataset.school.ief}</p>
                <p>Secteur Pédagogique : {settings.sector || '................'}</p>
                </div>
              </div>
              <div className="flex items-start gap-3 sm:justify-end">
                <div className="space-y-0.5 sm:text-right">
                <p className="font-bold">{settings.republic.toUpperCase()}</p>
                <p>{settings.motto}</p>
                <p>Année scolaire : {dataset.school.academicYear}</p>
                <p>École : {dataset.school.name}</p>
                <p>
                  Cours : <span className="font-semibold">{schoolClass.name}</span> · Maître(sse) : {schoolClass.teacherName}
                </p>
                </div>
                <img src={OFFICIAL_LOGO_URLS.arms} alt="Armoiries de la République de Côte d'Ivoire" className="h-16 w-auto shrink-0 object-contain" />
              </div>
            </div>

            <h2 className="text-center text-base font-bold uppercase">
              {p.sheetTitle.replace('{term}', String(selectedTerm)).replace('{d}', formatPrimaryNumber(divisor))}
            </h2>

            <table className="border-collapse text-sm w-full max-w-xs">
              <thead>
                <tr>
                  <th colSpan={2} className="border border-slate-900 py-1 px-2 text-center font-bold">
                    {p.statistics}
                  </th>
                </tr>
              </thead>
              <tbody>
                {statItems.map(([label, value]) => (
                  <tr key={label}>
                    <td className="border border-slate-900 py-1 px-2 font-bold text-xs">{label}</td>
                    <td className="border border-slate-900 py-1 px-2 text-center font-mono-num">{value}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="font-bold">
                    <th className="border border-slate-900 py-1.5 px-1">{p.rankShort}</th>
                    <th className="border border-slate-900 py-1.5 px-2 text-left">{p.fullName}</th>
                    {subjects.map((s) => (
                      <th key={s.id} className="border border-slate-900 py-1.5 px-1">
                        {s.name}
                      </th>
                    ))}
                    <th className="border border-slate-900 py-1.5 px-1">{p.total}</th>
                    <th className="border border-slate-900 py-1.5 px-1">{p.average}</th>
                    <th className="border border-slate-900 py-1.5 px-1">{p.rank}</th>
                    <th className="border border-slate-900 py-1.5 px-1">{p.observation}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.student.id}>
                      <td className="border border-slate-900 py-1 px-1 text-center font-mono-num">{row.rank ?? ''}</td>
                      <td
                        className={`border border-slate-900 py-1 px-2 whitespace-nowrap ${
                          row.student.gender === 'F' ? 'text-red-600' : ''
                        }`}
                      >
                        {row.student.lastName.toUpperCase()} {row.student.firstName.toUpperCase()}
                      </td>
                      {row.scores.map((s, i) => (
                        <td key={i} className="border border-slate-900 py-1 px-1 text-center font-mono-num">
                          {formatPrimaryNumber(s)}
                        </td>
                      ))}
                      <td className="border border-slate-900 py-1 px-1 text-center font-mono-num">
                        {formatPrimaryNumber(row.total)}
                      </td>
                      <td className="border border-slate-900 py-1 px-1 text-center font-mono-num">
                        {formatPrimaryNumber(row.average)}
                      </td>
                      <td className="border border-slate-900 py-1 px-1 whitespace-nowrap">
                        {row.present ? formatPrimaryRank(row.rank) : ''}
                      </td>
                      <td className="border border-slate-900 py-1 px-1 whitespace-nowrap">{row.observation}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="text-sm font-bold space-y-6 pt-2">
              <p className="text-center">Fait à {settings.city || '................'} le ....................</p>
              <div className="grid grid-cols-2">
                <p className="underline">Le Maître(sse)</p>
                <p className="underline text-center">Le Directeur de l’école</p>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ---------- Setup ---------- */}
      {tab === 'setup' && (
        <div className="space-y-5">
          {/* Roster header settings */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="text-base font-bold text-slate-900">{p.headerTitle}</h2>
            <p className="text-xs text-slate-500">{p.headerHint}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {(
                [
                  ['sector', p.sector],
                  ['city', p.city],
                  ['republic', p.republic],
                  ['motto', p.motto],
                ] as const
              ).map(([field, label]) => (
                <label key={field} className="block">
                  <span className="text-xs font-semibold text-slate-600">{label}</span>
                  <input
                    type="text"
                    value={settings[field]}
                    onChange={(e) => setSettings({ ...settings, [field]: e.target.value })}
                    className={`mt-1 w-full ${inputCls}`}
                  />
                </label>
              ))}
            </div>
            <p className="text-xs text-slate-500 inline-flex items-center gap-1.5">
              <Save className="w-3.5 h-3.5" />
              {p.headerSaved}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
