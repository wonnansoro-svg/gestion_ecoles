import { Download, FileSpreadsheet, Plus, Printer, Save, Trash2 } from 'lucide-react';
import { OFFICIAL_LOGO_URLS } from '../utils/officialLogos';
import React, { useEffect, useMemo, useState } from 'react';
import { AppDataset } from '../data/defaultSeed';
import { getTranslations } from '../i18n';
import { Gender, Grade, Language, SchoolClass, Student, Subject, Term } from '../types';
import {
  computePrimaryResults,
  DEFAULT_PRIMARY_SUBJECTS,
  DEFAULT_PASS_MARK,
  defaultDivisor,
  formatPrimaryNumber,
  formatPrimaryRank,
  isPrimaryClass,
  PRIMARY_COURSES,
  PRIMARY_LEVEL,
  primaryCourseOf,
  primaryScaleFor,
  primarySubjectScale,
  PrimaryRow,
  usePrimarySheetSettings,
} from '../utils/primary';
import { exportPrimaryRosterExcel, exportPrimaryRosterPDF } from '../utils/primaryExports';
import {
  generateUniqueMatricule,
  isMatriculeTaken,
  studentMatchesQuery,
  validateBirthDate,
} from '../utils/studentSearch';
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
  onDeleteSubject: (id: string) => Promise<void>;
  onUpsertStudent: (st: Student) => Promise<void>;
  onUpsertGrade: (g: Grade) => Promise<void>;
  onDeleteGrade: (id: string) => Promise<void>;
  onToast: (msg: string) => void;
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
  onDeleteSubject,
  onUpsertStudent,
  onUpsertGrade,
  onDeleteGrade,
  onToast,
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
    if (Object.keys(patch).length > 0) onUpsertClass({ ...schoolClass, ...patch });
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
    if (subject.scale !== scale) await onUpsertSubject({ ...subject, scale });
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

  // ---------- Setup: class creation ----------
  const [newCourse, setNewCourse] = useState<string>('CP1');
  const [newClassName, setNewClassName] = useState('');
  const [newTeacher, setNewTeacher] = useState('');

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTeacher.trim()) return;
    const id = `cls-${Date.now()}`;
    await onUpsertClass({
      id,
      ownerId: dataset.school.ownerId,
      schoolId: dataset.school.id,
      name: newClassName.trim() || newCourse,
      level: PRIMARY_LEVEL,
      teacherName: newTeacher.trim(),
      academicYear: dataset.school.academicYear,
    });
    for (const [i, name] of DEFAULT_PRIMARY_SUBJECTS.entries()) {
      await onUpsertSubject({
        id: `sub-${Date.now()}-${i}`,
        ownerId: dataset.school.ownerId,
        schoolId: dataset.school.id,
        classId: id,
        name,
        coefficient: 1,
        scale: primaryScaleFor(newCourse, name),
        teacherName: newTeacher.trim(),
      });
    }
    onSelectClass(id);
    setNewClassName('');
    setNewTeacher('');
    onToast(t.common.savedToast);
  };

  // ---------- Setup: subjects ----------
  const [newSubject, setNewSubject] = useState('');
  const [subjectNames, setSubjectNames] = useState<Record<string, string>>({});

  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubject.trim() || !schoolClass) return;
    const name = newSubject.trim().toUpperCase();
    await onUpsertSubject({
      id: `sub-${Date.now()}`,
      ownerId: dataset.school.ownerId,
      schoolId: dataset.school.id,
      classId,
      name,
      coefficient: 1,
      scale: primaryScaleFor(primaryCourseOf(schoolClass.name), name),
      teacherName: schoolClass.teacherName,
    });
    setNewSubject('');
  };

  const [subjectCoeffs, setSubjectCoeffs] = useState<Record<string, string>>({});

  const commitSubjectCoeff = async (subj: Subject) => {
    const raw = subjectCoeffs[subj.id];
    setSubjectCoeffs(({ [subj.id]: _x, ...rest }) => rest);
    if (raw === undefined) return;
    const parsed = parseScore(raw);
    // The database accepts coefficients from 0.5 to 20.
    if (parsed === undefined || parsed === null || parsed < 0.5 || parsed > 20) {
      onToast(p.invalidCoeff);
      return;
    }
    if (parsed !== subj.coefficient) await onUpsertSubject({ ...subj, coefficient: parsed });
  };

  const commitSubjectName = async (subj: Subject) => {
    const name = subjectNames[subj.id]?.trim();
    setSubjectNames(({ [subj.id]: _x, ...rest }) => rest);
    if (name && name !== subj.name) {
      await onUpsertSubject({ ...subj, name, scale: primarySubjectScale(schoolClass, { ...subj, name }) });
    }
  };

  // ---------- Setup: enrollment ----------
  const [stuLast, setStuLast] = useState('');
  const [stuFirst, setStuFirst] = useState('');
  const [stuGender, setStuGender] = useState<Gender>('F');
  const [stuDob, setStuDob] = useState('');
  const [stuMatricule, setStuMatricule] = useState('');
  const [stuError, setStuError] = useState('');
  const todayIso = new Date().toISOString().slice(0, 10);

  const handleEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schoolClass || !stuLast.trim() || !stuFirst.trim()) return;
    const dobError = validateBirthDate(stuDob);
    if (dobError) {
      setStuError(dobError === 'required' ? t.school.dobRequired : t.school.dobInvalid);
      return;
    }
    if (stuMatricule.trim() && isMatriculeTaken(dataset.students, stuMatricule)) {
      setStuError(t.school.matriculeExists);
      return;
    }
    const classCount = dataset.students.filter((s) => s.classId === classId).length;
    const matricule =
      stuMatricule.trim() ||
      generateUniqueMatricule(
        dataset.students,
        `${dataset.school.academicYear.slice(0, 4)}-${schoolClass.name.replace(/\s+/g, '')}`,
        classCount + 1
      );
    await onUpsertStudent({
      id: `stu-${Date.now()}`,
      ownerId: dataset.school.ownerId,
      schoolId: dataset.school.id,
      classId,
      matricule,
      firstName: stuFirst.trim(),
      lastName: stuLast.trim(),
      gender: stuGender,
      dateOfBirth: stuDob,
      parentName: 'Parent',
      parentPhone: '',
      parentEmail: '',
      parentAccessCode: `PAR-${Math.floor(1000 + Math.random() * 9000)}`,
      className: schoolClass.name,
      teacherName: schoolClass.teacherName,
      schoolName: dataset.school.name,
    });
    setStuLast('');
    setStuFirst('');
    setStuDob('');
    setStuMatricule('');
    setStuError('');
    onToast(t.common.savedToast);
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
                {([1, 2, 3] as Term[]).map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => onSelectTerm(term)}
                    className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-md transition whitespace-nowrap ${
                      selectedTerm === term ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    T{term}
                  </button>
                ))}
              </div>
              <label className="inline-flex items-center gap-2 rounded-lg bg-primary-50 px-3 py-1.5 text-xs font-bold text-primary-900">
                {p.divisor}
                <input
                  type="text"
                  inputMode="decimal"
                  value={divisorDraft ?? formatPrimaryNumber(divisor)}
                  onChange={(e) => setDivisorDraft(e.target.value)}
                  onBlur={commitDivisor}
                  onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                  onFocus={(e) => e.target.select()}
                  aria-label={p.divisor}
                  className="w-16 min-h-[34px] rounded-md border border-primary-300 bg-white px-1 text-center font-mono-num text-sm text-slate-900"
                />
              </label>
              <label className="inline-flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700">
                {p.passMark}
                <input
                  type="text"
                  inputMode="decimal"
                  value={passMarkDraft ?? formatPrimaryNumber(passMark)}
                  onChange={(e) => setPassMarkDraft(e.target.value)}
                  onBlur={commitPassMark}
                  onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                  onFocus={(e) => e.target.select()}
                  aria-label={p.passMark}
                  className="w-14 min-h-[34px] rounded-md border border-slate-300 bg-white px-1 text-center font-mono-num text-sm text-slate-900"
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
          <button
            type="button"
            onClick={() => setTab('setup')}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-primary-600 px-4 text-sm font-semibold text-white hover:bg-primary-700"
          >
            <Plus className="w-4 h-4" />
            {p.createClass}
          </button>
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
                        <span className="block text-[10px] font-semibold text-slate-500">/{primarySubjectScale(schoolClass, s)}</span>
                        {s.coefficient !== 1 && (
                          <span className="block text-[10px] font-semibold text-primary-700">coef. {formatPrimaryNumber(s.coefficient)}</span>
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
                        <span className="block text-[11px] text-slate-500 font-mono-num">{row.student.matricule}</span>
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
                          row.admitted === null ? 'text-slate-400' : row.admitted ? 'text-primary-700' : 'text-red-600'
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
          <form onSubmit={handleCreateClass} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="text-base font-bold text-slate-900">{p.createClass}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <label className="block">
                <span className="text-xs font-semibold text-slate-600">{p.course}</span>
                <select value={newCourse} onChange={(e) => setNewCourse(e.target.value)} className={`mt-1 w-full ${inputCls}`}>
                  {PRIMARY_COURSES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-slate-600">{t.school.className}</span>
                <input
                  type="text"
                  value={newClassName}
                  onChange={(e) => setNewClassName(e.target.value)}
                  placeholder={`${newCourse} (${p.optional})`}
                  className={`mt-1 w-full ${inputCls}`}
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-slate-600">{p.teacher}</span>
                <input
                  type="text"
                  required
                  value={newTeacher}
                  onChange={(e) => setNewTeacher(e.target.value)}
                  className={`mt-1 w-full ${inputCls}`}
                />
              </label>
              <button
                type="submit"
                className="self-end min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-primary-600 px-4 text-sm font-semibold text-white hover:bg-primary-700"
              >
                <Plus className="w-4 h-4" />
                {t.common.add}
              </button>
            </div>
            <p className="text-xs text-slate-500">
              {p.defaultSubjects}: {DEFAULT_PRIMARY_SUBJECTS.join(', ')}
            </p>
          </form>

          {schoolClass && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Subjects + coefficients */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <h2 className="text-base font-bold text-slate-900">
                  {p.subjects} — {schoolClass.name}
                </h2>
                <p className="text-xs text-slate-500">{p.coeffHelp}</p>
                <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-500 px-1">
                  <span className="flex-1">{p.subjectName}</span>
                  <span className="w-20 text-center">{t.school.coefficient}</span>
                  <span className="w-10" />
                </div>
                <div className="space-y-2">
                  {subjects.map((subj) => (
                    <div key={subj.id} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={subjectNames[subj.id] ?? subj.name}
                        onChange={(e) => setSubjectNames((m) => ({ ...m, [subj.id]: e.target.value }))}
                        onBlur={() => commitSubjectName(subj)}
                        className={`flex-1 ${inputCls}`}
                        aria-label={p.subjectName}
                      />
                      <input
                        type="text"
                        inputMode="decimal"
                        value={subjectCoeffs[subj.id] ?? formatPrimaryNumber(subj.coefficient)}
                        onChange={(e) => setSubjectCoeffs((m) => ({ ...m, [subj.id]: e.target.value }))}
                        onBlur={() => commitSubjectCoeff(subj)}
                        onFocus={(e) => e.target.select()}
                        aria-label={`${t.school.coefficient} — ${subj.name}`}
                        className={`w-20 ${inputCls} text-center font-mono-num`}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(p.deleteSubjectConfirm.replace('{name}', subj.name))) onDeleteSubject(subj.id);
                        }}
                        className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded text-slate-400 hover:text-red-600 hover:bg-red-50"
                        aria-label={t.common.delete}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
                <form onSubmit={handleAddSubject} className="flex gap-2 pt-2 border-t border-slate-100">
                  <input
                    type="text"
                    value={newSubject}
                    onChange={(e) => setNewSubject(e.target.value)}
                    placeholder={p.subjectName}
                    className={`flex-1 ${inputCls}`}
                  />
                  <button
                    type="submit"
                    className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg bg-accent-500 px-4 text-sm font-semibold text-slate-950 hover:bg-accent-400"
                  >
                    <Plus className="w-4 h-4" />
                    {t.common.add}
                  </button>
                </form>
              </div>

              {/* Enrollment */}
              <form onSubmit={handleEnroll} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <h2 className="text-base font-bold text-slate-900">
                  {t.school.addStudent} — {schoolClass.name} ({stats.enrolled})
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input type="text" required placeholder={t.school.lastName} value={stuLast} onChange={(e) => setStuLast(e.target.value)} className={inputCls} />
                  <input type="text" required placeholder={p.firstNames} value={stuFirst} onChange={(e) => setStuFirst(e.target.value)} className={inputCls} />
                  <select value={stuGender} onChange={(e) => setStuGender(e.target.value as Gender)} className={inputCls} aria-label={t.school.gender}>
                    <option value="F">{p.girl}</option>
                    <option value="M">{p.boy}</option>
                  </select>
                  <label className="relative block">
                    <span className="absolute -top-2 left-2 px-1 bg-white text-[10px] font-semibold text-slate-600">
                      {t.school.dob} *
                    </span>
                    <input
                      type="date"
                      required
                      max={todayIso}
                      value={stuDob}
                      onChange={(e) => {
                        setStuDob(e.target.value);
                        setStuError('');
                      }}
                      aria-label={t.school.dob}
                      className={`w-full ${inputCls} font-mono-num`}
                    />
                  </label>
                  <input
                    type="text"
                    placeholder={`${t.school.matricule} (auto)`}
                    value={stuMatricule}
                    onChange={(e) => {
                      setStuMatricule(e.target.value);
                      setStuError('');
                    }}
                    className={`${inputCls} font-mono-num`}
                  />
                  <button
                    type="submit"
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-accent-500 px-4 text-sm font-semibold text-slate-950 hover:bg-accent-400"
                  >
                    <Plus className="w-4 h-4" />
                    {t.school.addStudent}
                  </button>
                </div>
                {stuError && (
                  <p role="alert" className="text-sm font-semibold text-red-600">
                    {stuError}
                  </p>
                )}
                <p className="text-xs text-slate-500">{p.enrollHint}</p>
              </form>
            </div>
          )}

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
