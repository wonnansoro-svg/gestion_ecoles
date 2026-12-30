import { Plus, School as SchoolIcon, Trash2 } from 'lucide-react';
import React, { useState } from 'react';
import type { SchoolStore } from '../../hooks/useSchoolStore';
import { Language, SchoolClass, Subject } from '../../types';
import { gradingOf } from '../../utils/calculations';
import { gradesFor, levelForGrade, subjectPresets } from '../../utils/presets';
import { isPrimaryClass, primarySubjectScale } from '../../utils/primary';
import { newId, pick } from '../../utils/roles';
import { Card, Empty, Field, inputCls, PageHeader, Table, tdCls, thCls, useOnce } from '../ui';

/** Text input saved when leaving the field, so that typing does not write at every key. */
const Draft: React.FC<{ value: string; onSave: (v: string) => void; label: string; number?: boolean; className?: string }> = ({ value, onSave, label, number, className = '' }) => {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      aria-label={label}
      inputMode={number ? 'decimal' : undefined}
      value={draft ?? value}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => { if (draft !== null && draft.trim() !== value) onSave(draft.trim()); setDraft(null); }}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      className={`${inputCls} !min-h-[38px] ${className}`}
    />
  );
};

export const StructureView: React.FC<{ store: SchoolStore; lang: Language; selectedClassId: string; onSelectClass: (id: string) => void; onToast: (m: string) => void }> = ({ store, lang, selectedClassId, onSelectClass, onToast }) => {
  const L = pick(lang);
  const { school, classes, subjects, students } = store.dataset;
  const grades = gradesFor(school.type);
  const scales = gradingOf(school).scales;
  const [grade, setGrade] = useState(grades[0]);
  const [suffixes, setSuffixes] = useState('A');
  const [newSubject, setNewSubject] = useState({ name: '', coefficient: '1', scale: String(scales.includes(20) ? 20 : scales[0]) });
  const meta = { ownerId: school.ownerId, schoolId: school.id };
  const current = classes.find((c) => c.id === selectedClassId);
  const classSubjects = subjects.filter((s) => s.classId === selectedClassId).sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
  const countOf = (id: string) => students.filter((s) => s.classId === id).length;

  const createClasses = async (e: React.FormEvent) => {
    e.preventDefault();
    const names = [...new Set(suffixes.split(/[;,]+/).map((s) => `${grade} ${s.trim()}`.trim()))].filter((n) => !classes.some((c) => c.name.toLowerCase() === n.toLowerCase()));
    if (names.length === 0) return onToast(L('Cette classe existe déjà', 'This class already exists'));
    let last = '';
    for (const name of names.slice(0, 20)) {
      const c: SchoolClass = { ...meta, id: newId('cls'), name, level: levelForGrade(grade), grade, teacherName: '', academicYear: school.academicYear };
      const base = newId('sub');
      const list: Subject[] = subjectPresets(grade).map((p, i) => ({ ...meta, ...p, id: `${base}-${String(i).padStart(2, '0')}`, classId: c.id, teacherName: '' }));
      if (!(await store.createClass(c, list))) return;
      last = c.id;
    }
    onSelectClass(last);
    onToast(L(`${names.length} classe(s) créée(s) avec leurs matières`, `${names.length} class(es) created`));
  };
  const [createClassesOnce, creating] = useOnce(createClasses);

  const parse = (v: string) => Number(v.replace(',', '.'));
  const saveSubject = async (s: Subject) => {
    if (!s.name.trim() || !(s.coefficient >= 0 && s.coefficient <= 100) || !(s.scale > 0 && s.scale <= 1000)) return onToast(L('Valeur invalide : rien n’a été modifié', 'Invalid value: nothing changed'));
    await store.saveSubjects(s);
  };
  const addSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!current) return;
    await saveSubject({ ...meta, id: newId('sub'), classId: current.id, name: newSubject.name.trim(), coefficient: parse(newSubject.coefficient), scale: parse(newSubject.scale), teacherName: current.teacherName, customScale: true });
    setNewSubject((n) => ({ ...n, name: '' }));
  };
  const [addSubjectOnce, adding] = useOnce(addSubject);
  const copyToLevel = async () => {
    if (!current) return;
    const targets = classes.filter((c) => c.id !== current.id && (c.grade ?? '') === (current.grade ?? '-'));
    if (targets.length === 0) return onToast(L('Aucune autre classe de ce niveau', 'No other class of this level'));
    if (!window.confirm(L(`Appliquer ces coefficients et barèmes à ${targets.map((c) => c.name).join(', ')} ? Les matières absentes y seront ajoutées.`, 'Apply to the other classes of this level?'))) return;
    const out: Subject[] = [];
    for (const c of targets) {
      const base = newId('sub');
      const existing = subjects.filter((s) => s.classId === c.id);
      classSubjects.forEach((s, i) => {
        const match = existing.find((x) => x.name.trim().toLowerCase() === s.name.trim().toLowerCase());
        out.push(match ? { ...match, coefficient: s.coefficient, scale: s.scale, customScale: s.customScale } : { ...s, id: `${base}-${String(i).padStart(2, '0')}`, classId: c.id, teacherName: c.teacherName });
      });
    }
    if (await store.saveSubjects(...out)) onToast(L('Appliqué aux classes du niveau', 'Applied'));
  };

  return (
    <div className="space-y-6">
      <PageHeader title={L('Classes et matières', 'Classes and subjects')} subtitle={L('Les matières et coefficients proposés à la création sont un point de départ : tout se modifie.', 'Suggested subjects and coefficients can all be changed.')} />
      <Card title={L('Créer des classes', 'Create classes')}>
        <form onSubmit={createClassesOnce} className="grid sm:grid-cols-[12rem_1fr_auto] gap-3 items-end">
          <Field label={L('Niveau', 'Level')}>
            <select value={grade} onChange={(e) => setGrade(e.target.value)} className={inputCls}>{grades.map((g) => <option key={g}>{g}</option>)}</select>
          </Field>
          <Field label={L('Divisions, séparées par des virgules', 'Sections, comma separated')}>
            <input value={suffixes} onChange={(e) => setSuffixes(e.target.value)} placeholder="A, B, C" className={inputCls} />
          </Field>
          <button type="submit" disabled={creating} className="btn btn-primary"><Plus className="w-4 h-4" />{L('Créer', 'Create')}</button>
        </form>
      </Card>
      {classes.length === 0 ? (
        <Empty icon={<SchoolIcon className="w-6 h-6" />} title={L('Aucune classe', 'No class')} text={L('Choisissez un niveau ci-dessus pour créer la première.', 'Pick a level above.')} />
      ) : (
        <div className="grid lg:grid-cols-[20rem_1fr] gap-6 items-start">
          <Card title={`${L('Classes', 'Classes')} (${classes.length})`}>
            <ul className="space-y-1 max-h-[60vh] overflow-y-auto">
              {classes.map((c) => (
                <li key={c.id} className={`flex items-center rounded-lg ${c.id === selectedClassId ? 'bg-primary-50 ring-1 ring-primary-300' : 'hover:bg-slate-50'}`}>
                  <button type="button" onClick={() => onSelectClass(c.id)} className="flex-1 text-left px-3 py-2.5">
                    <span className="block text-sm font-bold text-slate-900">{c.name}</span>
                    <span className="text-xs text-slate-600">{countOf(c.id)} {L('élève(s)', 'student(s)')} · {c.teacherName || L('sans enseignant', 'no teacher')}</span>
                  </button>
                  {countOf(c.id) === 0 && (
                    <button type="button" aria-label={`${L('Supprimer', 'Delete')} ${c.name}`} className="p-2.5 text-slate-500 hover:text-red-700" onClick={() => window.confirm(L(`Supprimer la classe ${c.name} et ses matières ?`, `Delete ${c.name}?`)) && store.deleteClass(c, subjects.filter((s) => s.classId === c.id).map((s) => s.id))}>
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </Card>
          {current && (
            <Card title={`${current.name} · ${L('matières', 'subjects')} (${classSubjects.length})`} action={<button type="button" onClick={copyToLevel} className="btn btn-ghost !min-h-[38px] !px-3 text-xs">{L('Appliquer à tout le niveau', 'Apply to the level')}</button>}>
              <div className="grid sm:grid-cols-2 gap-3 mb-4">
                <Field label={L('Nom de la classe', 'Class name')}><Draft label={L('Nom de la classe', 'Class name')} value={current.name} onSave={(name) => name && store.saveClasses({ ...current, name })} /></Field>
                <Field label={L('Enseignant responsable', 'Class teacher')}><Draft label={L('Enseignant responsable', 'Class teacher')} value={current.teacherName} onSave={(teacherName) => store.saveClasses({ ...current, teacherName })} /></Field>
              </div>
              <Table head={<><th className={thCls}>{L('Matière', 'Subject')}</th><th className={thCls}>Coef.</th><th className={thCls}>{L('Barème', 'Scale')}</th><th className={thCls}>{L('Enseignant', 'Teacher')}</th><th className={thCls} /></>}>
                {classSubjects.map((s) => (
                  <tr key={s.id}>
                    <td className={`${tdCls} min-w-[11rem]`}><Draft label={L('Matière', 'Subject')} value={s.name} onSave={(name) => saveSubject({ ...s, name })} /></td>
                    <td className={tdCls}><Draft number label="Coefficient" className="!w-20 text-center" value={String(s.coefficient)} onSave={(v) => saveSubject({ ...s, coefficient: parse(v) })} /></td>
                    <td className={tdCls}>
                      <select aria-label={L('Barème', 'Scale')} value={isPrimaryClass(current) ? primarySubjectScale(current, s) : s.scale} onChange={(e) => saveSubject({ ...s, scale: Number(e.target.value), customScale: true })} className={`${inputCls} !min-h-[38px] !w-24`}>
                        {[...new Set([...scales, isPrimaryClass(current) ? primarySubjectScale(current, s) : s.scale])].sort((a, b) => a - b).map((v) => <option key={v} value={v}>/{v}</option>)}
                      </select>
                    </td>
                    <td className={`${tdCls} text-xs text-slate-600`}>{s.teacherName || '—'}</td>
                    <td className={tdCls}><button type="button" aria-label={`${L('Supprimer', 'Delete')} ${s.name}`} className="p-2 text-slate-500 hover:text-red-700" onClick={() => window.confirm(L(`Supprimer « ${s.name} » ? Ses notes ne compteront plus.`, `Delete ${s.name}?`)) && store.deleteSubject(s.id)}><Trash2 className="w-4 h-4" /></button></td>
                  </tr>
                ))}
              </Table>
              <form onSubmit={addSubjectOnce} className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-[1fr_6rem_6rem_auto] gap-2 items-end">
                <Field label={L('Nouvelle matière', 'New subject')} className="col-span-2 sm:col-span-1"><input required maxLength={100} value={newSubject.name} onChange={(e) => setNewSubject({ ...newSubject, name: e.target.value })} className={inputCls} /></Field>
                <Field label="Coef."><input required inputMode="decimal" value={newSubject.coefficient} onChange={(e) => setNewSubject({ ...newSubject, coefficient: e.target.value })} className={inputCls} /></Field>
                <Field label={L('Barème', 'Scale')}><input required inputMode="numeric" value={newSubject.scale} onChange={(e) => setNewSubject({ ...newSubject, scale: e.target.value })} className={inputCls} /></Field>
                <button type="submit" disabled={adding} className="btn btn-primary"><Plus className="w-4 h-4" />{L('Ajouter', 'Add')}</button>
              </form>
            </Card>
          )}
        </div>
      )}
    </div>
  );
};
