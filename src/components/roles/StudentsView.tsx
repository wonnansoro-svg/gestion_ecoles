import { Download, FileUp, Pencil, Printer, RefreshCw, UserMinus, UserPlus } from 'lucide-react';
import { formatAverage } from '../../utils/calculations';
import { OUTCOME_LABELS } from '../../utils/yearChange';
import React, { useState } from 'react';
import type { SchoolStore } from '../../hooks/useSchoolStore';
import { Gender, Language, Student } from '../../types';
import { printParentCoupons } from '../../utils/receipts';
import { isStrongCode, newId, pick, studentName } from '../../utils/roles';
import { downloadStudentTemplate, ImportedStudent, readStudentFile, sameClassName } from '../../utils/studentImport';
import { computeAge, formatBirthDate, generateUniqueMatricule, isMatriculeTaken, studentMatchesQuery, validateBirthDate } from '../../utils/studentSearch';
import { StudentSearchInput } from '../StudentSearchInput';
import { Card, ClassSelect, Empty, Field, inputCls, Modal, PageHeader, Table, tdCls, thCls } from '../ui';

interface Props {
  store: SchoolStore;
  lang: Language;
  onToast: (m: string) => void;
}

const StudentForm: React.FC<Props & { student: Student | null; classId: string; onClose: () => void }> = ({ store, lang, onToast, student, classId, onClose }) => {
  const L = pick(lang);
  const { school, classes, students } = store.dataset;
  const everyone = [...students, ...store.archivedStudents];
  const [f, setF] = useState({
    lastName: student?.lastName ?? '', firstName: student?.firstName ?? '', gender: (student?.gender ?? 'F') as Gender, dateOfBirth: student?.dateOfBirth ?? '',
    matricule: student?.matricule ?? '', parentName: student?.parentName ?? '', parentPhone: student?.parentPhone ?? '', parentEmail: student?.parentEmail ?? '',
    classId: student?.classId ?? classId,
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (f.dateOfBirth && validateBirthDate(f.dateOfBirth)) return setError(L('Date de naissance invalide.', 'Invalid birth date.'));
    const matricule = f.matricule.trim();
    if (matricule && isMatriculeTaken(everyone.filter((s) => s.id !== student?.id), matricule)) return setError(L('Ce matricule est déjà attribué.', 'This ID is already used.'));
    const cls = classes.find((c) => c.id === f.classId);
    if (!cls) return setError(L('Choisissez une classe.', 'Pick a class.'));
    const next: Student = {
      ...(student ?? { id: newId('stu'), ownerId: school.ownerId, schoolId: school.id, parentAccessCode: '' }),
      ...f,
      lastName: f.lastName.trim(),
      firstName: f.firstName.trim(),
      matricule: matricule || generateUniqueMatricule(everyone, school.academicYear.slice(0, 4), everyone.length + 101),
      className: cls.name,
      teacherName: cls.teacherName,
      schoolName: school.name,
    };
    setBusy(true);
    const ok = await store.saveStudents(next);
    setBusy(false);
    if (ok) {
      onToast(student ? L('Fiche modifiée', 'Updated') : L('Élève inscrit', 'Student enrolled'));
      onClose();
    }
  };
  return (
    <Modal wide title={student ? studentName(student) : L('Inscrire un élève', 'Enroll a student')} onClose={onClose}>
      <form onSubmit={submit} className="grid sm:grid-cols-2 gap-3">
        <Field label={L('Nom *', 'Last name *')}><input required autoFocus maxLength={80} value={f.lastName} onChange={(e) => set({ lastName: e.target.value })} className={inputCls} /></Field>
        <Field label={L('Prénoms *', 'First names *')}><input required maxLength={80} value={f.firstName} onChange={(e) => set({ firstName: e.target.value })} className={inputCls} /></Field>
        <Field label={L('Sexe', 'Gender')}><select value={f.gender} onChange={(e) => set({ gender: e.target.value as Gender })} className={inputCls}><option value="F">{L('Fille', 'Girl')}</option><option value="M">{L('Garçon', 'Boy')}</option></select></Field>
        <Field label={L('Date de naissance', 'Date of birth')}><input type="date" value={f.dateOfBirth} onChange={(e) => set({ dateOfBirth: e.target.value })} className={inputCls} /></Field>
        <Field label={L('Matricule', 'Student ID')} hint={L('Laissez vide pour un numéro automatique.', 'Leave empty for an automatic number.')}><input maxLength={40} value={f.matricule} onChange={(e) => set({ matricule: e.target.value })} className={inputCls} /></Field>
        <Field label={L('Classe *', 'Class *')} hint={student ? L('Pour changer de classe avec les notes, utilisez « Permutations ».', 'Use “Transfers” to move with grades.') : undefined}>
          <select required disabled={!!student && !store.archivedStudents.some((s) => s.id === student.id)} value={f.classId} onChange={(e) => set({ classId: e.target.value })} className={inputCls}>{!f.classId && <option value="">{L('Choisir…', 'Choose…')}</option>}{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        </Field>
        <Field label={L('Parent / tuteur', 'Parent')}><input maxLength={120} value={f.parentName} onChange={(e) => set({ parentName: e.target.value })} className={inputCls} /></Field>
        <Field label={L('Téléphone du parent', 'Parent phone')}><input type="tel" maxLength={40} value={f.parentPhone} onChange={(e) => set({ parentPhone: e.target.value })} className={inputCls} /></Field>
        <Field label={L('E-mail du parent', 'Parent e-mail')}><input type="email" maxLength={160} value={f.parentEmail} onChange={(e) => set({ parentEmail: e.target.value })} className={inputCls} /></Field>
        {!!student?.history?.length && (
          <div className="sm:col-span-2 rounded-xl bg-slate-50 p-3 text-sm">
            <p className="font-semibold text-slate-900">{L('Parcours', 'School record')}</p>
            <ul className="mt-1 space-y-1 text-slate-700">
              {student.history.map((h) => <li key={h.year}>{h.year} · {h.className} · {formatAverage(h.annual, h.base)} · {OUTCOME_LABELS[h.outcome][lang]}</li>)}
            </ul>
          </div>
        )}
        {error && <p role="alert" className="sm:col-span-2 text-sm font-semibold text-red-700">{error}</p>}
        <button type="submit" className="btn btn-primary sm:col-span-2">{L('Enregistrer', 'Save')}</button>
      </form>
    </Modal>
  );
};

const ImportModal: React.FC<Props & { classId: string; onClose: () => void }> = ({ store, lang, onToast, classId, onClose }) => {
  const L = pick(lang);
  const { school, classes, students } = store.dataset;
  const [target, setTarget] = useState(classId);
  const [rows, setRows] = useState<ImportedStudent[]>([]);
  const [problems, setProblems] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const read = async (file: File | undefined) => {
    if (!file) return;
    try {
      const r = await readStudentFile(file);
      setRows(r.students);
      setProblems(r.problems);
    } catch {
      setRows([]);
      setProblems([L('Fichier illisible. Utilisez un fichier Excel ou CSV.', 'Unreadable file.')]);
    }
  };
  const classFor = (r: ImportedStudent) => (r.className.trim() ? classes.find((c) => sameClassName(c.name, r.className)) : classes.find((c) => c.id === target));
  // Nobody is enrolled in another class than the one written in the file.
  const unknown = [...new Set(rows.filter((r) => r.className.trim() && !classFor(r)).map((r) => r.className.trim()))];
  const unplaced = rows.filter((r) => !r.className.trim() && !classFor(r)).length;
  const run = async () => {
    const everyone: Student[] = [...students, ...store.archivedStudents];
    const added: Student[] = [];
    const skipped: string[] = [];
    for (const r of rows) {
      const cls = classFor(r);
      if (!cls) continue;
      if (r.matricule && isMatriculeTaken(everyone, r.matricule)) {
        skipped.push(L(`Ligne ${r.line} : matricule ${r.matricule} déjà inscrit, ignorée.`, `Row ${r.line}: ID already used.`));
        continue;
      }
      const { line: _line, ...data } = r;
      const s: Student = {
        ...data, id: newId('stu'), ownerId: school.ownerId, schoolId: school.id, classId: cls.id, className: cls.name, teacherName: cls.teacherName, schoolName: school.name, parentEmail: '', parentAccessCode: '',
        matricule: r.matricule || generateUniqueMatricule(everyone, school.academicYear.slice(0, 4), everyone.length + 101),
      };
      everyone.push(s);
      added.push(s);
    }
    setBusy(true);
    const ok = added.length === 0 || (await store.saveStudents(...added));
    setBusy(false);
    if (!ok) return;
    onToast(L(`${added.length} élève(s) inscrit(s)`, `${added.length} enrolled`));
    if (skipped.length === 0) onClose();
    else {
      setRows([]);
      setProblems(skipped);
    }
  };
  return (
    <Modal title={L('Importer une liste d’élèves', 'Import students')} onClose={onClose}>
      <p className="text-sm text-slate-600">{L('Fichier Excel ou CSV avec au moins les colonnes Nom et Prénoms. Une colonne « Classe » répartit les élèves.', 'Excel or CSV with last and first names.')}</p>
      <button type="button" onClick={downloadStudentTemplate} className="text-sm font-semibold text-primary-700 hover:underline inline-flex items-center gap-1"><Download className="w-4 h-4" />{L('Télécharger le modèle', 'Download the template')}</button>
      <Field label={L('Classe des élèves sans classe dans le fichier', 'Class for students without one in the file')}><select value={target} onChange={(e) => setTarget(e.target.value)} className={inputCls}><option value="">{L('Choisir…', 'Choose…')}</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
      <Field label={L('Fichier', 'File')}><input type="file" accept=".xlsx,.xls,.csv" onChange={(e) => read(e.target.files?.[0])} className={inputCls} /></Field>
      {problems.length > 0 && <ul className="max-h-32 overflow-y-auto text-xs text-amber-800 bg-amber-50 rounded-lg p-3 space-y-1">{problems.map((p) => <li key={p}>{p}</li>)}</ul>}
      {unknown.length > 0 && <p role="alert" className="text-sm font-semibold text-red-700">{L(`Classe(s) introuvable(s) : ${unknown.slice(0, 8).join(', ')}. Créez-les dans « Classes & Matières » ou corrigez le fichier.`, `Unknown class(es): ${unknown.slice(0, 8).join(', ')}.`)}</p>}
      {unplaced > 0 && <p role="alert" className="text-sm font-semibold text-red-700">{L(`${unplaced} élève(s) sans classe : choisissez leur classe ci-dessus.`, `${unplaced} student(s) without a class: pick one above.`)}</p>}
      <button type="button" disabled={rows.length === 0 || busy || unknown.length > 0 || unplaced > 0} onClick={run} className="btn btn-primary w-full">{busy ? L('Inscription en cours…', 'Working…') : L(`Inscrire ${rows.length} élève(s)`, `Enroll ${rows.length}`)}</button>
    </Modal>
  );
};

export const StudentsView: React.FC<Props & { selectedClassId: string; onSelectClass: (id: string) => void }> = ({ store, lang, onToast, selectedClassId, onSelectClass }) => {
  const L = pick(lang);
  const { school, classes, students } = store.dataset;
  const [search, setSearch] = useState('');
  const [all, setAll] = useState(false);
  const [editing, setEditing] = useState<Student | 'new' | null>(null);
  const [importing, setImporting] = useState(false);
  const classId = all ? '' : selectedClassId;
  const visible = students
    .filter((s) => (!classId || s.classId === classId) && studentMatchesQuery(s, search))
    .sort((a, b) => studentName(a).localeCompare(studentName(b), 'fr'));
  const weak = students.filter((s) => !isStrongCode(s.parentAccessCode));
  const classOf = (id: string) => classes.find((c) => c.id === id)?.name ?? '—';

  if (classes.length === 0) return <Empty title={L('Aucune classe', 'No class')} text={L('Le chef d’établissement doit d’abord créer les classes.', 'Classes must be created first.')} />;
  return (
    <div className="space-y-6">
      <PageHeader title={L('Élèves', 'Students')} subtitle={L('Inscriptions, fiches et codes d’accès des parents.', 'Enrollment, records and parent codes.')}>
        <StudentSearchInput value={search} onChange={setSearch} placeholder={L('Nom ou matricule…', 'Name or ID…')} />
        <ClassSelect classes={classes} value={classId} all={L('Toutes les classes', 'All classes')} onChange={(id) => { setAll(!id); if (id) onSelectClass(id); }} />
        <button type="button" onClick={() => setImporting(true)} className="btn btn-ghost"><FileUp className="w-4 h-4" />{L('Importer', 'Import')}</button>
        <button type="button" onClick={() => setEditing('new')} className="btn btn-primary"><UserPlus className="w-4 h-4" />{L('Inscrire', 'Enroll')}</button>
      </PageHeader>
      {weak.length > 0 && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 flex flex-wrap items-center justify-between gap-3 text-sm text-amber-900">
          {L(`${weak.length} élève(s) ont un ancien code parent, qui ne fonctionne pas en ligne.`, `${weak.length} student(s) have an old parent code.`)}
          <button type="button" className="btn btn-accent" onClick={async () => (await store.saveStudents(...weak)) && onToast(L('Nouveaux codes créés', 'New codes created'))}>{L('Créer les nouveaux codes', 'Create new codes')}</button>
        </div>
      )}
      <Card
        title={`${visible.length} ${L('élève(s)', 'student(s)')}`}
        action={<button type="button" disabled={visible.length === 0} onClick={() => printParentCoupons(school, visible.map((s) => ({ student: s, className: classOf(s.classId) })))} className="btn btn-ghost"><Printer className="w-4 h-4" />{L('Imprimer les codes parents', 'Print parent codes')}</button>}
      >
        <Table head={<><th className={thCls}>{L('Matricule', 'ID')}</th><th className={thCls}>{L('Nom et prénoms', 'Name')}</th><th className={thCls}>{L('Classe', 'Class')}</th><th className={thCls}>{L('Naissance', 'Born')}</th><th className={thCls}>Parent</th><th className={thCls}>{L('Code parent', 'Parent code')}</th><th className={thCls} /></>}>
          {visible.map((s) => {
            const age = computeAge(s.dateOfBirth);
            return (
              <tr key={s.id} className="hover:bg-slate-50">
                <td className={`${tdCls} text-xs font-mono-num text-slate-600`}>{s.matricule}</td>
                <td className={`${tdCls} font-semibold text-slate-900`}>{studentName(s)} <span className="font-normal text-xs text-slate-500">({s.gender})</span></td>
                <td className={tdCls}>{classOf(s.classId)}</td>
                <td className={`${tdCls} text-xs whitespace-nowrap`}>{formatBirthDate(s.dateOfBirth, lang)}{age !== null && ` (${age} ${L('ans', 'y')})`}</td>
                <td className={`${tdCls} text-xs`}><span className="block text-slate-800">{s.parentName || '—'}</span><span className="text-slate-500">{s.parentPhone}</span></td>
                <td className={`${tdCls} text-xs font-mono-num whitespace-nowrap`}>
                  {isStrongCode(s.parentAccessCode) ? s.parentAccessCode : '—'}
                  <button type="button" title={L('Renouveler le code', 'Renew')} aria-label={`${L('Renouveler le code', 'Renew')} ${studentName(s)}`} className="ml-1 p-1.5 text-slate-500 hover:text-primary-700 align-middle" onClick={async () => { if (window.confirm(L('L’ancien code et les accès parents ouverts avec lui seront coupés. Continuer ?', 'Old code and its accesses will be cut. Continue?')) && (await store.renewParentCode(s))) onToast(L('Nouveau code créé', 'New code')); }}><RefreshCw className="w-3.5 h-3.5" /></button>
                </td>
                <td className={`${tdCls} text-right whitespace-nowrap`}>
                  <button type="button" aria-label={`${L('Modifier', 'Edit')} ${studentName(s)}`} title={L('Modifier', 'Edit')} onClick={() => setEditing(s)} className="p-2 text-slate-600 hover:text-primary-700"><Pencil className="w-4 h-4" /></button>
                  <button type="button" aria-label={`${L('Retirer', 'Remove')} ${studentName(s)}`} title={L('Retirer', 'Remove')} onClick={async () => { if (window.confirm(L(`Retirer ${studentName(s)} des listes ? Ses notes et paiements sont conservés et l’élève peut être réintégré.`, `Remove ${studentName(s)}?`)) && (await store.saveStudents({ ...s, archived: true }))) onToast(L('Élève retiré', 'Removed')); }} className="p-2 text-slate-600 hover:text-red-700"><UserMinus className="w-4 h-4" /></button>
                </td>
              </tr>
            );
          })}
        </Table>
        {visible.length === 0 && <p className="py-6 text-center text-sm text-slate-500">{L('Aucun élève ici pour le moment.', 'No student here yet.')}</p>}
      </Card>
      {store.archivedStudents.length > 0 && (
        <Card title={`${L('Élèves partis', 'Former students')} (${store.archivedStudents.length})`}>
          <ul className="divide-y divide-slate-100 text-sm">
            {store.archivedStudents.map((s) => (
              <li key={s.id} className="py-2 flex items-center justify-between gap-3">
                <span>{studentName(s)} · {s.className || classOf(s.classId)}{s.history?.length ? ` · ${s.history[s.history.length - 1].year}` : ''}</span>
                <button type="button" onClick={() => (classes.some((c) => c.id === s.classId) ? store.saveStudents({ ...s, archived: false }) : setEditing({ ...s, archived: false, classId: selectedClassId || classes[0].id }))} className="text-sm font-semibold text-primary-700 hover:underline">{L('Réintégrer', 'Restore')}</button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {editing && <StudentForm store={store} lang={lang} onToast={onToast} student={editing === 'new' ? null : editing} classId={classId} onClose={() => setEditing(null)} />}
      {importing && <ImportModal store={store} lang={lang} onToast={onToast} classId={classId} onClose={() => setImporting(false)} />}
    </div>
  );
};
