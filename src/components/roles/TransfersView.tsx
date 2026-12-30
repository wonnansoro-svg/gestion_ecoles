import { ArrowLeftRight, ArrowRight } from 'lucide-react';
import React, { useState } from 'react';
import type { SchoolStore } from '../../hooks/useSchoolStore';
import { Language } from '../../types';
import { localIsoDate } from '../../utils/finance';
import { pick, studentName } from '../../utils/roles';
import { formatBirthDate } from '../../utils/studentSearch';
import { planTransfer } from '../../utils/transfer';
import { Card, Field, inputCls, PageHeader, Table, tdCls, thCls, useOnce } from '../ui';

export const TransfersView: React.FC<{ store: SchoolStore; lang: Language; userName: string; onToast: (m: string) => void }> = ({ store, lang, userName, onToast }) => {
  const L = pick(lang);
  const { classes, students, subjects, grades, transfers } = store.dataset;
  const [mode, setMode] = useState<'move' | 'swap'>('move');
  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const [aId, setAId] = useState('');
  const [bId, setBId] = useState('');
  const [reason, setReason] = useState('');
  const list = (id: string) => students.filter((s) => s.classId === id).sort((x, y) => studentName(x).localeCompare(studentName(y), 'fr'));
  const from = classes.find((c) => c.id === fromId);
  const to = classes.find((c) => c.id === toId);
  const a = students.find((s) => s.id === aId && s.classId === fromId);
  const b = students.find((s) => s.id === bId && s.classId === toId);
  const info = { date: localIsoDate(), reason: reason.trim(), byName: userName };
  const plans = from && to && from.id !== to.id && a && (mode === 'move' || b)
    ? [planTransfer(a, from, to, subjects, grades, info), ...(mode === 'swap' && b ? [planTransfer(b, to, from, subjects, grades, info)] : [])]
    : [];

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (plans.length === 0) return;
    if (await store.transferStudents(plans.map((p) => p.student), plans.flatMap((p) => p.grades), plans.map((p) => p.transfer))) {
      onToast(mode === 'swap' ? L('Permutation effectuée', 'Swap done') : L('Élève changé de classe', 'Student moved'));
      setAId(''); setBId(''); setReason('');
    }
  };
  const [submitOnce, saving] = useOnce(submit);
  const classField = (label: string, value: string, onChange: (v: string) => void, not: string) => (
    <Field label={label}>
      <select required value={value} onChange={(e) => onChange(e.target.value)} className={inputCls}>
        <option value="">{L('Choisir…', 'Pick…')}</option>
        {classes.filter((c) => c.id !== not).map((c) => <option key={c.id} value={c.id}>{c.name} ({list(c.id).length})</option>)}
      </select>
    </Field>
  );
  const studentField = (label: string, classId: string, value: string, onChange: (v: string) => void) => (
    <Field label={label}>
      <select required disabled={!classId} value={value} onChange={(e) => onChange(e.target.value)} className={inputCls}>
        <option value="">{L('Choisir…', 'Pick…')}</option>
        {list(classId).map((s) => <option key={s.id} value={s.id}>{studentName(s)}</option>)}
      </select>
    </Field>
  );
  return (
    <div className="space-y-6">
      <PageHeader title={L('Permutations', 'Transfers')} subtitle={L('Changez un élève de classe ou échangez deux élèves. Leurs notes les suivent.', 'Move or swap students; grades follow.')} />
      <Card>
        <form onSubmit={submitOnce} className="space-y-4">
          <div className="inline-flex p-1 bg-slate-100 rounded-lg" role="group">
            {([['move', L('Changer de classe', 'Move'), ArrowRight], ['swap', L('Permuter deux élèves', 'Swap'), ArrowLeftRight]] as const).map(([id, label, Icon]) => (
              <button key={id} type="button" aria-pressed={mode === id} onClick={() => setMode(id)} className={`min-h-[40px] px-4 inline-flex items-center gap-2 rounded-md text-sm font-semibold ${mode === id ? 'bg-white shadow-sm text-primary-800' : 'text-slate-600'}`}><Icon className="w-4 h-4" />{label}</button>
            ))}
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            {classField(L('Classe actuelle', 'Current class'), fromId, (v) => { setFromId(v); setAId(''); }, toId)}
            {classField(L('Nouvelle classe', 'New class'), toId, (v) => { setToId(v); setBId(''); }, fromId)}
            {studentField(L('Élève', 'Student'), fromId, aId, setAId)}
            {mode === 'swap' && studentField(L('Échangé avec', 'Swapped with'), toId, bId, setBId)}
            <Field label={L('Motif', 'Reason')} className="sm:col-span-2"><input maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} className={inputCls} /></Field>
          </div>
          {plans.map((p) => (
            <p key={p.transfer.studentId} className="text-sm text-slate-700 bg-slate-50 rounded-lg p-3">
              <strong>{p.transfer.studentName}</strong> : {p.transfer.fromClassName} → {p.transfer.toClassName} · {p.grades.length} {L('note(s) transférée(s)', 'grade(s) moved')}
              {p.lostSubjects.length > 0 && <span className="block text-amber-800">{L('Matières absentes de la nouvelle classe, notes non reprises', 'Subjects missing in the new class')} : {p.lostSubjects.join(', ')}</span>}
            </p>
          ))}
          <button type="submit" disabled={saving || plans.length === 0} className="btn btn-primary">{L('Valider', 'Confirm')}</button>
        </form>
      </Card>
      <Card title={L('Historique', 'History')}>
        {transfers.length === 0 ? <p className="text-sm text-slate-500">{L('Aucune permutation enregistrée.', 'None yet.')}</p> : (
          <Table head={<><th className={thCls}>Date</th><th className={thCls}>{L('Élève', 'Student')}</th><th className={thCls}>{L('Mouvement', 'Move')}</th><th className={thCls}>{L('Motif', 'Reason')}</th><th className={thCls}>{L('Par', 'By')}</th></>}>
            {transfers.map((t) => (
              <tr key={t.id}><td className={tdCls}>{formatBirthDate(t.date, lang)}</td><td className={`${tdCls} font-semibold`}>{t.studentName}</td><td className={tdCls}>{t.fromClassName} → {t.toClassName}</td><td className={tdCls}>{t.reason || '—'}</td><td className={tdCls}>{t.byName}</td></tr>
            ))}
          </Table>
        )}
      </Card>
    </div>
  );
};
