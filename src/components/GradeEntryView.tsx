import { Search } from 'lucide-react';
import React, { useState } from 'react';
import { AppDataset } from '../data/defaultSeed';
import { getTranslations } from '../i18n';
import { Grade, Language, StudentTermResult, Term } from '../types';
import { formatRank } from '../utils/calculations';

interface GradeEntryViewProps {
  dataset: AppDataset;
  selectedClassId: string;
  onSelectClass: (id: string) => void;
  selectedTerm: Term;
  onSelectTerm: (term: Term) => void;
  results: StudentTermResult[];
  lang: Language;
  onUpsertGrade: (grade: Grade) => Promise<void>;
}

export const GradeEntryView: React.FC<GradeEntryViewProps> = ({
  dataset,
  selectedClassId,
  onSelectClass,
  selectedTerm,
  onSelectTerm,
  results,
  lang,
  onUpsertGrade,
}) => {
  const t = getTranslations(lang);
  const [search, setSearch] = useState('');
  const [activeRemarkKey, setActiveRemarkKey] = useState<string | null>(null);

  const classSubjects = dataset.subjects.filter((s) => s.classId === selectedClassId);
  const filtered = results.filter((r) => {
    const full = `${r.student.firstName} ${r.student.lastName} ${r.student.matricule}`.toLowerCase();
    return full.includes(search.toLowerCase());
  });

  const handleScoreChange = async (
    studentId: string,
    parentEmail: string,
    subjectId: string,
    subjectName: string,
    coefficient: number,
    scale: 10 | 20,
    rawVal: string
  ) => {
    if (rawVal === '') return;
    const num = Number(rawVal);
    if (Number.isNaN(num)) return;
    const clamped = Math.max(0, Math.min(scale, num));
    const existing = dataset.grades.find(
      (g) => g.studentId === studentId && g.subjectId === subjectId && g.term === selectedTerm
    );

    const autoRemark = (val: number) => {
      const n20 = scale === 10 ? val * 2 : val;
      if (n20 >= 16) return lang === 'fr' ? 'Excellent travail' : 'Excellent work';
      if (n20 >= 14) return lang === 'fr' ? 'Très satisfaisant' : 'Very good';
      if (n20 >= 12) return lang === 'fr' ? 'Assez bien' : 'Good progress';
      if (n20 >= 10) return lang === 'fr' ? 'Passable' : 'Satisfactory';
      return lang === 'fr' ? 'Efforts nécessaires' : 'Needs improvement';
    };

    await onUpsertGrade({
      id: existing?.id || `grd-${studentId}-${subjectId}-t${selectedTerm}`,
      ownerId: dataset.school.ownerId,
      schoolId: dataset.school.id,
      classId: selectedClassId,
      studentId,
      subjectId,
      parentEmail,
      term: selectedTerm,
      score: clamped,
      scale,
      remark: existing?.remark || autoRemark(clamped),
      subjectName,
      coefficient,
    });
  };

  const handleRemarkChange = async (
    studentId: string,
    parentEmail: string,
    subjectId: string,
    subjectName: string,
    coefficient: number,
    scale: 10 | 20,
    remark: string
  ) => {
    const existing = dataset.grades.find(
      (g) => g.studentId === studentId && g.subjectId === subjectId && g.term === selectedTerm
    );
    await onUpsertGrade({
      id: existing?.id || `grd-${studentId}-${subjectId}-t${selectedTerm}`,
      ownerId: dataset.school.ownerId,
      schoolId: dataset.school.id,
      classId: selectedClassId,
      studentId,
      subjectId,
      parentEmail,
      term: selectedTerm,
      score: existing?.score ?? 0,
      scale,
      remark,
      subjectName,
      coefficient,
    });
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{t.grades.title}</h1>
          <p className="text-sm text-slate-600 mt-0.5">{t.grades.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.common.search}
              className="min-h-[44px] pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm w-56"
            />
          </div>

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
                {lang === 'fr' ? `T${term}` : `Term ${term}`}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Tablet-friendly spreadsheet grade entry */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4 sticky left-0 bg-slate-50 z-10 min-w-[200px]">{t.grades.student}</th>
                {classSubjects.map((sub) => (
                  <th key={sub.id} className="py-3 px-3 text-center min-w-[125px]">
                    <div className="text-slate-900 font-semibold truncate max-w-[130px] mx-auto">{sub.name}</div>
                    <div className="text-[11px] font-normal text-slate-500 font-mono-num mt-0.5">
                      /{sub.scale} · Coeff {sub.coefficient}
                    </div>
                  </th>
                ))}
                <th className="py-3 px-3 text-right min-w-[100px]">{t.grades.totalWeighted}</th>
                <th className="py-3 px-3 text-right min-w-[105px]">{t.grades.average}</th>
                <th className="py-3 px-3 text-center min-w-[75px]">{t.grades.rank}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.map((res) => (
                <tr key={res.student.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4 sticky left-0 bg-white z-10 border-r border-slate-100">
                    <div className="font-semibold text-slate-900">
                      {res.student.lastName.toUpperCase()} {res.student.firstName}
                    </div>
                    <div className="text-xs text-slate-500 font-mono-num">{res.student.matricule}</div>
                  </td>
                  {res.subjectDetails.map((sd) => {
                    const cellKey = `${res.student.id}-${sd.subject.id}`;
                    return (
                      <td key={sd.subject.id} className="py-2 px-2.5 text-center align-top">
                        <input
                          type="number"
                          min={0}
                          max={sd.subject.scale}
                          step={0.25}
                          value={sd.score !== null ? sd.score : ''}
                          onChange={(e) =>
                            handleScoreChange(
                              res.student.id,
                              res.student.parentEmail,
                              sd.subject.id,
                              sd.subject.name,
                              sd.subject.coefficient,
                              sd.subject.scale,
                              e.target.value
                            )
                          }
                          placeholder={`0–${sd.subject.scale}`}
                          className="w-20 min-h-[42px] rounded-lg border border-slate-300 px-2 py-1.5 text-center font-mono-num text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                        <button
                          type="button"
                          onClick={() => setActiveRemarkKey(activeRemarkKey === cellKey ? null : cellKey)}
                          className="block mx-auto mt-1 text-[11px] text-slate-500 hover:text-blue-600 truncate max-w-[110px]"
                        >
                          {sd.remark || t.grades.remarkPlaceholder}
                        </button>
                        {activeRemarkKey === cellKey && (
                          <input
                            type="text"
                            autoFocus
                            value={sd.remark}
                            onChange={(e) =>
                              handleRemarkChange(
                                res.student.id,
                                res.student.parentEmail,
                                sd.subject.id,
                                sd.subject.name,
                                sd.subject.coefficient,
                                sd.subject.scale,
                                e.target.value
                              )
                            }
                            onBlur={() => setActiveRemarkKey(null)}
                            placeholder={t.grades.remarkPlaceholder}
                            className="mt-1 w-full min-h-[34px] rounded border border-blue-400 px-2 py-1 text-xs"
                          />
                        )}
                      </td>
                    );
                  })}
                  <td className="py-2.5 px-3 text-right font-mono-num font-medium text-slate-700">
                    {res.totalWeightedPoints.toFixed(1)}
                  </td>
                  <td
                    className={`py-2.5 px-3 text-right font-mono-num font-bold ${
                      res.averageOn20 !== null && res.averageOn20 >= 10
                        ? 'text-emerald-700'
                        : 'text-red-600'
                    }`}
                  >
                    {res.averageOn20 !== null ? res.averageOn20.toFixed(2) : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono-num font-bold text-slate-900">
                    {formatRank(res.rank, lang)}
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
