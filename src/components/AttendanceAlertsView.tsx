import { Bell, CalendarDays, CheckCheck, Download, Mail, MessageCircle, MessageSquare, Phone, Send } from 'lucide-react';
import { joinParts } from '../utils/exports';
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
import { localIsoDate } from '../utils/finance';
import { newId } from '../utils/roles';
import { CHANNEL_LABELS, contactHref } from './roles/ContactsView';
import { formatBirthDate, studentMatchesQuery } from '../utils/studentSearch';
import { StudentSearchInput } from './StudentSearchInput';

interface AttendanceAlertsViewProps {
  dataset: AppDataset;
  selectedClassId: string;
  onSelectClass: (id: string) => void;
  lang: Language;
  isOnline: boolean;
  /** False for the head of school: consultation only. */
  canEdit: boolean;
  onUpsertAttendance: (...records: AttendanceRecord[]) => Promise<void>;
  onAddNotification: (...logs: NotificationLog[]) => Promise<void>;
  onToast: (msg: string) => void;
}

export const AttendanceAlertsView: React.FC<AttendanceAlertsViewProps> = ({
  dataset,
  selectedClassId,
  onSelectClass,
  lang,
  isOnline,
  canEdit,
  onUpsertAttendance,
  onAddNotification,
  onToast,
}) => {
  const t = getTranslations(lang);
  const [selectedDate, setSelectedDate] = useState(() => localIsoDate());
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
      ? `${dataset.school.name}: Bonjour${student.parentName ? ` ${student.parentName}` : ''}, votre enfant ${student.firstName} ${student.lastName} (${schoolClass?.name || ''}) a été signalé(e) ${statusLabel} le ${formatBirthDate(selectedDate, lang)}.`
      : `${dataset.school.name}: Hello${student.parentName ? ` ${student.parentName}` : ''}, your child ${student.firstName} ${student.lastName} (${schoolClass?.name || ''}) was marked ${statusLabel} on ${formatBirthDate(selectedDate, lang)}.`;
  };

  const buildLog = (student: Student, status: AttendanceStatus, channel: NotificationLog['channel']): NotificationLog => ({
    id: newId('ntf'),
    ownerId: dataset.school.ownerId,
    schoolId: dataset.school.id,
    studentId: student.id,
    parentEmail: student.parentEmail,
    channel,
    recipient: (channel === 'email' ? student.parentEmail : student.parentPhone) || student.parentName || student.matricule,
    subject: `${status === 'late' ? (lang === 'fr' ? 'Retard' : 'Late') : 'Absence'} · ${student.firstName} ${student.lastName}`,
    body: buildAlertMessage(student, status),
    status: isOnline ? 'sent' : 'queued_offline',
    createdAt: new Date().toISOString(),
  });

  const isAlertable = (r: AttendanceRecord | undefined): r is AttendanceRecord => !!r && r.status !== 'present';

  /** Alert posted in the parent space. */
  const handleNotifyParents = async (list: Student[]) => {
    const targets = list
      .map((student) => ({ student, record: getRecord(student.id) }))
      .filter((x): x is { student: Student; record: AttendanceRecord } => isAlertable(x.record));
    if (targets.length === 0) return;
    await onAddNotification(...targets.map(({ student, record }) => buildLog(student, record.status, 'app')));
    await onUpsertAttendance(...targets.map(({ record }) => ({ ...record, alertSentSms: true })));
    onToast(isOnline ? t.attendance.alertDispatched : t.common.offlineQueuedToast);
  };

  const pendingAlerts = classStudents.filter((s) => {
    const r = getRecord(s.id);
    return isAlertable(r) && !r.alertSentSms;
  });
  const unmarked = classStudents.filter((s) => !getRecord(s.id));
  const markAllPresent = () =>
    onUpsertAttendance(
      ...unmarked.map((student) => ({
        id: `att-${student.id}-${selectedDate}`,
        ownerId: dataset.school.ownerId,
        schoolId: dataset.school.id,
        classId: selectedClassId,
        studentId: student.id,
        parentEmail: student.parentEmail,
        date: selectedDate,
        status: 'present' as const,
        reason: '',
        alertSentSms: false,
        alertSentEmail: false,
      }))
    );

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

      {canEdit && classStudents.length > 0 && (
        <div className="flex flex-wrap items-center gap-2.5">
          <button type="button" disabled={unmarked.length === 0} onClick={markAllPresent} className="btn btn-primary">
            <CheckCheck className="w-4 h-4" />
            {lang === 'fr' ? `Marquer présents les ${unmarked.length} élèves restants` : `Mark the ${unmarked.length} others present`}
          </button>
          <button type="button" disabled={pendingAlerts.length === 0} onClick={() => handleNotifyParents(pendingAlerts)} className="btn btn-accent">
            <Send className="w-4 h-4" />
            {lang === 'fr' ? `Alerter ${pendingAlerts.length} famille(s)` : `Alert ${pendingAlerts.length} families`}
          </button>
        </div>
      )}

      {/* Attendance Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">{t.grades.student}</th>
                <th className="py-3 px-3">{lang === 'fr' ? 'Statut' : 'Status'}</th>
                <th className="py-3 px-3">{t.attendance.reason}</th>
                <th className="py-3 px-4 text-right">{t.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {classStudents.filter((st) => studentMatchesQuery(st, search)).map((st) => {
                const rec = getRecord(st.id);
                const status = rec?.status;
                return (
                  <tr key={st.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">
                        {st.lastName.toUpperCase()} {st.firstName}
                      </p>
                      <p className="text-xs text-slate-500 font-mono-num">
                        {joinParts([st.matricule, st.parentName, st.parentPhone])}
                      </p>
                    </td>

                    <td className="py-3 px-3">
                      <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg gap-1">
                        {(['present', 'absent', 'late'] as AttendanceStatus[]).map((s) => (
                          <button
                            key={s}
                            type="button"
                            disabled={!canEdit}
                            aria-pressed={status === s}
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
                        disabled={!canEdit}
                        onChange={(e) => setReasons({ ...reasons, [st.id]: e.target.value })}
                        onBlur={() => {
                          const reason = reasons[st.id];
                          if (rec && reason !== undefined && reason !== rec.reason) onUpsertAttendance({ ...rec, reason });
                        }}
                        maxLength={240}
                        placeholder={t.attendance.reason}
                        className="min-h-[40px] w-full min-w-[180px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                      />
                      {isAlertable(rec) && (
                        <label className="mt-1 flex items-center gap-2 text-xs text-slate-700">
                          <input
                            type="checkbox"
                            disabled={!canEdit}
                            checked={!!rec.justified}
                            onChange={(e) => onUpsertAttendance({ ...rec, justified: e.target.checked })}
                            className="h-4 w-4 accent-primary-600"
                          />
                          {lang === 'fr' ? 'Justifié' : 'Excused'}
                        </label>
                      )}
                    </td>

                    <td className="py-3 px-4 text-right">
                      {canEdit && isAlertable(rec) && (
                        <div className="inline-flex flex-wrap items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => handleNotifyParents([st])}
                            className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                              rec.alertSentSms ? 'bg-primary-50 text-primary-700 border border-primary-200' : 'bg-accent-500 text-slate-950 hover:bg-accent-400'
                            }`}
                          >
                            <Send className="w-3.5 h-3.5" />
                            {rec.alertSentSms ? t.attendance.alertDispatched : t.attendance.notifyParent}
                          </button>
                          {(
                            [
                              ['call', Phone, st.parentPhone],
                              ['sms', MessageSquare, st.parentPhone],
                              ['whatsapp', MessageCircle, st.parentPhone],
                              ['email', Mail, st.parentEmail],
                            ] as const
                          ).map(
                            ([channel, Icon, target]) =>
                              target && (
                                <a
                                  key={channel}
                                  href={contactHref(channel, st, dataset.school.name, buildAlertMessage(st, rec.status))}
                                  target={channel === 'whatsapp' ? '_blank' : undefined}
                                  rel="noreferrer"
                                  onClick={() => onAddNotification(buildLog(st, rec.status, channel))}
                                  title={CHANNEL_LABELS[channel][lang]}
                                  aria-label={`${CHANNEL_LABELS[channel][lang]} · ${st.parentName}`}
                                  className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100"
                                >
                                  <Icon className="w-4 h-4" />
                                </a>
                              )
                          )}
                        </div>
                      )}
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
                    <span className="font-bold text-slate-800">{CHANNEL_LABELS[log.channel]?.[lang] ?? log.channel}</span>
                    <span>·</span>
                    <span className="font-mono-num">{log.recipient}</span>
                    <span>·</span>
                    <span>{dataset.students.find((s) => s.id === log.studentId)?.className}</span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900 mt-1">{log.subject}</p>
                  <p className="text-xs text-slate-600 mt-0.5">{log.body}</p>
                </div>
                <span className="text-xs font-mono-num text-slate-500 shrink-0">
                  {new Date(log.createdAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
