import { ClipboardList, Pencil, Plus, Trash2 } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import type { SchoolStore } from '../../hooks/useSchoolStore';
import { Evaluation, Grade, GradeDetail, Language, Student, Subject, Term } from '../../types';
import { averageFromDetails, gradingOf, normalizeTo20, termLabel } from '../../utils/calculations';
import { localIsoDate } from '../../utils/finance';
import { primarySubjectScale } from '../../utils/primary';
import { newId, pick, studentName } from '../../utils/roles';
import { formatBirthDate } from '../../utils/studentSearch';
import { Badge, Card, ClassSelect, Empty, Field, inputCls, Modal, PageHeader, Table, tdCls, TermTabs, thCls, useOnce } from '../ui';

/** Subject average of each student after a change of assessments. */
export function recomputeSubject(
  subject: Subject, scale: number, term: Term, students: Student[], evaluations: Evaluation[], grades: Grade[], remarkFor: (on20: number) => string
): { save: Grade[]; remove: string[] } {
  const save: Grade[] = [];
  const remove: string[] = [];
  const list = evaluations.filter((e) => e.subjectId === subject.id && e.term === term).sort((a, b) => a.date.localeCompare(b.date));
  for (const s of students) {
    const old = grades.find((g) => g.studentId === s.id && g.subjectId === subject.id && g.term === term);
    const details: GradeDetail[] = [
      ...(old?.details ?? []).filter((d) => d.carried),
      ...list.filter((e) => e.scores[s.id] !== undefined).map((e) => ({ label: e.label, score: e.scores[s.id], scale: e.scale, weight: e.weight })),
    ];
    const score = averageFromDetails(details, scale);
    if (score === null) {
      // Only removes an average that came from assessments, never one typed directly.
      if (old?.details?.length) remove.push(old.id);
      continue;
    }
    save.push({
      id: old?.id ?? `grd-${s.id}-${subject.id}-t${term}`, ownerId: s.ownerId, schoolId: s.schoolId, classId: subject.classId, studentId: s.id, subjectId: subject.id,
      parentEmail: s.parentEmail, term, score, scale, subjectName: subject.name, coefficient: subject.coefficient, details,
      remark: old?.remark || remarkFor(normalizeTo20(score, scale)),
    });
  }
  return { save, remove };
}

export const autoRemark = (on20: number) =>
  on20 >= 16 ? 'Excellent travail' : on20 >= 14 ? 'Très satisfaisant' : on20 >= 12 ? 'Assez bien' : on20 >= 10 ? 'Passable' : 'Efforts nécessaires';

