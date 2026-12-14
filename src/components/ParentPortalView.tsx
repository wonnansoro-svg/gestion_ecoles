import { CreditCard, Download, KeyRound, MessageCircle } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { AppDataset } from '../data/defaultSeed';
import { getTranslations } from '../i18n';
import { Language, SchoolMessage, Term, TuitionFee } from '../types';
import { computeClassResults, formatRank } from '../utils/calculations';
import { exportFeeReceiptPDF, exportStudentReportCardPDF } from '../utils/exports';
import { sendBrowserPushNotification } from '../utils/pushNotifications';
import { MessagingView } from './MessagingView';
import { ProgressionChart } from './ProgressionChart';
import { studentMatchesQuery } from '../utils/studentSearch';
import { StudentSearchInput } from './StudentSearchInput';

interface ParentPortalViewProps {
  dataset: AppDataset;
  lang: Language;
  userEmail?: string | null;
  onUpsertFee: (fee: TuitionFee) => Promise<void>;
  onSendMessage: (msg: SchoolMessage) => Promise<void>;
  onToast: (msg: string) => void;
}

export const ParentPortalView: React.FC<ParentPortalViewProps> = ({
  dataset,
  lang,
  userEmail,
  onUpsertFee,
  onSendMessage,
  onToast,
}) => {
  const t = getTranslations(lang);
  const [accessCode, setAccessCode] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState<string>(() => {
    if (userEmail) {
      const matched = dataset.students.find(
        (s) => s.parentEmail.toLowerCase() === userEmail.toLowerCase()
      );
      if (matched) return matched.id;
    }
    return dataset.students[0]?.id || '';
  });
  const [selectedTerm, setSelectedTerm] = useState<Term>(1);
  const [showChat, setShowChat] = useState(false);
  const [search, setSearch] = useState('');
  const matchingStudents = dataset.students.filter((s) => studentMatchesQuery(s, search));

  const student = dataset.students.find((s) => s.id === selectedStudentId) ?? dataset.students[0];
  const schoolClass = dataset.classes.find((c) => c.id === student?.classId);

  const { results, stats } = useMemo(() => {
    if (!student) return { results: [], stats: { classAverage: null, highestAverage: null, lowestAverage: null, passRate: 0, evaluatedCount: 0, totalStudents: 0, tierCounts: { excellent: 0, good: 0, average: 0, pass: 0, low: 0 } } };
    return computeClassResults(dataset.students, dataset.subjects, dataset.grades, student.classId, selectedTerm);
  }, [dataset.students, dataset.subjects, dataset.grades, student, selectedTerm]);

  const studentResult = results.find((r) => r.student.id === student?.id);

  const classTermAverages = useMemo<[number | null, number | null, number | null]>(() => {
    if (!student) return [null, null, null];
    const r1 = computeClassResults(dataset.students, dataset.subjects, dataset.grades, student.classId, 1);
    const r2 = computeClassResults(dataset.students, dataset.subjects, dataset.grades, student.classId, 2);
    const r3 = computeClassResults(dataset.students, dataset.subjects, dataset.grades, student.classId, 3);
    return [r1.stats.classAverage, r2.stats.classAverage, r3.stats.classAverage];
  }, [dataset.students, dataset.subjects, dataset.grades, student]);

  const studentAttendance = dataset.attendance.filter((a) => a.studentId === student?.id);
  const studentFees = dataset.fees.filter((f) => f.studentId === student?.id);

  const handleUnlockByCode = (e: React.FormEvent) => {
    e.preventDefault();
    const found = dataset.students.find(
      (s) => s.parentAccessCode.toLowerCase() === accessCode.trim().toLowerCase()
    );
    if (found) {
      setSelectedStudentId(found.id);
      setAccessCode('');
      onToast(`${found.firstName} ${found.lastName}`);
    }
  };

  const handleOnlinePay = async (fee: TuitionFee) => {
    const receipt = `ONL-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    await onUpsertFee({
      ...fee,
      amountPaid: fee.amountDue,
      method: 'mobile_money',
      status: 'paid',
      paidAt: new Date().toISOString().slice(0, 10),
      receiptNumber: receipt,
    });
    await sendBrowserPushNotification(
      lang === 'fr' ? 'Paiement en ligne confirmé' : 'Online Payment Confirmed',
      `${fee.label} — ${fee.amountDue.toLocaleString()} ${fee.currency}`
    );
    onToast(t.common.savedToast);
  };

  return (
    <div className="space-y-6">
      {/* Parent Access Selector */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{t.parentPortal.title}</h1>
          <p className="text-sm text-slate-600 mt-0.5">{t.parentPortal.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <form onSubmit={handleUnlockByCode} className="flex items-center gap-2">
            <div className="relative">
              <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={accessCode}
                onChange={(e) => setAccessCode(e.target.value)}
                placeholder={t.parentPortal.codePlaceholder}
                className="min-h-[44px] pl-9 pr-3 rounded-lg border border-slate-300 text-xs font-mono-num w-52"
              />
            </div>
            <button
              type="submit"
              className="min-h-[44px] rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
            >
              {t.parentPortal.unlockChild}
            </button>
          </form>

          <StudentSearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              const first = dataset.students.find((s) => studentMatchesQuery(s, v));
              if (v.trim() && first) setSelectedStudentId(first.id);
            }}
            placeholder={t.common.search}
            className="w-56"
          />
          <select
            value={student?.id || ''}
            onChange={(e) => setSelectedStudentId(e.target.value)}
            className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium"
          >
            {student && !matchingStudents.some((s) => s.id === student.id) && (
              <option value={student.id}>
                {student.lastName.toUpperCase()} {student.firstName} · {student.matricule}
              </option>
            )}
            {matchingStudents.map((s) => (
              <option key={s.id} value={s.id}>
                {s.lastName.toUpperCase()} {s.firstName} · {s.matricule} ({s.parentAccessCode})
              </option>
            ))}
          </select>
        </div>
      </div>

      {student && studentResult && schoolClass ? (
        <>
          {/* Student Overview Header */}
          <div className="bg-slate-900 text-white rounded-xl p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <p className="text-xs text-slate-300">
                {dataset.school.name} · {schoolClass.name} · {t.school.teacherName}: {schoolClass.teacherName}
              </p>
              <h2 className="text-2xl font-bold mt-1">
                {student.lastName.toUpperCase()} {student.firstName}
              </h2>
              <p className="text-xs text-slate-300 mt-1 font-mono-num">
                {student.matricule} · {t.school.parentName}: {student.parentName}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center p-1 bg-slate-800 rounded-lg">
                {([1, 2, 3] as Term[]).map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => setSelectedTerm(term)}
                    className={`min-h-[36px] px-3 py-1 text-xs font-semibold rounded-md transition ${
                      selectedTerm === term ? 'bg-white text-slate-900' : 'text-slate-300'
                    }`}
                  >
                    T{term}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() =>
                  exportStudentReportCardPDF(
                    dataset.school,
                    schoolClass,
                    studentResult,
                    stats,
                    selectedTerm,
                    lang
                  )
                }
                className="min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Download className="w-4 h-4" />
                {t.common.exportPdf}
              </button>

              <button
                type="button"
                onClick={() => setShowChat(!showChat)}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <MessageCircle className="w-4 h-4" />
                {t.parentPortal.messageTeacher}
              </button>
            </div>
          </div>

          {showChat && (
            <MessagingView
              dataset={dataset}
              selectedClassId={student.classId}
              lang={lang}
              senderRole="parent"
              senderUid={`parent-${student.id}`}
              senderName={student.parentName}
              fixedStudentId={student.id}
              onSendMessage={onSendMessage}
            />
          )}

          {/* Grades & Remarks + Progression Chart */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-bold text-slate-900">
                  {t.parentPortal.childOverview} — {lang === 'fr' ? `Trimestre ${selectedTerm}` : `Term ${selectedTerm}`}
                </h3>
                <div className="text-sm font-mono-num font-bold text-blue-700">
                  {studentResult.averageOn20 !== null ? `${studentResult.averageOn20.toFixed(2)} / 20` : '—'} ·{' '}
                  {formatRank(studentResult.rank, lang)} / {studentResult.totalStudents}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs text-slate-500">
                      <th className="py-2 pr-3">{t.bulletins.subject}</th>
                      <th className="py-2 px-3 text-right">{t.bulletins.grade}</th>
                      <th className="py-2 px-3 text-center">{t.bulletins.coeff}</th>
                      <th className="py-2 px-3 text-right">{t.bulletins.classSubjectAvg}</th>
                      <th className="py-2 pl-3">{t.bulletins.remark}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {studentResult.subjectDetails.map((sd) => (
                      <tr key={sd.subject.id}>
                        <td className="py-2.5 pr-3 font-semibold text-slate-900">{sd.subject.name}</td>
                        <td className="py-2.5 px-3 text-right font-mono-num font-bold text-slate-900">
                          {sd.score !== null ? `${sd.score.toFixed(2)}/${sd.subject.scale}` : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono-num text-slate-600">
                          {sd.subject.coefficient}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num text-xs text-slate-500">
                          {sd.classSubjectAvg !== null ? `${sd.classSubjectAvg.toFixed(2)}/20` : '—'}
                        </td>
                        <td className="py-2.5 pl-3 text-xs text-slate-700">{sd.remark || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <h3 className="text-base font-bold text-slate-900 mb-3">{t.bulletins.progressionTitle}</h3>
                <ProgressionChart
                  studentName={student.firstName}
                  studentTerms={[
                    studentResult.termAverages.term1,
                    studentResult.termAverages.term2,
                    studentResult.termAverages.term3,
                  ]}
                  classTerms={classTermAverages}
                  lang={lang}
                  compact
                />
              </div>

              {/* Online Tuition Payment */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <h3 className="text-base font-bold text-slate-900">{t.parentPortal.payTuitionOnline}</h3>
                {studentFees.length === 0 ? (
                  <p className="text-sm text-slate-500">{t.common.noData}</p>
                ) : (
                  studentFees.map((fee) => (
                    <div key={fee.id} className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-2">
                      <div className="flex justify-between text-sm font-semibold text-slate-900">
                        <span>{fee.label}</span>
                        <span className="font-mono-num">
                          {fee.amountPaid.toLocaleString()} / {fee.amountDue.toLocaleString()} {fee.currency}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span
                          className={`text-xs font-bold ${
                            fee.status === 'paid' ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {t.fees[fee.status]}
                        </span>
                        {fee.status !== 'paid' ? (
                          <button
                            type="button"
                            onClick={() => handleOnlinePay(fee)}
                            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                          >
                            <CreditCard className="w-3.5 h-3.5" />
                            {t.fees.payNow}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              exportFeeReceiptPDF(
                                dataset.school,
                                schoolClass,
                                `${student.lastName.toUpperCase()} ${student.firstName}`,
                                student.matricule,
                                fee,
                                lang
                              )
                            }
                            className="text-xs font-semibold text-blue-600 hover:underline"
                          >
                            {t.fees.receipt}
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Attendance Log */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
                <h3 className="text-base font-bold text-slate-900">{t.nav.attendance}</h3>
                {studentAttendance.length === 0 ? (
                  <p className="text-sm text-slate-500">{t.common.noData}</p>
                ) : (
                  studentAttendance.map((a) => (
                    <div key={a.id} className="flex justify-between text-xs py-1.5 border-b border-slate-100 last:border-0">
                      <span className="font-mono-num text-slate-600">{a.date}</span>
                      <span
                        className={`font-bold ${
                          a.status === 'present'
                            ? 'text-emerald-700'
                            : a.status === 'absent'
                            ? 'text-red-600'
                            : 'text-amber-600'
                        }`}
                      >
                        {t.attendance[a.status]}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-slate-500">
          {t.common.noData}
        </div>
      )}
    </div>
  );
};
