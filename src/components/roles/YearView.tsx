import { ArrowRight, CalendarRange, FileSpreadsheet } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import type { SchoolStore } from '../../hooks/useSchoolStore';
import { Grade, Language, NavTab, SchoolClass, Term, YearOutcome } from '../../types';
import { classResults, formatAverage, termLabel, termsOf } from '../../utils/calculations';
import { localIsoDate } from '../../utils/finance';
import { compareGroups, EXAMS, gradeGroupOf } from '../../utils/presets';
import { pick, studentName } from '../../utils/roles';
import { Decision, defaultTarget, followingYear, OUTCOME_LABELS, planYearChange, proposeOutcomes, schoolInYear } from '../../utils/yearChange';
import { ReportCardView } from '../ReportCardView';
import { Badge, Card, ClassSelect, Empty, Field, inputCls, PageHeader, Table, Tabs, tdCls, thCls } from '../ui';

interface Props {
  store: SchoolStore;
  lang: Language;
  onToast: (m: string) => void;
  onOpen: (tab: NavTab) => void;
}

const byLevel = (a: SchoolClass, b: SchoolClass) => compareGroups(gradeGroupOf(a), gradeGroupOf(b)) || a.name.localeCompare(b.name, 'fr', { numeric: true });

/** Prepares the change of year; nothing is written before the final confirmation. */
const ChangeYear: React.FC<Props & { onDone: () => void }> = ({ store, lang, onToast, onOpen, onDone }) => {
  const L = pick(lang);
  const { school, students, subjects, grades } = store.dataset;
  const classes = useMemo(() => [...store.dataset.classes].sort(byLevel), [store.dataset.classes]);
  const proposals = useMemo(() => proposeOutcomes({ school, classes, students, subjects, grades }), [school, classes, students, subjects, grades]);
  const [newYear, setNewYear] = useState(() => followingYear(school.academicYear));
  const [keep, setKeep] = useState(true);
  const [targets, setTargets] = useState<Record<string, string>>({});
  const [outcomes, setOutcomes] = useState<Record<string, YearOutcome>>({});
  const [places, setPlaces] = useState<Record<string, string>>({});
  const [classId, setClassId] = useState(classes[0]?.id ?? '');
  const [busy, setBusy] = useState(false);

  const targetOf = (c: SchoolClass) => targets[c.id] ?? defaultTarget(c, classes, school.type);
  const classTargets = new Map(classes.map((c) => [c.id, targetOf(c)]));
  const outcomeOf = (id: string, proposed: YearOutcome | null) => outcomes[id] ?? proposed;
  /** null while something is still to be chosen. */
  const decide = (id: string, from: string, proposed: YearOutcome | null): Decision | null => {
    const outcome = outcomeOf(id, proposed);
    if (!outcome) return null;
    if (outcome === 'left') return { outcome, targetId: '' };
    const target = places[id] ?? (outcome === 'repeated' ? from : classTargets.get(from));
    if (!target) return null;
    return target === 'left' ? { outcome: 'left', targetId: '' } : { outcome, targetId: target };
  };
  const decided = proposals.map((p) => ({ ...p, decision: decide(p.student.id, p.classId, p.outcome) }));
  const missing = decided.filter((p) => !p.decision);
  const count = (o: YearOutcome) => decided.filter((p) => p.decision?.outcome === o).length;
  const nameOf = (id: string) => classes.find((c) => c.id === id)?.name ?? '—';

  const openTerms = termsOf(school).filter((t) => !(school.closedTerms ?? []).includes(t));
  const label = newYear.trim();
  const badYear = label.length < 4 || label === school.academicYear || !!school.pastYears?.some((y) => y.year === label);
  const orphans = students.length - proposals.length;

  const exportDecisions = () => {
    const ws = XLSX.utils.aoa_to_sheet([
      ['Matricule', 'Nom et prénoms', 'Classe', 'Moyenne annuelle', 'Décision', `Classe ${label}`],
      ...decided.map((p) => [p.student.matricule, studentName(p.student), nameOf(p.classId), p.annual ?? '', p.decision ? OUTCOME_LABELS[p.decision.outcome].fr : 'À décider', p.decision?.targetId ? nameOf(p.decision.targetId) : '']),
    ]);
    ws['!cols'] = [14, 32, 12, 18, 28, 16].map((wch) => ({ wch }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Décisions');
    XLSX.writeFile(wb, `Decisions_fin_annee_${school.academicYear.replace(/[^\w-]+/g, '-')}.xlsx`);
  };

  const confirm = async () => {
    if (busy || badYear || missing.length > 0 || orphans > 0) return;
    if (!navigator.onLine) return onToast(L('Connexion Internet nécessaire pour changer d’année.', 'You must be online.'));
    if (!window.confirm(L(
      `Clôturer ${school.academicYear} et ouvrir ${label} ?\n\n${count('promoted')} admis, ${count('repeated')} redoublants, ${count('left')} départs.\n\nCette opération ne peut pas être annulée automatiquement.`,
      `Close ${school.academicYear} and open ${label}? This cannot be undone automatically.`
    ))) return;
    setBusy(true);
    const plan = planYearChange(store.dataset, proposals, new Map(decided.map((p) => [p.student.id, p.decision!])), { newYear: label, keepAssignments: keep, today: localIsoDate(), nowIso: new Date().toISOString() });
    const ok = await store.changeYear(plan);
    setBusy(false);
    if (!ok) return;
    onToast(L(`Année ${label} ouverte`, `${label} is open`));
    onDone();
  };

  const listed = decided.filter((p) => p.classId === classId).sort((a, b) => studentName(a.student).localeCompare(studentName(b.student), 'fr'));
  const undecided = listed.filter((p) => !outcomeOf(p.student.id, p.outcome));
  const setAll = (o: YearOutcome) => setOutcomes((x) => ({ ...x, ...Object.fromEntries(undecided.map((p) => [p.student.id, o])) }));
  const exam = EXAMS[gradeGroupOf(classes.find((c) => c.id === classId) ?? classes[0])];

  return (
    <div className="space-y-6">
      <Card title={L('1. Nouvelle année', '1. New year')}>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label={L('Année à ouvrir', 'Year to open')}><input value={newYear} maxLength={32} onChange={(e) => setNewYear(e.target.value)} aria-invalid={badYear} className={inputCls} /></Field>
          <label className="flex items-start gap-3 text-sm text-slate-800 sm:pt-6">
            <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} className="mt-0.5 h-4 w-4 accent-primary-600" />
            {L('Garder les mêmes enseignants dans les mêmes classes', 'Keep the same teachers in the same classes')}
          </label>
        </div>
        {badYear && <p role="alert" className="mt-3 text-sm font-semibold text-red-700">{L('Indiquez une année qui n’a pas encore été utilisée.', 'Enter a year not used yet.')}</p>}
        {openTerms.length > 0 && (
          <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
            {L(`Notes encore ouvertes : ${openTerms.map((t) => termLabel(school, t)).join(', ')}. Vérifiez que toutes les notes sont saisies : elles ne pourront plus être modifiées après le passage.`, 'Some terms are still open: grades can no longer change afterwards.')}
          </p>
        )}
      </Card>

      <Card title={L('2. Où vont les élèves admis ?', '2. Where do promoted students go?')} hint={L('Chaque classe est recopiée avec ses matières et coefficients. Les redoublants restent dans la même classe.', 'Each class is copied with its subjects.')}>
        <Table head={<><th className={thCls}>{L('Classe actuelle', 'Current class')}</th><th className={`${thCls} text-right`}>{L('Effectif', 'Students')}</th><th className={`${thCls} text-right`}>{L('Admis', 'Promoted')}</th><th className={`${thCls} text-right`}>{L('Redoublants', 'Repeating')}</th><th className={`${thCls} text-right`}>{L('À décider', 'To decide')}</th><th className={thCls}>{L('Les admis vont en', 'Promoted to')}</th></>}>
          {classes.map((c) => {
            const own = decided.filter((p) => p.classId === c.id);
            const n = (o: YearOutcome | null) => own.filter((p) => outcomeOf(p.student.id, p.outcome) === o).length;
            const target = targetOf(c);
            return (
              <tr key={c.id}>
                <td className={tdCls}><button type="button" onClick={() => setClassId(c.id)} className="font-semibold text-primary-800 hover:underline">{c.name}</button></td>
                <td className={`${tdCls} text-right tabular-nums`}>{own.length}</td>
                <td className={`${tdCls} text-right tabular-nums`}>{n('promoted')}</td>
                <td className={`${tdCls} text-right tabular-nums`}>{n('repeated')}</td>
                <td className={`${tdCls} text-right tabular-nums`}>{n(null) > 0 ? <Badge tone="warn">{n(null)}</Badge> : 0}</td>
                <td className={tdCls}>
                  <select aria-label={`${L('Les admis vont en', 'Promoted to')} · ${c.name}`} value={target} onChange={(e) => setTargets((x) => ({ ...x, [c.id]: e.target.value }))} className={`${inputCls} !min-h-[38px] ${!target && n('promoted') > 0 ? '!border-amber-500' : ''}`}>
                    <option value="">{L('Choisir…', 'Pick…')}</option>
                    {classes.filter((x) => x.id !== c.id).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                    <option value="left">{L('Quittent l’établissement', 'Leave the school')}</option>
                  </select>
                </td>
              </tr>
            );
          })}
        </Table>
        <p className="mt-3 text-sm text-slate-600">
          {L('Il manque une classe ? ', 'Missing a class? ')}
          <button type="button" onClick={() => onOpen('school')} className="font-semibold text-primary-700 hover:underline">{L('Créez-la d’abord', 'Create it first')}</button>
        </p>
      </Card>

      <Card
        title={L('3. Décision par élève', '3. Decision for each student')}
        hint={exam ? L(`Classe d’examen : corrigez selon les résultats du ${exam}.`, `Exam class: adjust to the ${exam} results.`) : L('Proposée d’après la moyenne annuelle et la moyenne de passage. Vous pouvez tout changer.', 'Suggested from the annual average; all can be changed.')}
        action={<ClassSelect classes={classes} value={classId} onChange={setClassId} />}
      >
        {undecided.length > 0 && (
          <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
            {L(`${undecided.length} élève(s) sans moyenne :`, `${undecided.length} without an average:`)}
            <button type="button" onClick={() => setAll('promoted')} className="btn btn-ghost !min-h-[36px] !px-3 text-xs">{L('Tous admis', 'All promoted')}</button>
            <button type="button" onClick={() => setAll('repeated')} className="btn btn-ghost !min-h-[36px] !px-3 text-xs">{L('Tous redoublent', 'All repeat')}</button>
          </div>
        )}
        {listed.length === 0 ? <p className="text-sm text-slate-500">{L('Aucun élève dans cette classe.', 'No student.')}</p> : (
          <Table head={<><th className={thCls}>{L('Élève', 'Student')}</th><th className={`${thCls} text-right`}>{L('Moyenne annuelle', 'Annual average')}</th><th className={thCls}>{L('Décision', 'Decision')}</th><th className={thCls}>{L('Nouvelle classe', 'New class')}</th></>}>
            {listed.map((p) => {
              const id = p.student.id;
              const outcome = outcomeOf(id, p.outcome);
              return (
                <tr key={id}>
                  <td className={`${tdCls} font-semibold text-slate-900`}>{studentName(p.student)}</td>
                  <td className={`${tdCls} text-right tabular-nums whitespace-nowrap`}>{formatAverage(p.annual, p.base)}</td>
                  <td className={tdCls}>
                    <select
                      aria-label={`${L('Décision', 'Decision')} · ${studentName(p.student)}`}
                      value={outcome ?? ''}
                      onChange={(e) => { setOutcomes((x) => ({ ...x, [id]: e.target.value as YearOutcome })); setPlaces(({ [id]: _old, ...rest }) => rest); }}
                      className={`${inputCls} !min-h-[38px] ${outcome ? '' : '!border-amber-500'}`}
                    >
                      {!outcome && <option value="">{L('À décider', 'To decide')}</option>}
                      {(Object.keys(OUTCOME_LABELS) as YearOutcome[]).map((o) => <option key={o} value={o}>{OUTCOME_LABELS[o][lang]}</option>)}
                    </select>
                  </td>
                  <td className={tdCls}>
                    {!outcome || p.decision?.outcome === 'left' ? <span className="text-slate-600">{outcome ? L('Départ', 'Leaves') : '—'}</span> : (
                      <select aria-label={`${L('Nouvelle classe', 'New class')} · ${studentName(p.student)}`} value={p.decision?.targetId ?? ''} onChange={(e) => setPlaces((x) => ({ ...x, [id]: e.target.value }))} className={`${inputCls} !min-h-[38px] ${p.decision ? '' : '!border-amber-500'}`}>
                        {!p.decision && <option value="">{L('Choisir…', 'Pick…')}</option>}
                        {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    )}
                  </td>
                </tr>
              );
            })}
          </Table>
        )}
      </Card>

      <Card title={L('4. Vérifier et valider', '4. Check and confirm')}>
        <ul className="grid sm:grid-cols-4 gap-3 text-sm">
          {([[count('promoted'), L('admis', 'promoted')], [count('repeated'), L('redoublants', 'repeating')], [count('left'), L('départs', 'leaving')], [missing.length, L('à décider', 'to decide')]] as const).map(([n, text]) => <li key={text} className="rounded-lg bg-slate-50 p-3"><strong className="block text-xl tabular-nums text-slate-900">{n}</strong>{text}</li>)}
        </ul>
        {missing.length > 0 && <p className="mt-4 text-sm font-semibold text-amber-900">{L('Classes à compléter', 'Classes to complete')} : {[...new Set(missing.map((p) => nameOf(p.classId)))].join(', ')}</p>}
        {orphans > 0 && <p role="alert" className="mt-4 text-sm font-semibold text-red-700">{L(`${orphans} élève(s) n’ont pas de classe : corrigez-les dans « Élèves ».`, `${orphans} student(s) have no class.`)}</p>}
        <p className="mt-4 text-sm text-slate-600">{L('Rien n’est effacé : les bulletins et les paiements de l’année restent consultables. Les impayés sont reportés comme arriérés. L’économe reconduit ensuite ses lignes de recettes.', 'Grades, report cards and payments are kept. Unpaid fees become arrears.')}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={exportDecisions} className="btn btn-ghost"><FileSpreadsheet className="w-4 h-4" />{L('Liste des décisions (Excel)', 'Decisions (Excel)')}</button>
          <button type="button" onClick={confirm} disabled={busy || badYear || missing.length > 0 || orphans > 0} className="btn btn-primary"><ArrowRight className="w-4 h-4" />{busy ? L('Passage en cours…', 'Working…') : L(`Clôturer ${school.academicYear} et ouvrir ${label}`, `Close ${school.academicYear}, open ${label}`)}</button>
        </div>
      </Card>
    </div>
  );
};

/** Report cards of a closed year, recomputed with the rules of that year. */
const Archives: React.FC<Pick<Props, 'store' | 'lang' | 'onToast'>> = ({ store, lang, onToast }) => {
  const L = pick(lang);
  const { school, students } = store.dataset;
  const years = [...(school.pastYears ?? [])].reverse();
  const [year, setYear] = useState(years[0]?.year ?? '');
  const [picked, setPicked] = useState('');
  const [term, setTerm] = useState<Term>(1);
  const [loaded, setLoaded] = useState<{ classId: string; grades: Grade[] } | null>(null);
  const everyone = useMemo(() => [...students, ...store.archivedStudents], [students, store.archivedStudents]);
  // The label of the year may have been corrected after the classes were created: the students' record is what counts.
  const classes = useMemo(() => {
    const ids = new Set(everyone.flatMap((s) => (s.history ?? []).filter((h) => h.year === year).map((h) => h.classId)));
    return store.past.classes.filter((c) => ids.has(c.id)).sort(byLevel);
  }, [everyone, store.past.classes, year]);
  const classId = classes.some((c) => c.id === picked) ? picked : classes[0]?.id ?? '';

  const { loadPastGrades } = store;
  React.useEffect(() => {
    if (!classId) return;
    let live = true;
    loadPastGrades(classId).then(
      (grades) => live && setLoaded({ classId, grades }),
      () => live && onToast(L('Lecture impossible. Vérifiez la connexion.', 'Could not load.'))
    );
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classId, loadPastGrades]);

  const past = schoolInYear(school, year);
  const activeTerm = termsOf(past).includes(term) ? term : 1;
  const data = useMemo(() => {
    const cls = classes.find((c) => c.id === classId);
    return {
      ...store.dataset,
      school: past,
      classes,
      subjects: store.past.subjects,
      students: everyone.filter((s) => s.history?.some((h) => h.classId === classId)).map((s) => ({ ...s, classId, className: cls?.name, teacherName: cls?.teacherName })),
      grades: loaded?.classId === classId ? loaded.grades : [],
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store.dataset, store.past.subjects, classes, classId, everyone, loaded, year]);
  const { results, stats } = useMemo(() => classResults(data, classId, activeTerm), [data, classId, activeTerm]);
  const outcomes = everyone.flatMap((s) => (s.history ?? []).filter((h) => h.classId === classId).map((h) => ({ s, h }))).sort((a, b) => studentName(a.s).localeCompare(studentName(b.s), 'fr'));

  if (years.length === 0) return <Empty icon={<CalendarRange className="w-6 h-6" />} title={L('Aucune année clôturée', 'No closed year')} text={L('Les bulletins des années passées s’afficheront ici.', 'Past report cards will show up here.')} />;
  return (
    <div className="space-y-6">
      <Card title={L('Décisions de fin d’année', 'End-of-year decisions')} action={<span className="flex flex-wrap gap-2"><select aria-label={L('Année', 'Year')} value={year} onChange={(e) => setYear(e.target.value)} className={`${inputCls} !w-auto`}>{years.map((y) => <option key={y.year}>{y.year}</option>)}</select><ClassSelect classes={classes} value={classId} onChange={setPicked} /></span>}>
        <Table head={<><th className={thCls}>{L('Élève', 'Student')}</th><th className={`${thCls} text-right`}>{L('Moyenne annuelle', 'Annual average')}</th><th className={thCls}>{L('Décision', 'Decision')}</th></>}>
          {outcomes.map(({ s, h }) => <tr key={s.id}><td className={`${tdCls} font-semibold text-slate-900`}>{studentName(s)}</td><td className={`${tdCls} text-right tabular-nums`}>{formatAverage(h.annual, h.base)}</td><td className={tdCls}>{OUTCOME_LABELS[h.outcome][lang]}</td></tr>)}
        </Table>
      </Card>
      {classId && (loaded?.classId === classId
        ? <ReportCardView dataset={data} selectedClassId={classId} onSelectClass={setPicked} selectedTerm={activeTerm} onSelectTerm={setTerm} results={results} stats={stats} lang={lang} />
        : <p role="status" className="py-10 text-center text-sm text-slate-600">{L('Chargement…', 'Loading…')}</p>)}
    </div>
  );
};

export const YearView: React.FC<Props & { canChange: boolean }> = ({ canChange, ...props }) => {
  const L = pick(props.lang);
  const { school, classes } = props.store.dataset;
  const [tab, setTab] = useState<'change' | 'archives'>(canChange && !school.pastYears?.length ? 'change' : 'archives');
  return (
    <div className="space-y-6">
      <PageHeader title={L('Années scolaires', 'School years')} subtitle={`${L('Année en cours', 'Current year')} : ${school.academicYear}`} />
      {canChange && <Tabs value={tab} onChange={setTab} tabs={[{ id: 'change', label: L('Passer à l’année suivante', 'Start the next year') }, { id: 'archives', label: L('Années précédentes', 'Previous years') }]} />}
      {tab === 'archives' || !canChange ? <Archives {...props} /> : classes.length === 0 ? <Empty title={L('Aucune classe à faire passer', 'No class yet')} /> : <ChangeYear key={school.academicYear} {...props} onDone={() => setTab('archives')} />}
    </div>
  );
};