const EvaluationForm: React.FC<{ store: SchoolStore; lang: Language; subject: Subject; scale: number; term: Term; students: Student[]; evaluation: Evaluation | null; onClose: () => void; onToast: (m: string) => void }> = ({ store, lang, subject, scale, term, students, evaluation, onClose, onToast }) => {
  const L = pick(lang);
  const { school, evaluations, grades } = store.dataset;
  const kinds = gradingOf(school).evaluationKinds;
  const first = kinds[0] ?? { label: 'Devoir', weight: 1, scale: 20 };
  const count = evaluations.filter((e) => e.subjectId === subject.id && e.term === term).length;
  const [f, setF] = useState({ label: evaluation?.label ?? `${first.label} ${count + 1}`, weight: String(evaluation?.weight ?? first.weight), scale: String(evaluation?.scale ?? first.scale), date: evaluation?.date ?? localIsoDate() });
  const [scores, setScores] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(evaluation?.scores ?? {}).map(([k, v]) => [k, String(v).replace('.', ',')])));
  const [error, setError] = useState('');
  const parse = (v: string) => Number(v.trim().replace(',', '.'));
  const max = parse(f.scale);
  const bad = (v: string | undefined) => !!v?.trim() && !(parse(v) >= 0 && parse(v) <= max);

  const typed = grades.filter((g) => g.subjectId === subject.id && g.term === term && !g.details?.length && students.some((s) => s.id === g.studentId)).length;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!(parse(f.weight) > 0 && parse(f.weight) <= 100) || !(max > 0 && max <= 1000)) return setError(L('Coefficient ou barème invalide.', 'Invalid weight or scale.'));
    const wrong = students.filter((s) => bad(scores[s.id]));
    if (wrong.length > 0) return setError(L(`Note à corriger (0 à ${max}) : ${wrong.map(studentName).join(', ')}`, `Fix: ${wrong.map(studentName).join(', ')}`));
    const present = new Set(students.map((s) => s.id));
    const next: Evaluation = {
      id: evaluation?.id ?? newId('evl'), ownerId: school.ownerId, schoolId: school.id, classId: subject.classId, subjectId: subject.id, term,
      label: f.label.trim(), weight: parse(f.weight), scale: max, date: f.date,
      scores: {
        ...Object.fromEntries(Object.entries(evaluation?.scores ?? {}).filter(([id]) => !present.has(id))),
        ...Object.fromEntries(students.filter((s) => scores[s.id]?.trim()).map((s) => [s.id, parse(scores[s.id])])),
      },
    };
    const { save, remove } = recomputeSubject(subject, scale, term, students, [...evaluations.filter((x) => x.id !== next.id), next], grades, autoRemark);
    if (await store.saveEvaluation(next, save, remove)) {
      onToast(L('Notes enregistrées, moyennes recalculées', 'Grades saved'));
      onClose();
    }
  };
  const [submitOnce, saving] = useOnce(submit);
  return (
    <Modal wide title={`${subject.name} · ${termLabel(school, term, lang)}`} onClose={onClose}>
      <form onSubmit={submitOnce} className="space-y-4">
        {!evaluation && (
          <div className="flex flex-wrap gap-2">
            {kinds.map((k) => <button key={k.id} type="button" onClick={() => setF((x) => ({ ...x, label: `${k.label} ${count + 1}`, weight: String(k.weight), scale: String(k.scale) }))} className="btn btn-ghost !min-h-[36px] !px-3 text-xs">{k.label}</button>)}
          </div>
        )}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Field label={L('Intitulé', 'Title')} className="col-span-2 sm:col-span-1"><input required maxLength={80} value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} className={inputCls} /></Field>
          <Field label="Date"><input required type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} className={inputCls} /></Field>
          <Field label={L('Noté sur', 'Out of')}><input required inputMode="decimal" value={f.scale} onChange={(e) => setF({ ...f, scale: e.target.value })} className={inputCls} /></Field>
          <Field label="Coefficient"><input required inputMode="decimal" value={f.weight} onChange={(e) => setF({ ...f, weight: e.target.value })} className={inputCls} /></Field>
        </div>
        <ul className="max-h-[45vh] overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200">
          {students.map((s, i) => (
            <li key={s.id} className="flex items-center justify-between gap-3 px-3 py-1.5">
              <label htmlFor={`score-${i}`} className="text-sm font-medium text-slate-900">{studentName(s)}</label>
              <span className="flex items-center gap-2 text-xs text-slate-500">
                <input
                  id={`score-${i}`} inputMode="decimal" placeholder={L('Absent', 'Absent')} value={scores[s.id] ?? ''} aria-invalid={bad(scores[s.id])}
                  onChange={(e) => setScores((x) => ({ ...x, [s.id]: e.target.value }))}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); document.getElementById(`score-${i + 1}`)?.focus(); } }}
                  className={`${inputCls} !w-24 !min-h-[40px] text-center font-semibold ${bad(scores[s.id]) ? '!border-red-500 bg-red-50' : ''}`}
                />
                / {f.scale || '?'}
              </span>
            </li>
          ))}
        </ul>
        {typed > 0 && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{L(`${typed} moyenne(s) saisie(s) directement dans cette matière : elles seront remplacées par le calcul pour les élèves notés ici.`, `${typed} average(s) typed directly will be replaced for the students graded here.`)}</p>}
        {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
        <button type="submit" disabled={saving} className="btn btn-primary w-full">{L('Enregistrer les notes', 'Save grades')}</button>
      </form>
    </Modal>
  );
};

