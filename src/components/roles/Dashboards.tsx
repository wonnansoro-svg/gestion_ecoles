import { AlertTriangle, Banknote, CalendarCheck, CheckCircle2, Circle, ClipboardList, GraduationCap, School as SchoolIcon, TrendingUp, Users } from 'lucide-react';
import React, { useMemo } from 'react';
import { AppDataset, currentAcademicYear } from '../../data/defaultSeed';
import type { SchoolStore } from '../../hooks/useSchoolStore';
import { getTranslations } from '../../i18n';
import { ClassStatistics, Language, NavTab, SchoolClass, StudentTermResult, Term } from '../../types';
import { classResults, formatAverage, termLabel } from '../../utils/calculations';
import { cashFlow, closedYearOf, schoolAccounts, formatMoney, localIsoDate, monthlyCashFlow, totalAccounts } from '../../utils/finance';
import { compareGroups, EXAMS, gradeGroupOf, SCHOOL_TYPES } from '../../utils/presets';
import { accountBalances, accountLabel } from '../../utils/treasury';
import { pick, studentName } from '../../utils/roles';
import { formatBirthDate } from '../../utils/studentSearch';
import { Badge, BarList, Card, Empty, PageHeader, StatTile, Table, tdCls, TermTabs, thCls } from '../ui';

interface Props {
  store: SchoolStore;
  lang: Language;
  term: Term;
  onSelectTerm: (t: Term) => void;
  onOpen: (tab: NavTab, classId?: string) => void;
}

interface ClassLine {
  cls: SchoolClass;
  group: string;
  results: StudentTermResult[];
  stats: ClassStatistics;
}

function useClassLines(data: AppDataset, term: Term): ClassLine[] {
  const { school, classes, students, subjects, grades } = data;
  return useMemo(
    () => classes.map((cls) => ({ cls, group: gradeGroupOf(cls), ...classResults({ school, classes, students, subjects, grades }, cls.id, term) })).sort((a, b) => compareGroups(a.group, b.group) || a.cls.name.localeCompare(b.cls.name, 'fr', { numeric: true })),
    [school, classes, students, subjects, grades, term]
  );
}

const rate = (lines: ClassLine[]) => {
  const graded = lines.reduce((a, l) => a + l.stats.evaluatedCount, 0);
  return graded > 0 ? Math.round((lines.reduce((a, l) => a + l.stats.admittedCount, 0) / graded) * 100) : null;
};
const pct = (v: number | null) => (v === null ? '—' : `${v} %`);

/** Attendance of one day: students marked, absent and late. */
function dayAttendance(data: AppDataset, date: string, classId?: string) {
  const active = new Set(data.students.map((s) => s.id));
  const day = data.attendance.filter((a) => a.date === date && active.has(a.studentId) && (!classId || a.classId === classId));
  return { marked: day.length, absent: day.filter((a) => a.status === 'absent').length, late: day.filter((a) => a.status === 'late').length };
}

