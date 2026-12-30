import { BookOpen, Calculator, FileText } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { AppDataset } from '../data/defaultSeed';
import { getTranslations } from '../i18n';
import { Language, NavTab, StudentTermResult, Term } from '../types';
import { annualAverage, computeClassResults, formatRank, getAppreciation, gradingOf, termsOf } from '../utils/calculations';
import { computeAge, formatBirthDate, studentMatchesQuery } from '../utils/studentSearch';
import { StudentSearchInput } from './StudentSearchInput';

interface AveragesViewProps {
  dataset: AppDataset;
  lang: Language;
  selectedStudentId: string;
  onSelectStudent: (studentId: string) => void;
  onOpenTab: (tab: NavTab, classId: string) => void;
}


const fmt = (v: number | null | undefined) => (v === null || v === undefined ? '—' : v.toFixed(2));

export const AveragesView: React.FC<AveragesViewProps> = ({
  dataset,
  lang,
  selectedStudentId,
  onSelectStudent,
  onOpenTab,
}) => {
  const t = getTranslations(lang);
  const grading = useMemo(() => gradingOf(dataset.school), [dataset.school]);
  const TERMS = useMemo(() => termsOf(dataset.school), [dataset.school]);
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState<string>('all');
  const [detailTerm, setDetailTerm] = useState<Term>(1);

  const classNameById = useMemo(
    () => new Map(dataset.classes.map((c) => [c.id, c.name])),
    [dataset.classes]
  );

  const matchingStudents = useMemo(
    () =>
      dataset.students
        .filter((s) => classFilter === 'all' || s.classId === classFilter)
        .filter((s) => studentMatchesQuery(s, search))
        .sort((a, b) =>
          `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`, lang)
        ),
    [dataset.students, classFilter, search, lang]
  );

  const student = dataset.students.find((s) => s.id === selectedStudentId);

  // Results of the student's class for each term (gives ranks and per-subject details).
  const termResults = useMemo(() => {
    const map = new Map<Term, StudentTermResult | undefined>();
    if (!student) return map;
    for (const term of TERMS) {
      const { results } = computeClassResults(
        dataset.students,
        dataset.subjects,
        dataset.grades,
        student.classId,
        term,
        grading
      );
      map.set(
        term,
        results.find((r) => r.student.id === student.id)
      );
    }
    return map;
  }, [dataset.students, dataset.subjects, dataset.grades, student, grading, TERMS]);

  const classSubjects = useMemo(
    () => (student ? dataset.subjects.filter((s) => s.classId === student.classId) : []),
    [dataset.subjects, student]
  );

  // Per-subject annual average = mean of the term grades (on /20) that exist.
  const subjectRows = useMemo(
    () =>
      classSubjects.map((subject) => {
        const perTerm = TERMS.map((term) =>
          termResults.get(term)?.subjectDetails.find((d) => d.subject.id === subject.id)
        );
        const annual = annualAverage(perTerm.map((d) => d?.normalizedOn20 ?? null), grading);
        return { subject, perTerm, annual };
      }),
    [classSubjects, termResults, grading, TERMS]
  );

  const anyResult = termResults.get(1) ?? termResults.get(2) ?? termResults.get(3);
  const termAverages = anyResult?.termAverages;
  const detail = termResults.get(detailTerm);
  const gradedTerms = TERMS.filter((term) => {
    const key = `term${term}` as const;
    return termAverages?.[key] !== null && termAverages?.[key] !== undefined;
  });
  const age = student ? computeAge(student.dateOfBirth) : null;

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h1 className="text-xl font-bold text-slate-900 inline-flex items-center gap-2">
          <Calculator className="w-5 h-5 text-primary-600" />
          {t.averages.title}
        </h1>
        <p className="text-sm text-slate-600 mt-0.5">{t.averages.subtitle}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Student picker: search by name or matricule */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 lg:max-h-[calc(100vh-12rem)] flex flex-col">
          <StudentSearchInput
            value={search}
            onChange={setSearch}
            placeholder={t.common.search}
            className="w-full"
          />
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium"
          >
            <option value="all">{t.averages.allClasses}</option>
            {dataset.classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <p className="px-1 text-xs font-semibold text-slate-500">
            {t.averages.studentList} ({matchingStudents.length})
          </p>
          <div className="space-y-1 overflow-y-auto min-h-0 flex-1 max-h-[420px] lg:max-h-none">
            {matchingStudents.length === 0 && (
              <p className="px-2 py-4 text-sm text-slate-500">{t.common.noResults}</p>
            )}
            {matchingStudents.map((s) => {
              const active = s.id === student?.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onSelectStudent(s.id)}
                  className={`w-full text-left px-3 py-2.5 rounded-lg border transition ${
                    active ? 'bg-primary-50 border-primary-200' : 'bg-white border-transparent hover:bg-slate-50'
                  }`}
                >
                  <span className="block text-sm font-semibold text-slate-900">
                    {s.lastName.toUpperCase()} {s.firstName}
                  </span>
                  <span className="block text-xs text-slate-500 font-mono-num">
                    {s.matricule} · {classNameById.get(s.classId) ?? '—'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Averages of the selected student */}
        <div className="lg:col-span-2 space-y-5">
          {!student ? (
            <div className="bg-white border border-dashed border-slate-300 rounded-xl p-10 text-center text-sm text-slate-500">
              {t.averages.selectStudent}
            </div>
          ) : (
            <>
              {/* Identity */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div>
                  <p className="text-lg font-bold text-slate-900">
                    {student.lastName.toUpperCase()} {student.firstName}
                  </p>
                  <p className="text-xs text-slate-600 mt-1 font-mono-num">
                    {t.school.matricule}: <span className="font-semibold">{student.matricule}</span> ·{' '}
                    {classNameById.get(student.classId) ?? '—'} · {t.school.dob}:{' '}
                    {formatBirthDate(student.dateOfBirth, lang)}
                    {age !== null && ` (${age} ${t.school.years})`} · {student.gender}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenTab('grades', student.classId)}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    {t.averages.openGrades}
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenTab('bulletins', student.classId)}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-accent-500 px-3 text-xs font-semibold text-slate-950 hover:bg-accent-400 whitespace-nowrap"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    {t.averages.openBulletin}
                  </button>
                </div>
              </div>

              {/* Term + annual averages */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {TERMS.map((term) => {
                  const r = termResults.get(term);
                  return (
                    <div key={term} className="bg-white border border-slate-200 rounded-xl p-4">
                      <p className="text-xs font-semibold text-slate-500">
                        {t.common[`term${term}` as 'term1' | 'term2' | 'term3']}
                      </p>
                      <p className="text-2xl font-bold font-mono-num text-slate-900 mt-1">
                        {fmt(r?.averageOn20)}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {t.averages.rankInClass}: {formatRank(r?.rank ?? null, lang)}
                        {r ? ` / ${r.totalStudents}` : ''}
                      </p>
                    </div>
                  );
                })}
                <div className="bg-primary-600 text-white rounded-xl p-4">
                  <p className="text-xs font-semibold text-primary-100">{t.averages.annualAverage}</p>
                  <p className="text-2xl font-bold font-mono-num mt-1">{fmt(termAverages?.annual)}</p>
                  <p className="text-xs text-primary-100 mt-0.5">
                    {termAverages?.annual !== null && termAverages?.annual !== undefined
                      ? getAppreciation(termAverages.annual, grading)[lang]
                      : '—'}
                  </p>
                </div>
              </div>

              {/* Per-subject grades across the year */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                        <th className="py-3 px-4">{t.bulletins.subject}</th>
                        <th className="py-3 px-2 text-center">{t.bulletins.coeff}</th>
                        <th className="py-3 px-2 text-center">{t.bulletins.scale}</th>
                        <th className="py-3 px-3 text-right">T1</th>
                        <th className="py-3 px-3 text-right">T2</th>
                        <th className="py-3 px-3 text-right">T3</th>
                        <th className="py-3 px-4 text-right">{t.averages.subjectAnnual}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {subjectRows.map(({ subject, perTerm, annual }) => (
                        <tr key={subject.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-4 font-semibold text-slate-900">{subject.name}</td>
                          <td className="py-2.5 px-2 text-center font-mono-num text-slate-700">
                            {subject.coefficient}
                          </td>
                          <td className="py-2.5 px-2 text-center font-mono-num text-xs text-slate-500">
                            /{subject.scale}
                          </td>
                          {perTerm.map((d, i) => (
                            <td key={i} className="py-2.5 px-3 text-right font-mono-num text-slate-800">
                              {d?.score === null || d?.score === undefined ? '—' : d.score}
                            </td>
                          ))}
                          <td className="py-2.5 px-4 text-right font-mono-num font-semibold text-primary-700">
                            {fmt(annual)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-100 border-t border-slate-200 text-sm font-bold text-slate-900">
                        <td className="py-3 px-4" colSpan={3}>
                          {t.averages.termAverage} /20
                        </td>
                        <td className="py-3 px-3 text-right font-mono-num">{fmt(termAverages?.term1)}</td>
                        <td className="py-3 px-3 text-right font-mono-num">{fmt(termAverages?.term2)}</td>
                        <td className="py-3 px-3 text-right font-mono-num">{fmt(termAverages?.term3)}</td>
                        <td className="py-3 px-4 text-right font-mono-num text-primary-700">
                          {fmt(termAverages?.annual)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              {/* Step-by-step calculation for one term */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <h2 className="text-base font-bold text-slate-900">{t.averages.detailTitle}</h2>
                  <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg self-start">
                    {TERMS.map((term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => setDetailTerm(term)}
                        className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-md transition ${
                          detailTerm === term ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                        }`}
                      >
                        T{term}
                      </button>
                    ))}
                  </div>
                </div>

                {detail && detail.totalCoefficients > 0 ? (
                  <>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-sm">
                        <thead>
                          <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                            <th className="py-2 pr-3">{t.bulletins.subject}</th>
                            <th className="py-2 px-3 text-right">{t.bulletins.grade}</th>
                            <th className="py-2 px-3 text-right">{t.averages.noteOn20}</th>
                            <th className="py-2 px-3 text-right">{t.bulletins.coeff}</th>
                            <th className="py-2 pl-3 text-right">{t.averages.points}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {detail.subjectDetails.map((d) => (
                            <tr key={d.subject.id} className={d.score === null ? 'text-slate-500' : ''}>
                              <td className="py-2 pr-3">{d.subject.name}</td>
                              {d.score === null ? (
                                <td className="py-2 px-3 text-right text-xs italic" colSpan={4}>
                                  {t.averages.missingNote}
                                </td>
                              ) : (
                                <>
                                  <td className="py-2 px-3 text-right font-mono-num">
                                    {d.score}/{d.subject.scale}
                                  </td>
                                  <td className="py-2 px-3 text-right font-mono-num">{fmt(d.normalizedOn20)}</td>
                                  <td className="py-2 px-3 text-right font-mono-num">× {d.subject.coefficient}</td>
                                  <td className="py-2 pl-3 text-right font-mono-num font-semibold">
                                    {fmt(d.weightedPoints)}
                                  </td>
                                </>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 space-y-1.5 text-sm">
                      <p className="flex justify-between gap-4">
                        <span className="text-slate-600">{t.averages.sumPoints}</span>
                        <span className="font-mono-num font-semibold">{fmt(detail.totalWeightedPoints)}</span>
                      </p>
                      <p className="flex justify-between gap-4">
                        <span className="text-slate-600">{t.averages.sumCoeffs}</span>
                        <span className="font-mono-num font-semibold">{detail.totalCoefficients}</span>
                      </p>
                      <p className="text-xs text-slate-500 pt-1">{t.averages.formula}</p>
                      <p className="font-mono-num text-base font-bold text-slate-900">
                        {fmt(detail.totalWeightedPoints)} ÷ {detail.totalCoefficients} ={' '}
                        <span className="text-primary-700">{fmt(detail.averageOn20)} / 20</span>
                      </p>
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-slate-500">{t.averages.notGraded}</p>
                )}

                {gradedTerms.length > 0 && termAverages && (
                  <div className="rounded-lg bg-primary-50 border border-primary-200 p-4 text-sm">
                    <p className="text-xs text-primary-800">{t.averages.annualFormula}</p>
                    <p className="font-mono-num text-base font-bold text-slate-900 mt-1">
                      ({gradedTerms.map((term) => fmt(termAverages[`term${term}` as const])).join(' + ')}) ÷{' '}
                      {gradedTerms.length} = <span className="text-primary-700">{fmt(termAverages.annual)} / 20</span>
                    </p>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

