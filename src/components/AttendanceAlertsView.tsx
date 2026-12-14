import { Bell, CalendarDays, Download, Mail, MessageSquare, Send } from 'lucide-react';
import React, { useState } from 'react';
import { AppDataset } from '../data/defaultSeed';
import { getTranslations } from '../i18n';
import {
  AttendanceRecord,
  AttendanceStatus,
  Language,
  NotificationLog,
  Student,
} from '../types';
import { AttendanceSheetPeriod, buildSheetDays, exportAttendanceSheetPDF } from '../utils/attendanceSheet';
import { sendBrowserPushNotification } from '../utils/pushNotifications';
import { studentMatchesQuery } from '../utils/studentSearch';
import { StudentSearchInput } from './StudentSearchInput';

interface AttendanceAlertsViewProps {
  dataset: AppDataset;
  selectedClassId: string;
  onSelectClass: (id: string) => void;
  lang: Language;
  isOnline: boolean;
  onUpsertAttendance: (record: AttendanceRecord) => Promise<void>;
  onAddNotification: (log: NotificationLog) => Promise<void>;
  onToast: (msg: string) => void;
}

export const AttendanceAlertsView: React.FC<AttendanceAlertsViewProps> = ({
  dataset,
  selectedClassId,
  onSelectClass,
  lang,
  isOnline,
  onUpsertAttendance,
  onAddNotification,
  onToast,
}) => {
  const t = getTranslations(lang);
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [search, setSearch] = useState('');
  const [sheetPeriod, setSheetPeriod] = useState<AttendanceSheetPeriod>('month');
  const [sheetMonth, setSheetMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [sheetWeek, setSheetWeek] = useState(() => new Date().toISOString().slice(0, 10));
  const [sheetSaturday, setSheetSaturday] = useState(false);
  const [sheetPrefill, setSheetPrefill] = useState(false);
  const [sheetBusy, setSheetBusy] = useState(false);

  const classStudents = dataset.students.filter((s) => s.classId === selectedClassId);
  const schoolClass = dataset.classes.find((c) => c.id === selectedClassId);

  const getRecord = (studentId: string) =>
    dataset.attendance.find((a) => a.studentId === studentId && a.date === selectedDate);

  const handleSetStatus = async (student: Student, status: AttendanceStatus) => {
    const existing = getRecord(student.id);
    const reason = reasons[student.id] ?? existing?.reason ?? '';
    await onUpsertAttendance({
      id: existing?.id || `att-${student.id}-${selectedDate}`,
      ownerId: dataset.school.ownerId,
      schoolId: dataset.school.id,
      classId: selectedClassId,
      studentId: student.id,
      parentEmail: student.parentEmail,
      date: selectedDate,
      status,
      reason,
      alertSentSms: existing?.alertSentSms ?? false,
      alertSentEmail: existing?.alertSentEmail ?? false,
    });
  };

  const buildAlertMessage = (student: Student, status: AttendanceStatus) => {
    const statusLabel =
      status === 'absent'
        ? lang === 'fr'
          ? 'absent(e)'
          : 'absent'
        : lang === 'fr'
        ? 'en retard'
        : 'late';
    return lang === 'fr'
      ? `${dataset.school.name}: Bonjour ${student.parentName}, votre enfant ${student.firstName} ${student.lastName} (${schoolClass?.name || ''}) a été signalé(e) ${statusLabel} le ${selectedDate}.`
      : `${dataset.school.name}: Hello ${student.parentName}, your child ${student.firstName} ${student.lastName} (${schoolClass?.name || ''}) was marked ${statusLabel} on ${selectedDate}.`;
  };

  const handleNotifyParent = async (student: Student) => {
    const rec = getRecord(student.id);
    const status: AttendanceStatus = rec?.status ?? 'absent';
    const body = buildAlertMessage(student, status);
    const subject =
      lang === 'fr'
        ? `Alerte ${status === 'absent' ? 'Absence' : 'Retard'} — ${student.firstName} ${student.lastName}`
        : `${status === 'absent' ? 'Absence' : 'Late'} Alert — ${student.firstName} ${student.lastName}`;
    const nowIso = new Date().toISOString();

    await onUpsertAttendance({
      id: rec?.id || `att-${student.id}-${selectedDate}`,
      ownerId: dataset.school.ownerId,
      schoolId: dataset.school.id,
      classId: selectedClassId,
      studentId: student.id,
      parentEmail: student.parentEmail,
      date: selectedDate,
      status,
      reason: reasons[student.id] ?? rec?.reason ?? '',
      alertSentSms: true,
      alertSentEmail: true,
    });

    if (student.parentPhone) {
      await onAddNotification({
        id: `notif-sms-${Date.now()}-${student.id}`,
        ownerId: dataset.school.ownerId,
        schoolId: dataset.school.id,
        studentId: student.id,
        parentEmail: student.parentEmail,
        channel: 'sms',
        recipient: student.parentPhone,
        subject,
        body,
        status: isOnline ? 'sent' : 'queued_offline',
        createdAt: nowIso,
      });
    }

    if (student.parentEmail) {
      await onAddNotification({
        id: `notif-eml-${Date.now()}-${student.id}`,
        ownerId: dataset.school.ownerId,
        schoolId: dataset.school.id,
        studentId: student.id,
        parentEmail: student.parentEmail,
        channel: 'email',
        recipient: student.parentEmail,
        subject,
        body,
        status: isOnline ? 'sent' : 'queued_offline',
        createdAt: nowIso,
      });
    }

    await sendBrowserPushNotification(subject, body);
    onToast(isOnline ? t.attendance.alertDispatched : t.common.offlineQueuedToast);
  };

  const sheetAnchor = sheetPeriod === 'month' ? sheetMonth : sheetWeek;
  const sheetDays = buildSheetDays(sheetPeriod, sheetAnchor, sheetSaturday);

  const handleDownloadSheet = async () => {
    if (!schoolClass || classStudents.length === 0 || sheetDays.length === 0) return;
    setSheetBusy(true);
    try {
      await exportAttendanceSheetPDF(dataset.school, schoolClass, classStudents, dataset.attendance, {
        period: sheetPeriod,
        anchor: sheetAnchor,
        includeSaturday: sheetSaturday,
        prefill: sheetPrefill,
      });
      onToast(t.attendance.sheetReady);
    } finally {
      setSheetBusy(false);
    }
  };

  const formatDay = (d: Date) =>
    d.toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{t.attendance.title}</h1>
          <p className="text-sm text-slate-600 mt-0.5">{t.attendance.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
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

          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-num"
          />
        </div>
      </div>

      {/* Printable attendance sheet */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4" aria-labelledby="attendance-sheet-title">
        <div className="flex items-start gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent-50 text-accent-700">
            <CalendarDays className="w-5 h-5" />
          </span>
          <div>
            <h2 id="attendance-sheet-title" className="text-base font-bold text-slate-900">{t.attendance.sheetTitle}</h2>
            <p className="text-sm text-slate-600 mt-0.5">{t.attendance.sheetSubtitle}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div className="inline-flex rounded-lg bg-slate-100 p-1" role="radiogroup" aria-label={t.attendance.sheetTitle}>
            {(['month', 'week'] as const).map((p) => (
              <button
                key={p}
                type="button"
                role="radio"
                aria-checked={sheetPeriod === p}
                onClick={() => setSheetPeriod(p)}
                className={`min-h-[38px] rounded-md px-3 text-sm font-semibold transition-colors ${
                  sheetPeriod === p ? 'bg-white text-primary-800 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {p === 'month' ? t.attendance.sheetMonthly : t.attendance.sheetWeekly}
              </button>
            ))}
          </div>

          {sheetPeriod === 'month' ? (
            <label className="text-xs font-semibold text-slate-600">
              {t.attendance.sheetMonth}
              <input
                type="month"
                value={sheetMonth}
                onChange={(e) => setSheetMonth(e.target.value)}
                className="mt-1 block min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-num text-slate-900"
              />
            </label>
          ) : (
            <label className="text-xs font-semibold text-slate-600">
              {t.attendance.sheetWeek}
              <input
                type="date"
                value={sheetWeek}
                onChange={(e) => setSheetWeek(e.target.value)}
                className="mt-1 block min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-num text-slate-900"
              />
            </label>
          )}

          <label className="inline-flex min-h-[44px] items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={sheetSaturday}
              onChange={(e) => setSheetSaturday(e.target.checked)}
              className="h-4 w-4 accent-primary-600"
            />
            {t.attendance.sheetSaturday}
          </label>
          <label className="inline-flex min-h-[44px] items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={sheetPrefill}
              onChange={(e) => setSheetPrefill(e.target.checked)}
              className="h-4 w-4 accent-primary-600"
            />
            {t.attendance.sheetPrefill}
          </label>

          <button
            type="button"
            onClick={handleDownloadSheet}
            disabled={sheetBusy || !schoolClass || classStudents.length === 0 || sheetDays.length === 0}
            className="min-h-[44px] ml-auto inline-flex items-center gap-2 rounded-lg bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            {t.attendance.sheetDownload}
          </button>
        </div>

        {classStudents.length === 0 ? (
          <p className="text-sm text-accent-700">{t.attendance.sheetNoStudents}</p>
        ) : (
          sheetDays.length > 0 && (
            <p className="text-xs text-slate-500">
              {schoolClass?.name} · {classStudents.length} {lang === 'fr' ? 'élèves' : 'students'} · {sheetDays.length}{' '}
              {lang === 'fr' ? 'jours de classe' : 'school days'} : {formatDay(sheetDays[0].date)} → {formatDay(sheetDays[sheetDays.length - 1].date)}
            </p>
          )
        )}
      </section>

      {/* Attendance Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">{t.grades.student}</th>
                <th className="py-3 px-3">{t.attendance.date}</th>
                <th className="py-3 px-3">{t.attendance.reason}</th>
                <th className="py-3 px-4 text-right">{t.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {classStudents.filter((st) => studentMatchesQuery(st, search)).map((st) => {
                const rec = getRecord(st.id);
                const status = rec?.status ?? 'present';
                const body = buildAlertMessage(st, status);
                const smsHref = `sms:${encodeURIComponent(st.parentPhone)}?body=${encodeURIComponent(body)}`;
                const mailHref = `mailto:${encodeURIComponent(st.parentEmail)}?subject=${encodeURIComponent(
                  `${dataset.school.name} - ${st.firstName} ${st.lastName}`
                )}&body=${encodeURIComponent(body)}`;

                return (
                  <tr key={st.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">
                        {st.lastName.toUpperCase()} {st.firstName}
                      </p>
                      <p className="text-xs text-slate-500 font-mono-num">
                        {st.matricule} · {st.parentName} · {st.parentPhone}
                      </p>
                    </td>

                    <td className="py-3 px-3">
                      <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg gap-1">
                        {(['present', 'absent', 'late'] as AttendanceStatus[]).map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => handleSetStatus(st, s)}
                            className={`min-h-[36px] px-3 py-1 text-xs font-semibold rounded-md transition whitespace-nowrap ${
                              status === s
                                ? s === 'present'
                                  ? 'bg-primary-600 text-white'
                                  : s === 'absent'
                                  ? 'bg-red-600 text-white'
                                  : 'bg-amber-500 text-white'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {t.attendance[s]}
                          </button>
                        ))}
                      </div>
                    </td>

                    <td className="py-3 px-3">
                      <input
                        type="text"
                        value={reasons[st.id] ?? rec?.reason ?? ''}
                        onChange={(e) => setReasons({ ...reasons, [st.id]: e.target.value })}
                        placeholder={t.attendance.reason}
                        className="min-h-[40px] w-full min-w-[180px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                      />
                    </td>

                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => handleNotifyParent(st)}
                          className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                            rec?.alertSentSms
                              ? 'bg-primary-50 text-primary-700 border border-primary-200'
                              : 'bg-accent-500 text-slate-950 hover:bg-accent-400'
                          }`}
                        >
                          <Send className="w-3.5 h-3.5" />
                          {rec?.alertSentSms ? t.attendance.alertDispatched : t.attendance.notifyParent}
                        </button>

                        {st.parentPhone && (
                          <a
                            href={smsHref}
                            className="min-h-[40px] inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                            title={t.attendance.openSmsApp}
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            SMS
                          </a>
                        )}

                        {st.parentEmail && (
                          <a
                            href={mailHref}
                            className="min-h-[40px] inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                            title={t.attendance.openEmailApp}
                          >
                            <Mail className="w-3.5 h-3.5" />
                            E-mail
                          </a>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Dispatched Notification History */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h2 className="text-base font-bold text-slate-900 mb-3">{t.attendance.dispatchLog}</h2>
        <div className="space-y-2.5 max-h-72 overflow-y-auto">
          {dataset.notifications.length === 0 ? (
            <p className="text-sm text-slate-500">{t.common.noData}</p>
          ) : (
            dataset.notifications.map((log) => (
              <div
                key={log.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-lg border border-slate-200 bg-slate-50"
              >
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <Bell className="w-3.5 h-3.5 text-primary-600" />
                    <span className="font-bold text-slate-800">{log.channel.toUpperCase()}</span>
                    <span>·</span>
                    <span className="font-mono-num">{log.recipient}</span>
                    <span>·</span>
                    <span>{log.status === 'sent' ? 'Envoyé' : 'En attente hors-ligne'}</span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900 mt-1">{log.subject}</p>
                  <p className="text-xs text-slate-600 mt-0.5">{log.body}</p>
                </div>
                <span className="text-xs font-mono-num text-slate-500 shrink-0">
                  {log.createdAt.slice(0, 16).replace('T', ' ')}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