/** Money in and out month by month. */
const CashFlowCard: React.FC<{ data: AppDataset; lang: Language }> = ({ data, lang }) => {
  const L = pick(lang);
  const num = `${tdCls} text-right tabular-nums whitespace-nowrap`;
  return (
    <Card title={L('Recettes et dépenses des 6 derniers mois', 'Last 6 months')} hint={data.school.currency}>
      <Table head={<><th className={thCls}>{L('Mois', 'Month')}</th><th className={`${thCls} text-right`}>{L('Recettes', 'Received')}</th><th className={`${thCls} text-right`}>{L('Dépenses', 'Spent')}</th><th className={`${thCls} text-right`}>{L('Différence', 'Difference')}</th></>}>
        {monthlyCashFlow(data).map((m) => (
          <tr key={m.month}>
            <td className={tdCls}>{new Date(`${m.month}-15`).toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-GB', { month: 'long', year: 'numeric' })}</td>
            <td className={num}>{formatMoney(m.received, '')}</td><td className={num}>{formatMoney(m.spent, '')}</td>
            <td className={`${num} font-bold ${m.result < 0 ? 'text-red-700' : 'text-slate-900'}`}>{formatMoney(m.result, '')}</td>
          </tr>
        ))}
      </Table>
    </Card>
  );
};

const BalancesCard: React.FC<{ data: AppDataset; lang: Language; onOpen: Props['onOpen'] }> = ({ data, lang, onOpen }) => {
  const L = pick(lang);
  const balances = accountBalances(data);
  return (
    <Card title={L('Caisse et banque', 'Cash and bank')} action={<button type="button" onClick={() => onOpen('fees')} className={linkCls}>{L('Voir', 'Open')}</button>}>
      <ul className="space-y-2 text-sm">
        {balances.map((b) => <li key={b.account} className="flex justify-between gap-3"><span>{accountLabel(b.account, lang)}</span>{b.balance === null ? <span className="text-slate-500">{L('montant de départ à renseigner', 'starting amount missing')}</span> : <strong className={`tabular-nums whitespace-nowrap ${b.balance < 0 ? 'text-red-700' : ''}`}>{formatMoney(b.balance, data.school.currency)}</strong>}</li>)}
      </ul>
    </Card>
  );
};

const linkCls = 'text-sm font-semibold text-primary-700 hover:underline';

export const DirectorDashboard: React.FC<Props> = ({ store, lang, term, onSelectTerm, onOpen }) => {
  const L = pick(lang);
  const data = store.dataset;
  const { school, students, classes, members, reports, feeTypes } = data;
  const lines = useClassLines(data, term);
  const accounts = useMemo(() => schoolAccounts(data, store.archivedStudents), [data, store.archivedStudents]);
  const money = totalAccounts(accounts.values());
  const today = dayAttendance(data, localIsoDate());
  const groups = [...new Set(lines.map((l) => l.group))];
  const girls = students.filter((s) => s.gender === 'F').length;
  const type = SCHOOL_TYPES.find((t) => t.id === (school.type ?? 'groupe'))!;
  const exams = groups.filter((g) => EXAMS[g]);
  const published = new Set(reports.filter((r) => r.term === term).map((r) => r.classId));
  const primary = school.type === 'primaire';

  const steps: { done: boolean; label: string; tab: NavTab }[] = [
    { done: !!school.logo, label: L('Ajouter le logo de l’établissement', 'Add the school logo'), tab: 'profile' },
    { done: classes.length > 0, label: L('Créer les classes et leurs matières', 'Create classes and subjects'), tab: 'school' },
    { done: students.length > 0, label: L('Inscrire ou importer les élèves', 'Enroll or import students'), tab: 'students' },
    { done: members.length > 0, label: L('Remettre les codes au personnel', 'Hand codes to staff'), tab: 'staff' },
    { done: members.some((m) => m.role === 'teacher' && m.classIds.length + m.subjectIds.length > 0), label: L('Affecter les enseignants à leurs classes', 'Assign teachers'), tab: 'staff' },
    { done: feeTypes.some((f) => !closedYearOf(school, f.id)), label: L('Lignes de recettes créées par l’économe', 'Revenue lines created by the bursar'), tab: 'fees' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title={L('Tableau de bord général', 'General dashboard')} subtitle={`${type.label} · ${type.detail} · ${school.academicYear}`}>
        <TermTabs school={school} value={term} onChange={onSelectTerm} lang={lang} />
      </PageHeader>
      {/^\d{4}-\d{4}$/.test(school.academicYear) && currentAcademicYear() > school.academicYear && students.length > 0 && (
        <div className="rounded-xl bg-accent-50 border border-accent-200 p-4 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-800">
          {L(`L’établissement est encore sur l’année ${school.academicYear}.`, `The school is still on ${school.academicYear}.`)}
          <button type="button" onClick={() => onOpen('year')} className="btn btn-accent">{L('Passer à l’année suivante', 'Start the next year')}</button>
        </div>
      )}
      {steps.some((s) => !s.done) && (
        <Card title={L('Mise en route', 'Getting started')} hint={`${steps.filter((s) => s.done).length} / ${steps.length}`}>
          <ul className="grid sm:grid-cols-2 gap-2">
            {steps.map((s) => (
              <li key={s.label}><button type="button" onClick={() => onOpen(s.tab)} className="w-full flex items-center gap-3 text-left text-sm rounded-lg px-3 py-2.5 hover:bg-slate-50">
                {s.done ? <CheckCircle2 className="w-5 h-5 text-primary-600 shrink-0" aria-label={L('Fait', 'Done')} /> : <Circle className="w-5 h-5 text-slate-400 shrink-0" aria-label={L('À faire', 'To do')} />}
                <span className={s.done ? 'text-slate-500' : 'font-semibold text-slate-900'}>{s.label}</span>
              </button></li>
            ))}
          </ul>
        </Card>
      )}
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatTile icon={<Users className="w-5 h-5" />} label={L('Élèves', 'Students')} value={students.length} detail={`${girls} ${L('filles', 'girls')} · ${students.length - girls} ${L('garçons', 'boys')} · ${classes.length} classes`} />
        <StatTile icon={<TrendingUp className="w-5 h-5" />} label={`${L('Taux de réussite', 'Pass rate')} · ${termLabel(school, term, lang)}`} value={pct(rate(lines))} detail={`${lines.reduce((a, l) => a + l.stats.evaluatedCount, 0)} ${L('élève(s) évalué(s)', 'graded')}`} />
        <StatTile icon={<CalendarCheck className="w-5 h-5" />} label={L('Absents aujourd’hui', 'Absent today')} value={today.marked === 0 ? '—' : today.absent} detail={today.marked === 0 ? L('Appel non fait', 'No attendance yet') : `${today.late} ${L('retard(s)', 'late')} · ${today.marked} ${L('élèves pointés', 'marked')}`} />
        <StatTile icon={<Banknote className="w-5 h-5" />} label={L('Recouvrement', 'Collected')} value={money.due > 0 ? pct(Math.round((money.paid / money.due) * 100)) : '—'} detail={`${formatMoney(money.paid, school.currency)} / ${formatMoney(money.due, school.currency)}${money.arrears > 0 ? ` · ${L('arriérés', 'arrears')} ${formatMoney(money.arrears, school.currency)}` : ''}`} />
      </div>
      {classes.length === 0 ? <Empty icon={<SchoolIcon className="w-6 h-6" />} title={L('Commencez par créer vos classes', 'Start with your classes')}><button type="button" onClick={() => onOpen('school')} className="btn btn-primary">{L('Créer les classes', 'Create classes')}</button></Empty> : (
        <>
          <div className="grid lg:grid-cols-2 gap-6 items-start">
            <Card title={primary ? L('Réussite par cours', 'Pass rate by course') : L('Réussite par niveau', 'Pass rate by level')}>
              <BarList max={100} empty={L('Aucune note saisie pour cette période.', 'No grade yet.')} items={groups.map((g) => ({ g, r: rate(lines.filter((l) => l.group === g)) })).filter((x) => x.r !== null).map(({ g, r }) => ({ label: g, value: r!, display: `${r} %` }))} />
            </Card>
            {exams.length > 0 && (
              <Card title={L('Classes d’examen', 'Exam classes')} hint={L('Élèves sous la moyenne de passage, à accompagner en priorité.', 'Students below the pass mark.')}>
                <Table head={<><th className={thCls}>{L('Examen', 'Exam')}</th><th className={thCls}>{L('Candidats', 'Candidates')}</th><th className={thCls}>{L('Réussite', 'Pass rate')}</th><th className={thCls}>{L('En difficulté', 'Struggling')}</th></>}>
                  {exams.map((g) => {
                    const own = lines.filter((l) => l.group === g);
                    return <tr key={g}><td className={`${tdCls} font-semibold`}>{EXAMS[g]} ({g})</td><td className={tdCls}>{own.reduce((a, l) => a + l.stats.totalStudents, 0)}</td><td className={tdCls}>{pct(rate(own))}</td><td className={tdCls}>{own.reduce((a, l) => a + l.stats.evaluatedCount - l.stats.admittedCount, 0)}</td></tr>;
                  })}
                </Table>
              </Card>
            )}
          </div>
          <Card title={L('Vue par classe', 'By class')}>
            <Table head={<><th className={thCls}>{L('Classe', 'Class')}</th><th className={thCls}>{L('Enseignant', 'Teacher')}</th><th className={`${thCls} text-right`}>{L('Effectif', 'Students')}</th><th className={`${thCls} text-right`}>{L('Moyenne', 'Average')}</th><th className={`${thCls} text-right`}>{L('Réussite', 'Pass rate')}</th><th className={`${thCls} text-right`}>{L('Absents du jour', 'Absent today')}</th><th className={`${thCls} text-right`}>{L('Recouvrement', 'Collected')}</th><th className={thCls}>{L('Résultats', 'Results')}</th></>}>
              {lines.map(({ cls, stats }) => {
                const own = totalAccounts([...accounts.values()].filter((a) => a.student.classId === cls.id));
                const day = dayAttendance(data, localIsoDate(), cls.id);
                return (
                  <tr key={cls.id} className="hover:bg-slate-50">
                    <td className={tdCls}><button type="button" onClick={() => onOpen('bulletins', cls.id)} className={linkCls}>{cls.name}</button></td>
                    <td className={tdCls}>{cls.teacherName || '—'}</td>
                    <td className={`${tdCls} text-right tabular-nums`}>{stats.totalStudents}</td>
                    <td className={`${tdCls} text-right tabular-nums whitespace-nowrap`}>{formatAverage(stats.classAverage, stats.base)}</td>
                    <td className={`${tdCls} text-right tabular-nums`}>{stats.evaluatedCount > 0 ? `${stats.passRate} %` : '—'}</td>
                    <td className={`${tdCls} text-right tabular-nums`}>{day.marked > 0 ? day.absent : '—'}</td>
                    <td className={`${tdCls} text-right tabular-nums`}>{own.due > 0 ? `${Math.round((own.paid / own.due) * 100)} %` : '—'}</td>
                    <td className={tdCls}>{published.has(cls.id) ? <Badge tone="good">{L('Publiés', 'Published')}</Badge> : <Badge>{L('Non publiés', 'Not published')}</Badge>}</td>
                  </tr>
                );
              })}
            </Table>
          </Card>
        </>
      )}
      {data.payments.length + data.expenses.length + data.treasury.length > 0 && <div className="grid lg:grid-cols-2 gap-6 items-start"><CashFlowCard data={data} lang={lang} /><BalancesCard data={data} lang={lang} onOpen={onOpen} /></div>}
    </div>
  );
};

export const EducatorDashboard: React.FC<Props> = ({ store, lang, onOpen }) => {
  const L = pick(lang);
  const data = store.dataset;
  const { school, classes, students, attendance, transfers, messages } = data;
  const date = localIsoDate();
  const day = dayAttendance(data, date);
  const since = localIsoDate(new Date(Date.now() - 30 * 86400_000));
  const watch = useMemo(() => {
    const count = new Map<string, number>();
    attendance.filter((a) => a.status === 'absent' && !a.justified && a.date >= since).forEach((a) => count.set(a.studentId, (count.get(a.studentId) ?? 0) + 1));
    return [...count].map(([id, n]) => ({ student: students.find((s) => s.id === id), n })).filter((x) => x.student && x.n >= 2).sort((a, b) => b.n - a.n).slice(0, 10);
  }, [attendance, students, since]);
  const absentees = attendance.filter((a) => a.date === date && a.status !== 'present').map((a) => ({ a, s: students.find((x) => x.id === a.studentId) })).filter((x) => x.s);
  const sorted = [...classes].sort((a, b) => compareGroups(gradeGroupOf(a), gradeGroupOf(b)) || a.name.localeCompare(b.name, 'fr', { numeric: true }));
  // Threads whose last word is the parent's.
  const lastByStudent = new Map<string, (typeof messages)[number]>();
  [...messages].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).forEach((m) => lastByStudent.set(m.studentId, m));
  const waiting = [...lastByStudent.values()].filter((m) => m.senderRole === 'parent').length;
  return (
    <div className="space-y-6">
      <PageHeader title={L('Vie scolaire', 'Student life')} subtitle={`${school.name} · ${new Date().toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}`}>
        <button type="button" onClick={() => onOpen('attendance')} className="btn btn-primary">{L('Faire l’appel', 'Take attendance')}</button>
      </PageHeader>
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatTile icon={<Users className="w-5 h-5" />} label={L('Élèves', 'Students')} value={students.length} detail={`${classes.length} classes`} />
        <StatTile icon={<CalendarCheck className="w-5 h-5" />} label={L('Absents aujourd’hui', 'Absent today')} value={day.marked === 0 ? '—' : day.absent} detail={`${day.late} ${L('retard(s)', 'late')}`} />
        <StatTile icon={<AlertTriangle className="w-5 h-5" />} label={L('À surveiller', 'To watch')} value={watch.length} detail={L('2 absences non justifiées ou plus en 30 jours', '2+ unexcused absences in 30 days')} />
        <StatTile icon={<ClipboardList className="w-5 h-5" />} label={L('Messages sans réponse', 'Unanswered messages')} value={waiting} detail={<button type="button" onClick={() => onOpen('messages')} className={linkCls}>{L('Ouvrir la messagerie', 'Open messages')}</button>} />
      </div>
      <Card title={L('Appel du jour par classe', 'Today by class')}>
        {classes.length === 0 ? <p className="text-sm text-slate-500">{L('Aucune classe.', 'No class.')}</p> : (
          <ul className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {sorted.map((c) => {
              const size = students.filter((s) => s.classId === c.id).length;
              const d = dayAttendance(data, date, c.id);
              const done = size > 0 && d.marked >= size;
              return (
                <li key={c.id}><button type="button" onClick={() => onOpen('attendance', c.id)} className="w-full text-left rounded-xl border border-slate-200 p-4 hover:border-primary-500 hover:bg-primary-50/40 transition">
                  <span className="flex justify-between items-center gap-2"><strong className="text-slate-900">{c.name}</strong>{done ? <Badge tone="good">{L('Fait', 'Done')}</Badge> : d.marked > 0 ? <Badge tone="warn">{d.marked}/{size}</Badge> : <Badge>{L('À faire', 'To do')}</Badge>}</span>
                  <span className="block mt-2 text-xs text-slate-600">{size} {L('élèves', 'students')} · {d.absent} {L('absent(s)', 'absent')} · {d.late} {L('retard(s)', 'late')}</span>
                </button></li>
              );
            })}
          </ul>
        )}
      </Card>
      <div className="grid lg:grid-cols-3 gap-6 items-start">
        <Card title={L('Absents et retards du jour', 'Absent and late today')}>
          <ul className="space-y-2 max-h-80 overflow-y-auto">
            {absentees.map(({ a, s }) => <li key={a.id} className="flex justify-between items-center gap-2 text-sm"><span>{studentName(s)} <span className="text-xs text-slate-500">{classes.find((c) => c.id === s!.classId)?.name}</span></span><Badge tone={a.status === 'absent' ? 'bad' : 'warn'}>{a.status === 'absent' ? L('Absent', 'Absent') : L('Retard', 'Late')}</Badge></li>)}
            {absentees.length === 0 && <li className="text-sm text-slate-500">{L('Personne pour le moment.', 'Nobody so far.')}</li>}
          </ul>
        </Card>
        <Card title={L('Absences répétées (30 jours)', 'Repeated absences')} action={<button type="button" onClick={() => onOpen('contacts')} className={linkCls}>{L('Contacter', 'Contact')}</button>}>
          <BarList items={watch.map(({ student, n }) => ({ label: studentName(student), value: n, display: String(n) }))} empty={L('Aucun élève concerné.', 'None.')} />
        </Card>
        <Card title={L('Dernières permutations', 'Recent transfers')}>
          <ul className="space-y-2 text-sm">
            {transfers.slice(0, 6).map((t) => <li key={t.id}><span className="font-semibold text-slate-900">{t.studentName}</span><span className="block text-xs text-slate-600">{t.fromClassName} → {t.toClassName} · {formatBirthDate(t.date, lang)}</span></li>)}
            {transfers.length === 0 && <li className="text-slate-500">{L('Aucune.', 'None.')}</li>}
          </ul>
        </Card>
      </div>
    </div>
  );
};

export const TeacherDashboard: React.FC<Props> = ({ store, lang, term, onSelectTerm, onOpen }) => {
  const L = pick(lang);
  const data = store.dataset;
  const { school, grades, subjects } = data;
  const lines = useClassLines(data, term);
  const member = store.member;
  if (lines.length === 0) {
    return <Empty icon={<GraduationCap className="w-6 h-6" />} title={L('Aucune classe ne vous est encore affectée', 'No class assigned yet')} text={L('Le chef d’établissement doit vous affecter vos classes ou matières. Elles apparaîtront ici aussitôt.', 'Your head of school must assign your classes.')} />;
  }
  const closed = (school.closedTerms ?? []).includes(term);
  return (
    <div className="space-y-6">
      <PageHeader title={L('Mes classes', 'My classes')} subtitle={`${termLabel(school, term, lang)}${closed ? L(' · clôturé', ' · closed') : ''}`}><TermTabs school={school} value={term} onChange={onSelectTerm} lang={lang} /></PageHeader>
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {lines.map(({ cls, results, stats }) => {
          const mine = subjects.filter((s) => s.classId === cls.id && (member?.classIds.includes(cls.id) || member?.subjectIds.includes(s.id)));
          const ids = new Set(mine.map((s) => s.id));
          const inClass = new Set(results.map((r) => r.student.id));
          const entered = grades.filter((g) => g.term === term && ids.has(g.subjectId) && inClass.has(g.studentId)).length;
          const total = mine.length * results.length;
          const progress = total > 0 ? Math.round((entered / total) * 100) : 0;
          const weakest = results.filter((r) => r.admitted === false).length;
          return (
            <Card key={cls.id} title={cls.name} hint={mine.map((s) => s.name).join(', ')}>
              <BarList max={100} items={[{ label: L('Notes saisies', 'Grades entered'), value: progress, display: `${entered} / ${total}` }]} />
              <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
                {[[L('Élèves', 'Students'), stats.totalStudents], [L('Moyenne', 'Average'), formatAverage(stats.classAverage, stats.base)], [L('Sous la moyenne', 'Below'), weakest]].map(([k, v]) => <div key={k} className="rounded-lg bg-slate-50 p-2"><dd className="font-bold text-slate-900 tabular-nums">{v}</dd><dt className="text-xs text-slate-600">{k}</dt></div>)}
              </dl>
              <div className="mt-4 flex gap-2">
                <button type="button" onClick={() => onOpen(cls.level === 'Primaire' ? 'primary' : 'evaluations', cls.id)} className="btn btn-primary flex-1">{L('Saisir les notes', 'Enter grades')}</button>
                <button type="button" onClick={() => onOpen('attendance', cls.id)} className="btn btn-ghost">{L('Appel', 'Attendance')}</button>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
};

export const AccountantDashboard: React.FC<Props> = ({ store, lang, onOpen }) => {
  const L = pick(lang);
  const t = getTranslations(lang);
  const data = store.dataset;
  const { school, payments, feeTypes, classes } = data;
  const accounts = useMemo(() => schoolAccounts(data, store.archivedStudents), [data, store.archivedStudents]);
  const total = totalAccounts(accounts.values());
  const today = localIsoDate();
  const valid = payments.filter((p) => p.status === 'valid');
  const sum = (list: typeof valid) => list.reduce((a, p) => a + p.amount, 0);
  const day = valid.filter((p) => p.paidAt === today);
  const month = valid.filter((p) => p.paidAt.startsWith(today.slice(0, 7)));
  const late = [...accounts.values()].filter((a) => a.overdue > 0).sort((a, b) => b.overdue - a.overdue).slice(0, 8);
  const flow = cashFlow(data, `${today.slice(0, 7)}-01`, `${today.slice(0, 7)}-31`);
  return (
    <div className="space-y-6">
      <PageHeader title={L('Économat', 'Bursar’s office')} subtitle={`${school.name} · ${school.academicYear}`}><button type="button" onClick={() => onOpen('fees')} className="btn btn-accent"><Banknote className="w-4 h-4" />{feeTypes.length === 0 ? L('Créer les lignes de recettes', 'Create revenue lines') : L('Encaisser', 'Record a payment')}</button></PageHeader>
      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
        <StatTile label={L('Encaissé aujourd’hui', 'Today')} value={formatMoney(sum(day), school.currency)} detail={`${day.length} ${L('paiement(s)', 'payment(s)')}`} />
        <StatTile label={L('Encaissé ce mois', 'This month')} value={formatMoney(sum(month), school.currency)} detail={`${month.length} ${L('paiement(s)', 'payment(s)')}`} />
        <StatTile label={L('Dépensé ce mois', 'Spent this month')} value={formatMoney(flow.spent, school.currency)} />
        <StatTile label={L('Recettes moins dépenses du mois', 'Month result')} value={<span className={flow.result < 0 ? 'text-red-700' : ''}>{formatMoney(flow.result, school.currency)}</span>} />
        <StatTile label={L('Reste à recouvrer', 'Outstanding')} value={formatMoney(total.balance, school.currency)} detail={total.due > 0 ? `${Math.round((total.paid / total.due) * 100)} % ${L('recouvré', 'collected')}` : undefined} />
        <StatTile label={L('En retard', 'Overdue')} value={formatMoney(total.overdue, school.currency)} detail={`${total.late} ${L('élève(s)', 'student(s)')}`} />
      </div>
      <div className="grid lg:grid-cols-2 gap-6 items-start">
        <CashFlowCard data={data} lang={lang} />
        <BalancesCard data={data} lang={lang} onOpen={onOpen} />
        <Card title={L('Recouvrement par ligne', 'Collected by line')}>
          <BarList max={100} items={feeTypes.filter((f) => !f.archived && !closedYearOf(school, f.id)).map((f) => {
            const own = [...accounts.values()].flatMap((a) => a.lines.filter((l) => l.id === f.id));
            const due = own.reduce((a, l) => a + l.due, 0);
            const paid = own.reduce((a, l) => a + l.paid, 0);
            const p = due > 0 ? Math.round((paid / due) * 100) : 0;
            return { label: f.label, value: p, display: `${p} %`, title: `${formatMoney(paid, school.currency)} / ${formatMoney(due, school.currency)}` };
          })} />
        </Card>
        <Card title={L('Plus gros retards', 'Largest overdue')} action={<button type="button" onClick={() => onOpen('contacts')} className={linkCls}>{L('Relancer', 'Remind')}</button>}>
          <ul className="space-y-2 text-sm">{late.map((a) => <li key={a.student.id} className="flex justify-between gap-3"><span>{studentName(a.student)} <span className="text-xs text-slate-500">{classes.find((c) => c.id === a.student.classId)?.name}</span></span><strong className="tabular-nums whitespace-nowrap">{formatMoney(a.overdue, school.currency)}</strong></li>)}{late.length === 0 && <li className="text-slate-500">{L('Aucun retard.', 'None.')}</li>}</ul>
        </Card>
        <Card title={L('Derniers paiements', 'Latest payments')}>
          <ul className="space-y-2 text-sm">{valid.slice(0, 8).map((p) => <li key={p.id} className="flex justify-between gap-3"><span>{studentName(data.students.find((s) => s.id === p.studentId))}<span className="block text-xs text-slate-500">{p.label} · {t.fees.methods[p.method]} · {formatBirthDate(p.paidAt, lang)}</span></span><strong className="tabular-nums whitespace-nowrap">{formatMoney(p.amount, p.currency)}</strong></li>)}{valid.length === 0 && <li className="text-slate-500">{L('Aucun paiement.', 'None.')}</li>}</ul>
        </Card>
      </div>
    </div>
  );
};