export const EvaluationsView: React.FC<{ store: SchoolStore; lang: Language; selectedClassId: string; onSelectClass: (id: string) => void; term: Term; onSelectTerm: (t: Term) => void; onToast: (m: string) => void }> = ({ store, lang, selectedClassId, onSelectClass, term, onSelectTerm, onToast }) => {
  const L = pick(lang);
  const { school, classes, evaluations, grades } = store.dataset;
  const cls = classes.find((c) => c.id === selectedClassId);
  const mine = useMemo(() => store.dataset.subjects.filter((s) => s.classId === selectedClassId && (!store.member || store.member.classIds.includes(s.classId) || store.member.subjectIds.includes(s.id))), [store.dataset.subjects, store.member, selectedClassId]);
  const [subjectId, setSubjectId] = useState('');
  const [editing, setEditing] = useState<Evaluation | 'new' | null>(null);
  const subject = mine.find((s) => s.id === subjectId) ?? mine[0];
  const scale = subject ? primarySubjectScale(cls, subject) : 20;
  const students = useMemo(() => store.dataset.students.filter((s) => s.classId === selectedClassId).sort((a, b) => studentName(a).localeCompare(studentName(b), 'fr')), [store.dataset.students, selectedClassId]);
  const list = evaluations.filter((e) => e.subjectId === subject?.id && e.term === term).sort((a, b) => a.date.localeCompare(b.date));
  const closed = (school.closedTerms ?? []).includes(term);
  const gradeOf = (id: string) => grades.find((g) => g.studentId === id && g.subjectId === subject?.id && g.term === term);

  const drop = async (e: Evaluation) => {
    if (!subject || !window.confirm(L(`Supprimer « ${e.label} » et ses notes ? Les moyennes seront recalculées.`, `Delete ${e.label}?`))) return;
    const { save, remove } = recomputeSubject(subject, scale, term, students, evaluations.filter((x) => x.id !== e.id), grades, autoRemark);
    if (await store.deleteEvaluation(e.id, save, remove)) onToast(L('Évaluation supprimée', 'Deleted'));
  };

  return (
    <div className="space-y-6">
      <PageHeader title={L('Devoirs et interrogations', 'Assessments')} subtitle={L('Saisissez chaque évaluation : la moyenne de la matière se calcule seule.', 'Enter each assessment; the subject average follows.')}>
        <ClassSelect classes={classes} value={selectedClassId} onChange={onSelectClass} />
        <select aria-label={L('Matière', 'Subject')} value={subject?.id ?? ''} onChange={(e) => setSubjectId(e.target.value)} className={`${inputCls} !w-auto font-medium`}>{mine.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        <TermTabs school={school} value={term} onChange={onSelectTerm} lang={lang} />
        {!closed && subject && students.length > 0 && <button type="button" onClick={() => setEditing('new')} className="btn btn-primary"><Plus className="w-4 h-4" />{L('Nouvelle évaluation', 'New assessment')}</button>}
      </PageHeader>
      {closed && <p className="rounded-xl bg-slate-100 px-4 py-3 text-sm font-semibold text-slate-700">{L('Cette période est clôturée : les notes ne sont plus modifiables.', 'This term is closed.')}</p>}
      {!subject || students.length === 0 ? (
        <Empty icon={<ClipboardList className="w-6 h-6" />} title={!subject ? L('Aucune matière affectée dans cette classe', 'No subject assigned') : L('Aucun élève dans cette classe', 'No student')} />
      ) : (
        <Card title={`${subject.name} · ${cls?.name}`} hint={`${L('Coefficient', 'Coefficient')} ${subject.coefficient} · ${L('moyenne sur', 'average out of')} ${scale}`}>
          <Table
            head={
              <>
                <th className={`${thCls} sticky left-0 bg-slate-50`}>{L('Élève', 'Student')}</th>
                {list.map((e) => (
                  <th key={e.id} className={`${thCls} text-center`}>
                    <span className="block text-slate-900">{e.label}</span>
                    <span className="block font-normal">{formatBirthDate(e.date, lang)} · /{e.scale} · c.{e.weight}</span>
                    {!closed && <span className="inline-flex"><button type="button" onClick={() => setEditing(e)} aria-label={`${L('Modifier', 'Edit')} ${e.label}`} className="p-1.5 hover:text-primary-700"><Pencil className="w-3.5 h-3.5" /></button><button type="button" onClick={() => drop(e)} aria-label={`${L('Supprimer', 'Delete')} ${e.label}`} className="p-1.5 hover:text-red-700"><Trash2 className="w-3.5 h-3.5" /></button></span>}
                  </th>
                ))}
                <th className={`${thCls} text-right`}>{L('Moyenne', 'Average')} /{scale}</th>
              </>
            }
          >
            {students.map((s) => {
              const g = gradeOf(s.id);
              return (
                <tr key={s.id}>
                  <td className={`${tdCls} font-semibold text-slate-900 sticky left-0 bg-white`}>{studentName(s)}</td>
                  {list.map((e) => <td key={e.id} className={`${tdCls} text-center tabular-nums`}>{e.scores[s.id]?.toLocaleString('fr-FR') ?? <span className="text-slate-400">{L('abs.', 'abs.')}</span>}</td>)}
                  <td className={`${tdCls} text-right font-bold tabular-nums`}>{g ? g.score.toFixed(2) : '—'} {g && !g.details?.length && list.length > 0 && <Badge>{L('saisie directe', 'typed')}</Badge>}</td>
                </tr>
              );
            })}
          </Table>
          {list.length === 0 && <p className="mt-4 text-sm text-slate-500">{L('Aucune évaluation pour cette période.', 'No assessment yet.')}</p>}
        </Card>
      )}
      {editing && subject && <EvaluationForm store={store} lang={lang} subject={subject} scale={scale} term={term} students={students} evaluation={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onToast={onToast} />}
    </div>
  );
};
