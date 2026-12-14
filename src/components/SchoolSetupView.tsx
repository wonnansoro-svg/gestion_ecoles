import { Plus, Save, Trash2 } from 'lucide-react';
import React, { useState } from 'react';
import { AppDataset } from '../data/defaultSeed';
import { getTranslations } from '../i18n';
import { Gender, GradeScale, Language, School, SchoolClass, Student, Subject } from '../types';
import { computeAge, formatBirthDate, normalizeSearchText, studentMatchesQuery } from '../utils/studentSearch';
import { StudentSearchInput } from './StudentSearchInput';

interface SchoolSetupViewProps {
  dataset: AppDataset;
  selectedClassId: string;
  onSelectClass: (id: string) => void;
  lang: Language;
  onSaveSchool: (s: School) => Promise<void>;
  onUpsertClass: (c: SchoolClass) => Promise<void>;
  onUpsertSubject: (s: Subject) => Promise<void>;
  onDeleteSubject: (id: string) => Promise<void>;
  onUpsertStudent: (st: Student) => Promise<void>;
  onDeleteStudent: (id: string) => Promise<void>;
  onToast: (msg: string) => void;
}

export const SchoolSetupView: React.FC<SchoolSetupViewProps> = ({
  dataset,
  selectedClassId,
  onSelectClass,
  lang,
  onSaveSchool,
  onUpsertClass,
  onUpsertSubject,
  onDeleteSubject,
  onUpsertStudent,
  onDeleteStudent,
  onToast,
}) => {
  const t = getTranslations(lang);
  const [schoolForm, setSchoolForm] = useState<School>(dataset.school);

  // Class form
  const [newClassName, setNewClassName] = useState('');
  const [newClassLevel, setNewClassLevel] = useState('Collège');
  const [newClassTeacher, setNewClassTeacher] = useState('');

  // Subject form
  const [newSubName, setNewSubName] = useState('');
  const [newSubCoeff, setNewSubCoeff] = useState('2');
  const [newSubScale, setNewSubScale] = useState<GradeScale>(20);

  // Student form
  const [stuFirst, setStuFirst] = useState('');
  const [stuLast, setStuLast] = useState('');
  const [stuMatricule, setStuMatricule] = useState('');
  const [stuGender, setStuGender] = useState<Gender>('F');
  const [stuDob, setStuDob] = useState('');
  const [stuError, setStuError] = useState('');
  const [studentSearch, setStudentSearch] = useState('');
  const [stuParentName, setStuParentName] = useState('');
  const [stuParentPhone, setStuParentPhone] = useState('');
  const [stuParentEmail, setStuParentEmail] = useState('');

  const classSubjects = dataset.subjects.filter((s) => s.classId === selectedClassId);
  const classStudents = dataset.students.filter((s) => s.classId === selectedClassId);
  const currentClass = dataset.classes.find((c) => c.id === selectedClassId);
  const visibleStudents = classStudents.filter((s) => studentMatchesQuery(s, studentSearch));
  const todayIso = new Date().toISOString().slice(0, 10);

  const handleSaveSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveSchool(schoolForm);
    onToast(t.common.savedToast);
  };

  const handleAddClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClassName.trim() || !newClassTeacher.trim()) return;
    const id = `cls-${Date.now()}`;
    await onUpsertClass({
      id,
      ownerId: dataset.school.ownerId,
      schoolId: dataset.school.id,
      name: newClassName.trim(),
      level: newClassLevel.trim() || 'Collège',
      teacherName: newClassTeacher.trim(),
      academicYear: schoolForm.academicYear,
    });
    onSelectClass(id);
    setNewClassName('');
    setNewClassTeacher('');
    onToast(t.common.savedToast);
  };

  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubName.trim() || !currentClass) return;
    const coeff = Math.max(0.5, Math.min(20, Number(newSubCoeff) || 1));
    await onUpsertSubject({
      id: `sub-${Date.now()}`,
      ownerId: dataset.school.ownerId,
      schoolId: dataset.school.id,
      classId: selectedClassId,
      name: newSubName.trim(),
      coefficient: coeff,
      scale: newSubScale,
      teacherName: currentClass?.teacherName || '',
    });
    setNewSubName('');
    onToast(t.common.savedToast);
  };

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stuFirst.trim() || !stuLast.trim() || !currentClass) return;
    if (!stuDob) {
      setStuError(t.school.dobRequired);
      return;
    }
    const age = computeAge(stuDob);
    if (stuDob > todayIso || age === null || age < 2 || age > 30) {
      setStuError(t.school.dobInvalid);
      return;
    }
    const accessCode = `PAR-${Math.floor(1000 + Math.random() * 9000)}`;
    const takenMatricules = new Set(dataset.students.map((s) => normalizeSearchText(s.matricule)));
    let matricule = stuMatricule.trim();
    if (matricule) {
      if (takenMatricules.has(normalizeSearchText(matricule))) {
        setStuError(t.school.matriculeExists);
        return;
      }
    } else {
      // Auto-generate a matricule that is not already used anywhere in the school.
      let n = classStudents.length + 101;
      do {
        matricule = `${schoolForm.academicYear.slice(0, 4)}-${n++}`;
      } while (takenMatricules.has(normalizeSearchText(matricule)));
    }
    setStuError('');
    await onUpsertStudent({
      id: `stu-${Date.now()}`,
      ownerId: dataset.school.ownerId,
      schoolId: dataset.school.id,
      classId: selectedClassId,
      matricule,
      firstName: stuFirst.trim(),
      lastName: stuLast.trim(),
      gender: stuGender,
      dateOfBirth: stuDob,
      parentName: stuParentName.trim() || 'Parent',
      parentPhone: stuParentPhone.trim(),
      parentEmail: stuParentEmail.trim(),
      parentAccessCode: accessCode,
      className: currentClass?.name || '',
      teacherName: currentClass?.teacherName || '',
      schoolName: schoolForm.name,
    });
    setStuFirst('');
    setStuLast('');
    setStuMatricule('');
    setStuDob('');
    setStuParentName('');
    setStuParentPhone('');
    setStuParentEmail('');
    onToast(t.common.savedToast);
  };

  return (
    <div className="space-y-6">
      {/* 1. Official School & Administrative Metadata */}
      <form onSubmit={handleSaveSchool} className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">{t.school.title}</h1>
            <p className="text-sm text-slate-600 mt-0.5">{t.school.subtitle}</p>
          </div>
          <button
            type="submit"
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-accent-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-accent-400 transition whitespace-nowrap shrink-0"
          >
            <Save className="w-4 h-4" />
            {t.common.save}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">{t.school.schoolName}</span>
            <input
              type="text"
              required
              value={schoolForm.name}
              onChange={(e) => setSchoolForm({ ...schoolForm, name: e.target.value })}
              className="mt-1 w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">{t.school.country}</span>
            <input
              type="text"
              required
              value={schoolForm.country}
              onChange={(e) => setSchoolForm({ ...schoolForm, country: e.target.value })}
              className="mt-1 w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">{t.school.region}</span>
            <input
              type="text"
              required
              value={schoolForm.region}
              onChange={(e) => setSchoolForm({ ...schoolForm, region: e.target.value })}
              className="mt-1 w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">{t.school.drren}</span>
            <input
              type="text"
              required
              value={schoolForm.drren}
              onChange={(e) => setSchoolForm({ ...schoolForm, drren: e.target.value })}
              className="mt-1 w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">{t.school.ief}</span>
            <input
              type="text"
              required
              value={schoolForm.ief}
              onChange={(e) => setSchoolForm({ ...schoolForm, ief: e.target.value })}
              className="mt-1 w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">{t.school.directorName}</span>
            <input
              type="text"
              required
              value={schoolForm.directorName}
              onChange={(e) => setSchoolForm({ ...schoolForm, directorName: e.target.value })}
              className="mt-1 w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">{t.school.academicYear}</span>
            <input
              type="text"
              required
              value={schoolForm.academicYear}
              onChange={(e) => setSchoolForm({ ...schoolForm, academicYear: e.target.value })}
              className="mt-1 w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-num text-slate-900"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">{t.school.currency}</span>
            <select
              value={schoolForm.currency}
              onChange={(e) => setSchoolForm({ ...schoolForm, currency: e.target.value })}
              className="mt-1 w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              <option value="FCFA">FCFA (XOF / XAF)</option>
              <option value="EUR">EUR (€)</option>
              <option value="USD">USD ($)</option>
              <option value="MAD">MAD</option>
              <option value="GNF">GNF</option>
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">{t.school.phone}</span>
            <input
              type="text"
              value={schoolForm.phone || ''}
              onChange={(e) => setSchoolForm({ ...schoolForm, phone: e.target.value })}
              className="mt-1 w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-num text-slate-900"
            />
          </label>
        </div>
      </form>

      {/* 2. Classes & Teacher Assignment + Subjects Configuration */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900">{t.school.classesTitle}</h2>
          <div className="space-y-2.5">
            {dataset.classes.length === 0 && (
              <p className="rounded-xl border border-dashed border-accent-300 bg-accent-50 px-4 py-3 text-sm text-accent-900">
                {t.school.noClassYet}
              </p>
            )}
            {dataset.classes.map((c) => (
              <div
                key={c.id}
                onClick={() => onSelectClass(c.id)}
                className={`p-3.5 rounded-lg border cursor-pointer transition flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                  c.id === selectedClassId
                    ? 'border-primary-600 bg-primary-50/50'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    {c.name} <span className="text-xs font-normal text-slate-500">· {c.level}</span>
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">{c.teacherName}</p>
                </div>
                <input
                  type="text"
                  value={c.teacherName}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => onUpsertClass({ ...c, teacherName: e.target.value })}
                  aria-label={t.school.teacherName}
                  className="min-h-[38px] rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-800 sm:w-48"
                />
              </div>
            ))}
          </div>

          <form onSubmit={handleAddClass} className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
            <select
              value={newClassLevel}
              onChange={(e) => setNewClassLevel(e.target.value)}
              aria-label={t.school.level}
              className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="Collège">{t.school.levelCollege}</option>
              <option value="Lycée">{t.school.levelLycee}</option>
            </select>
            <input
              type="text"
              required
              placeholder={t.school.className}
              value={newClassName}
              onChange={(e) => setNewClassName(e.target.value)}
              className="min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              required
              placeholder={t.school.teacherName}
              value={newClassTeacher}
              onChange={(e) => setNewClassTeacher(e.target.value)}
              className="min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700"
            >
              <Plus className="w-4 h-4" />
              {t.school.addClass}
            </button>
          </form>
        </div>

        {/* Subjects (/10 or /20 + Coeff) */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              {t.school.subjectsTitle} {currentClass ? `(${currentClass.name})` : ''}
            </h2>
          </div>
          {!currentClass && <p className="text-sm text-slate-500">{t.school.createClassFirst}</p>}

          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {classSubjects.map((sub) => (
              <div
                key={sub.id}
                className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-slate-200"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-800 truncate">{sub.name}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <select
                    value={sub.scale}
                    onChange={(e) =>
                      onUpsertSubject({ ...sub, scale: Number(e.target.value) as GradeScale })
                    }
                    className="min-h-[38px] rounded border border-slate-300 bg-white px-2 text-xs font-mono-num"
                  >
                    <option value={20}>/20</option>
                    <option value={10}>/10</option>
                  </select>
                  <input
                    type="number"
                    min={0.5}
                    max={20}
                    step={0.5}
                    value={sub.coefficient}
                    onChange={(e) =>
                      onUpsertSubject({
                        ...sub,
                        coefficient: Math.max(0.5, Number(e.target.value) || 1),
                      })
                    }
                    className="w-16 min-h-[38px] rounded border border-slate-300 px-2 text-xs font-mono-num text-center"
                    title={t.school.coefficient}
                  />
                  <button
                    type="button"
                    onClick={() => onDeleteSubject(sub.id)}
                    className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded text-slate-400 hover:text-red-600 hover:bg-red-50"
                    aria-label={t.common.delete}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddSubject} className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <input
              type="text"
              placeholder={t.school.subjectName}
              value={newSubName}
              onChange={(e) => setNewSubName(e.target.value)}
              className="sm:col-span-2 min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="flex gap-2">
              <select
                value={newSubScale}
                onChange={(e) => setNewSubScale(Number(e.target.value) as GradeScale)}
                className="w-1/2 min-h-[44px] rounded-lg border border-slate-300 bg-white px-2 text-sm font-mono-num"
              >
                <option value={20}>/20</option>
                <option value={10}>/10</option>
              </select>
              <input
                type="number"
                min={0.5}
                max={20}
                step={0.5}
                value={newSubCoeff}
                onChange={(e) => setNewSubCoeff(e.target.value)}
                placeholder="Coeff"
                className="w-1/2 min-h-[44px] rounded-lg border border-slate-300 px-2 text-sm font-mono-num text-center"
              />
            </div>
            <button
              type="submit"
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary-600 px-3 py-2 text-sm font-semibold text-white hover:bg-primary-700"
            >
              <Plus className="w-4 h-4" />
              {t.common.add}
            </button>
          </form>
        </div>
      </div>

      {/* 3. Student Enrollment in Selected Class */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="text-base font-bold text-slate-900">
          {t.school.studentsTitle}{currentClass ? ` — ${currentClass.name} (${classStudents.length})` : ""}
        </h2>
        {!currentClass && <p className="text-sm text-slate-500">{t.school.createClassFirst}</p>}

        <form onSubmit={handleAddStudent} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
          <input
            type="text"
            required
            placeholder={t.school.lastName}
            value={stuLast}
            onChange={(e) => setStuLast(e.target.value)}
            className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          />
          <input
            type="text"
            required
            placeholder={t.school.firstName}
            value={stuFirst}
            onChange={(e) => setStuFirst(e.target.value)}
            className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          />
          <input
            type="text"
            placeholder={`${t.school.matricule} (auto)`}
            value={stuMatricule}
            onChange={(e) => {
              setStuMatricule(e.target.value);
              setStuError('');
            }}
            className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono-num"
          />
          <div className="flex gap-2">
            <select
              value={stuGender}
              onChange={(e) => setStuGender(e.target.value as Gender)}
              className="w-24 min-h-[44px] rounded-lg border border-slate-300 bg-white px-2 text-sm"
            >
              <option value="F">F</option>
              <option value="M">M</option>
            </select>
            <label className="flex-1 relative">
              <span className="absolute -top-2 left-2 px-1 bg-slate-50 text-[10px] font-semibold text-slate-600">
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
                className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-2.5 text-sm font-mono-num"
              />
            </label>
          </div>
          <input
            type="text"
            placeholder={t.school.parentName}
            value={stuParentName}
            onChange={(e) => setStuParentName(e.target.value)}
            className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          />
          <input
            type="tel"
            placeholder={t.school.parentPhone}
            value={stuParentPhone}
            onChange={(e) => setStuParentPhone(e.target.value)}
            className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono-num"
          />
          <input
            type="email"
            placeholder={t.school.parentEmail}
            value={stuParentEmail}
            onChange={(e) => setStuParentEmail(e.target.value)}
            className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-accent-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-accent-400"
          >
            <Plus className="w-4 h-4" />
            {t.school.addStudent}
          </button>
          {stuError && (
            <p role="alert" className="sm:col-span-2 lg:col-span-4 text-sm font-semibold text-red-600">
              {stuError}
            </p>
          )}
        </form>

        <StudentSearchInput
          value={studentSearch}
          onChange={setStudentSearch}
          placeholder={t.common.search}
          className="w-full sm:w-80"
        />

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                <th className="py-2.5 pr-3">{t.school.matricule}</th>
                <th className="py-2.5 px-3">{t.grades.student}</th>
                <th className="py-2.5 px-3">{t.school.dob}</th>
                <th className="py-2.5 px-3">{t.school.parentName}</th>
                <th className="py-2.5 px-3">{t.school.parentPhone}</th>
                <th className="py-2.5 px-3">{t.school.accessCode}</th>
                <th className="py-2.5 pl-3 text-right">{t.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {visibleStudents.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-4 text-center text-sm text-slate-500">
                    {t.common.noResults}
                  </td>
                </tr>
              )}
              {visibleStudents.map((st) => (
                <tr key={st.id} className="hover:bg-slate-50">
                  <td className="py-2.5 pr-3 font-mono-num text-xs text-slate-600">{st.matricule}</td>
                  <td className="py-2.5 px-3 font-semibold text-slate-900">
                    {st.lastName.toUpperCase()} {st.firstName}{' '}
                    <span className="text-xs font-normal text-slate-500">({st.gender})</span>
                  </td>
                  <td className="py-2.5 px-3 font-mono-num text-xs text-slate-600 whitespace-nowrap">
                    {formatBirthDate(st.dateOfBirth, lang)}
                    {computeAge(st.dateOfBirth) !== null && (
                      <span className="text-slate-400"> ({computeAge(st.dateOfBirth)} {t.school.years})</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-slate-700">{st.parentName}</td>
                  <td className="py-2.5 px-3 font-mono-num text-xs text-slate-600">{st.parentPhone || '—'}</td>
                  <td className="py-2.5 px-3 font-mono-num text-xs font-semibold text-primary-700">
                    {st.parentAccessCode}
                  </td>
                  <td className="py-2.5 pl-3 text-right">
                    <button
                      type="button"
                      onClick={() => onDeleteStudent(st.id)}
                      className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded text-slate-400 hover:text-red-600 hover:bg-red-50"
                      aria-label={t.common.delete}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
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
