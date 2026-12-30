import { Bell, CalendarCheck, Download, KeyRound, Plus, Printer, Wallet } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import type { SchoolStore } from '../hooks/useSchoolStore';
import { getTranslations } from '../i18n';
import { Language, PublishedReport, SchoolMessage } from '../types';
import { formatAverage, formatRank, termLabel } from '../utils/calculations';
import { exportStudentReportCardPDF } from '../utils/exports';
import { computeAccounts, formatMoney } from '../utils/finance';
import { downloadReceipt } from '../utils/receipts';
import { reportToResult } from '../utils/reports';
import { pick, studentName } from '../utils/roles';
import { schoolInYear } from '../utils/yearChange';
import { formatBirthDate } from '../utils/studentSearch';
import { sendBrowserPushNotification } from '../utils/pushNotifications';
import { MessagingView } from './MessagingView';
import { Badge, Card, Empty, StatTile, Table, Tabs, tdCls, thCls } from './ui';

type Tab = 'results' | 'attendance' | 'fees' | 'news' | 'messages';

export const ParentPortalView: React.FC<{ store: SchoolStore; lang: Language; user: { uid: string; name: string }; onAddChild: () => void; onSendMessage: (m: SchoolMessage) => Promise<void> }> = ({ store, lang, user, onAddChild, onSendMessage }) => {
  const L = pick(lang);
  const t = getTranslations(lang);
  const { school, students, reports, attendance, payments, notifications } = store.dataset;
  const [studentId, setStudentId] = useState('');
  const [tab, setTab] = useState<Tab>('results');
  const [reportId, setReportId] = useState('');
  const student = students.find((s) => s.id === studentId) ?? students[0];

  // Alerts received while the space is open
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    const app = notifications.filter((n) => n.channel === 'app');
    if (seen.current) app.filter((n) => !seen.current!.has(n.id) && Date.now() - Date.parse(n.createdAt) < 600_000).forEach((n) => sendBrowserPushNotification(n.subject, n.body));
    if (app.length > 0 || seen.current) seen.current = new Set(app.map((n) => n.id));
  }, [notifications]);

  if (!student) {
    return store.childIds === null || store.childIds.length > 0 ? <p className="text-sm text-slate-600 text-center py-20">{L('Chargement du dossier…', 'Loading…')}</p> : (
      <Empty icon={<KeyRound className="w-6 h-6" />} title={L('Aucun élève rattaché', 'No child linked')} text={L('Le code a peut-être été renouvelé par l’école. Saisissez le nouveau code.', 'The code may have been renewed.')}><button type="button" onClick={onAddChild} className="btn btn-primary">{L('Saisir un code', 'Enter a code')}</button></Empty>
    );
  }
  const own = reports.filter((r) => r.studentId === student.id).sort((a, b) => a.publishedAtIso.localeCompare(b.publishedAtIso));
  const report = own.find((r) => r.id === reportId) ?? own[own.length - 1];
  const periodOf = (r: PublishedReport) => `${termLabel(schoolInYear(school, r.academicYear), r.term, lang)}${r.academicYear !== school.academicYear ? ` · ${r.academicYear}` : ''}`;
  const marks = attendance.filter((a) => a.studentId === student.id && a.status !== 'present' && a.date >= (school.yearStartedAt ?? '')).sort((a, b) => b.date.localeCompare(a.date));
  const account = computeAccounts(store.dataset).get(student.id);
  const receipts = payments.filter((p) => p.studentId === student.id && p.status === 'valid');
  const news = notifications.filter((n) => n.studentId === student.id && n.channel === 'app');

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden bg-gradient-to-br from-primary-800 to-primary-950 text-white rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="ci-flag-stripe absolute inset-x-0 top-0 h-1" aria-hidden="true" />
        <div className="flex items-center gap-4">
          {school.logo && <img src={school.logo} alt="" className="w-14 h-14 rounded-lg bg-white object-contain p-1" />}
          <div>
            <h1 className="text-2xl font-bold">{studentName(student)}</h1>
            <p className="text-sm text-primary-100">{student.className} · {student.matricule} · {school.name}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {students.length > 1 && <select aria-label={L('Mes enfants', 'My children')} value={student.id} onChange={(e) => { setStudentId(e.target.value); setReportId(''); }} className="min-h-[44px] rounded-lg bg-white px-3 text-sm font-semibold text-slate-900">{students.map((s) => <option key={s.id} value={s.id}>{studentName(s)}</option>)}</select>}
          <button type="button" onClick={onAddChild} className="btn btn-accent"><Plus className="w-4 h-4" />{L('Ajouter un enfant', 'Add a child')}</button>
        </div>
      </div>
      <div className="grid sm:grid-cols-3 gap-4">
        <StatTile label={report ? periodOf(report) : L('Dernière moyenne', 'Last average')} value={report ? formatAverage(report.average, report.base) : '—'} detail={report ? `${L('Rang', 'Rank')} ${formatRank(report.rank, lang)} / ${report.total}` : L('Pas encore publiée', 'Not published yet')} />
        <StatTile icon={<CalendarCheck className="w-5 h-5" />} label={L('Absences', 'Absences')} value={marks.filter((m) => m.status === 'absent').length} detail={`${marks.filter((m) => m.status === 'late').length} ${L('retard(s)', 'late')}`} />
        <StatTile icon={<Wallet className="w-5 h-5" />} label={L('Reste à payer', 'Balance')} value={formatMoney(account?.balance ?? 0, school.currency)} detail={account && account.overdue > 0 ? <span className="text-red-700 font-semibold">{L('dont en retard', 'overdue')} : {formatMoney(account.overdue, school.currency)}</span> : undefined} />
      </div>
      <Tabs<Tab> value={tab} onChange={setTab} tabs={[{ id: 'results', label: L('Résultats', 'Results') }, { id: 'attendance', label: L('Absences', 'Attendance') }, { id: 'fees', label: L('Scolarité', 'Fees') }, { id: 'news', label: `${L('Informations', 'News')}${news.length ? ` (${news.length})` : ''}` }, { id: 'messages', label: L('Messages', 'Messages') }]} />

      {tab === 'results' && (!report ? <Empty title={L('Aucun résultat publié', 'No results yet')} text={L('Les notes apparaissent ici dès que l’établissement les publie.', 'Grades appear once the school publishes them.')} /> : (
        <Card
          title={periodOf(report)}
          hint={`${L('Publié le', 'Published')} ${new Date(report.publishedAtIso).toLocaleDateString('fr-FR')}`}
          action={<div className="flex flex-wrap gap-2">{own.length > 1 && <select aria-label={L('Période', 'Term')} value={report.id} onChange={(e) => setReportId(e.target.value)} className="min-h-[44px] rounded-lg border border-slate-300 px-3 text-sm">{own.map((r) => <option key={r.id} value={r.id}>{periodOf(r)}</option>)}</select>}<button type="button" onClick={() => { const r = reportToResult(report, student); exportStudentReportCardPDF(schoolInYear(school, report.academicYear), r.cls, r.result, r.stats, report.term, lang); }} className="btn btn-primary"><Download className="w-4 h-4" />{L('Bulletin PDF', 'Report card')}</button></div>}
        >
          <Table head={<><th className={thCls}>{L('Matière', 'Subject')}</th><th className={`${thCls} text-right`}>Note</th><th className={`${thCls} text-center`}>Coef.</th><th className={`${thCls} text-right`}>{L('Moy. classe', 'Class avg')}</th><th className={thCls}>{L('Appréciation', 'Remark')}</th></>}>
            {report.subjects.map((s) => (
              <tr key={s.name}>
                <td className={tdCls}><span className="font-semibold text-slate-900">{s.name}</span>{s.details.length > 0 && <span className="block text-xs text-slate-500">{s.details.map((d) => `${d.label} : ${d.score.toLocaleString('fr-FR')}/${d.scale}`).join(' · ')}</span>}</td>
                <td className={`${tdCls} text-right font-bold tabular-nums whitespace-nowrap`}>{s.score === null ? '—' : `${s.score.toFixed(2)} / ${s.scale}`}</td>
                <td className={`${tdCls} text-center tabular-nums`}>{s.coefficient}</td><td className={`${tdCls} text-right tabular-nums`}>{s.classAverage?.toFixed(2) ?? '—'}</td><td className={`${tdCls} text-xs`}>{s.remark || '—'}</td>
              </tr>
            ))}
          </Table>
          <p className="mt-4 text-sm text-slate-700">{L('Moyenne', 'Average')} : <strong>{formatAverage(report.average, report.base)}</strong> · {L('moyenne de la classe', 'class average')} : {formatAverage(report.classAverage, report.base)} · <strong>{report.appreciation}</strong></p>
        </Card>
      ))}
      {tab === 'attendance' && <Card title={L('Absences et retards', 'Absences and lateness')}>{marks.length === 0 ? <p className="text-sm text-slate-600">{L('Aucune absence ni retard signalé.', 'None recorded.')}</p> : <Table head={<><th className={thCls}>Date</th><th className={thCls}>{L('Statut', 'Status')}</th><th className={thCls}>{L('Motif', 'Reason')}</th></>}>{marks.map((m) => <tr key={m.id}><td className={tdCls}>{formatBirthDate(m.date, lang)}</td><td className={tdCls}><Badge tone={m.status === 'absent' ? 'bad' : 'warn'}>{t.attendance[m.status]}</Badge> {m.justified && <Badge tone="good">{L('Justifié', 'Excused')}</Badge>}</td><td className={tdCls}>{m.reason || '—'}</td></tr>)}</Table>}</Card>}
      {tab === 'fees' && (
        <div className="space-y-6">
          <Card title={L('Situation du compte', 'Account')} hint={L('Les paiements se font auprès de l’établissement et apparaissent ici dès leur enregistrement.', 'Pay at the school; payments show up here.')}>
            {!account || account.lines.length === 0 ? <p className="text-sm text-slate-600">{L('Aucun frais enregistré.', 'No fees.')}</p> : <Table head={<><th className={thCls}>{L('Libellé', 'Label')}</th><th className={`${thCls} text-right`}>{L('Dû', 'Due')}</th><th className={`${thCls} text-right`}>{L('Payé', 'Paid')}</th><th className={`${thCls} text-right`}>{L('Reste', 'Left')}</th><th className={thCls}>{L('Prochaine échéance', 'Next due')}</th></>}>{account.lines.map((l) => <tr key={l.id}><td className={`${tdCls} font-semibold`}>{l.label}</td><td className={`${tdCls} text-right tabular-nums`}>{formatMoney(l.due, school.currency)}</td><td className={`${tdCls} text-right tabular-nums`}>{formatMoney(l.paid, school.currency)}</td><td className={`${tdCls} text-right tabular-nums font-bold`}>{formatMoney(l.balance, school.currency)}</td><td className={tdCls}>{l.nextDue ? `${formatMoney(l.nextDue.amount, school.currency)} · ${formatBirthDate(l.nextDue.dueDate, lang)}` : '—'}</td></tr>)}</Table>}
          </Card>
          <Card title={L('Historique et reçus', 'History and receipts')}>{receipts.length === 0 ? <p className="text-sm text-slate-600">{L('Aucun paiement enregistré.', 'None.')}</p> : <ul className="divide-y divide-slate-100">{receipts.map((p) => <li key={p.id} className="py-2.5 flex items-center justify-between gap-3 text-sm"><span><strong>{formatMoney(p.amount, p.currency)}</strong> · {p.label}<span className="block text-xs text-slate-500">{formatBirthDate(p.paidAt, lang)} · {t.fees.methods[p.method]} · {p.receiptNumber}</span></span><button type="button" onClick={() => downloadReceipt({ school, student, className: student.className ?? '', payments: receipts.filter((x) => x.receiptNumber === p.receiptNumber), balance: account?.balance ?? 0 })} className="btn btn-ghost !min-h-[38px] !px-3 text-xs"><Printer className="w-4 h-4" />{L('Reçu', 'Receipt')}</button></li>)}</ul>}</Card>
        </div>
      )}
      {tab === 'news' && <Card title={L('Informations de l’établissement', 'School news')}>{news.length === 0 ? <p className="text-sm text-slate-600">{L('Aucun message pour le moment.', 'None yet.')}</p> : <ul className="space-y-3">{news.map((n) => <li key={n.id} className="rounded-xl bg-slate-50 p-4"><span className="flex items-center gap-2 text-xs text-slate-500"><Bell className="w-3.5 h-3.5" />{new Date(n.createdAt).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })}</span><strong className="block text-sm text-slate-900 mt-1">{n.subject}</strong><p className="text-sm text-slate-700 whitespace-pre-wrap">{n.body}</p></li>)}</ul>}</Card>}
      {tab === 'messages' && <MessagingView dataset={store.dataset} selectedClassId={student.classId} lang={lang} senderRole="parent" senderUid={user.uid} senderName={student.parentName || user.name || 'Parent'} fixedStudentId={student.id} onSendMessage={onSendMessage} />}
    </div>
  );
};
