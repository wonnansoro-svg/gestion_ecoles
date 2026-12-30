import { Ban, Download, FileSpreadsheet, Pencil, Plus, Printer, Wallet } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import type { SchoolStore } from '../../hooks/useSchoolStore';
import { getTranslations } from '../../i18n';
import { FeeCategory, FeeType, Installment, Language, Payment, PaymentMethod, Student } from '../../types';
import { AccountLine, categoryLabel, closedYearOf, renewFeeTypes, schoolAccounts, FEE_CATEGORIES, formatMoney, localIsoDate, newReceiptNumber, PAYMENT_METHODS, StudentAccount, totalAccounts } from '../../utils/finance';
import { downloadReceipt, exportJournalExcel, printJournal, printReceipt, ReceiptContext } from '../../utils/receipts';
import { newId, pick, studentName } from '../../utils/roles';
import { formatBirthDate, studentMatchesQuery } from '../../utils/studentSearch';
import { StudentSearchInput } from '../StudentSearchInput';
import { ExpensesTab } from './ExpensesTab';
import { TreasuryTab } from './TreasuryTab';
import { Badge, BarList, Card, ClassSelect, Empty, Field, inputCls, Modal, PageHeader, StatTile, Table, Tabs, tdCls, thCls, useOnce } from '../ui';

type Tab = 'cash' | 'accounts' | 'journal' | 'lines' | 'expenses' | 'treasury';
interface Ctx {
  store: SchoolStore;
  lang: Language;
  canWrite: boolean;
  user: { uid: string; name: string };
  onToast: (m: string) => void;
  accounts: Map<string, StudentAccount>;
}

/** Everything a receipt needs, from any of its payments. */
function receiptOf(store: SchoolStore, accounts: Map<string, StudentAccount>, payment: Payment): ReceiptContext {
  const { school, classes, payments, students } = store.dataset;
  const student = students.find((s) => s.id === payment.studentId) ?? store.archivedStudents.find((s) => s.id === payment.studentId);
  return {
    school, student,
    className: [...classes, ...store.past.classes].find((c) => c.id === payment.classId)?.name ?? '—',
    payments: payments.filter((p) => p.receiptNumber === payment.receiptNumber && p.studentId === payment.studentId && p.status === payment.status),
    balance: accounts.get(payment.studentId)?.balance ?? 0,
  };
}

const PaymentTable: React.FC<Ctx & { rows: Payment[]; showStudent?: boolean }> = ({ store, lang, canWrite, user, onToast, accounts, rows, showStudent }) => {
  const L = pick(lang);
  const t = getTranslations(lang);
  const { students, classes } = store.dataset;
  const cancel = async (p: Payment) => {
    const reason = window.prompt(L(`Motif de l’annulation de ${formatMoney(p.amount, p.currency)} (${p.label}) :`, 'Reason for cancelling:'))?.trim();
    if (!reason) return;
    if (await store.cancelPayment(p.id, reason.slice(0, 200), user.name)) onToast(L('Paiement annulé', 'Payment cancelled'));
  };
  if (rows.length === 0) return <p className="text-sm text-slate-500">{L('Aucun paiement.', 'No payment.')}</p>;
  return (
    <Table head={<><th className={thCls}>Date</th><th className={thCls}>{L('Reçu', 'Receipt')}</th>{showStudent && <th className={thCls}>{L('Élève', 'Student')}</th>}<th className={thCls}>{L('Libellé', 'Label')}</th><th className={thCls}>{L('Mode', 'Method')}</th><th className={`${thCls} text-right`}>{L('Montant', 'Amount')}</th><th className={thCls} /></>}>
      {rows.slice(0, 300).map((p) => {
        const s = students.find((x) => x.id === p.studentId) ?? store.archivedStudents.find((x) => x.id === p.studentId);
        const off = p.status === 'cancelled';
        return (
          <tr key={p.id} className={off ? 'text-slate-500' : ''}>
            <td className={`${tdCls} whitespace-nowrap`}>{formatBirthDate(p.paidAt, lang)}</td>
            <td className={`${tdCls} text-xs font-mono-num whitespace-nowrap`}>{p.receiptNumber}</td>
            {showStudent && <td className={tdCls}><span className="block font-semibold text-slate-900">{studentName(s)}</span><span className="text-xs text-slate-500">{classes.find((c) => c.id === p.classId)?.name}</span></td>}
            <td className={tdCls}>{p.label}{off && <span className="block text-xs">{L('Annulé', 'Cancelled')} : {p.cancelReason} ({p.cancelledByName})</span>}</td>
            <td className={`${tdCls} text-xs`}>{t.fees.methods[p.method]}{p.reference && <span className="block text-slate-500">{p.reference}</span>}</td>
            <td className={`${tdCls} text-right font-semibold tabular-nums whitespace-nowrap ${off ? 'line-through' : 'text-slate-900'}`}>{formatMoney(p.amount, p.currency)}</td>
            <td className={`${tdCls} text-right whitespace-nowrap`}>
              <button type="button" title={L('Imprimer le reçu', 'Print')} aria-label={`${L('Imprimer le reçu', 'Print')} ${p.receiptNumber}`} onClick={() => printReceipt(receiptOf(store, accounts, p))} className="p-2 text-slate-600 hover:text-primary-700"><Printer className="w-4 h-4" /></button>
              <button type="button" title={L('Télécharger', 'Download')} aria-label={`${L('Télécharger', 'Download')} ${p.receiptNumber}`} onClick={() => downloadReceipt(receiptOf(store, accounts, p))} className="p-2 text-slate-600 hover:text-primary-700"><Download className="w-4 h-4" /></button>
              {canWrite && !off && <button type="button" title={L('Annuler', 'Cancel')} aria-label={`${L('Annuler', 'Cancel')} ${p.receiptNumber}`} onClick={() => cancel(p)} className="p-2 text-slate-600 hover:text-red-700"><Ban className="w-4 h-4" /></button>}
            </td>
          </tr>
        );
      })}
    </Table>
  );
};

const AdjustModal: React.FC<Ctx & { student: Student; onClose: () => void }> = ({ store, lang, onToast, accounts, student, onClose }) => {
  const L = pick(lang);
  const { school, feeTypes, feeAdjustments } = store.dataset;
  // On a closed year, only a debt still open can be reduced.
  const available = feeTypes.filter((f) => closedYearOf(school, f.id) ? accounts.get(student.id)?.lines.some((l) => l.id === f.id) : !f.archived && !student.archived && (f.classIds.length === 0 || f.classIds.includes(student.classId)));
  const [feeId, setFeeId] = useState(available[0]?.id ?? '');
  const fee = available.find((f) => f.id === feeId);
  const existing = feeAdjustments.find((a) => a.studentId === student.id && a.feeTypeId === feeId);
  const [amount, setAmount] = useState<string | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const value = amount ?? String(existing?.amount ?? fee?.amount ?? 0);
  const text = reason ?? existing?.reason ?? '';
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fee || !(Number(value) >= 0)) return;
    if (await store.saveFeeAdjustment({ id: `${student.id}_${fee.id}`, ownerId: school.ownerId, schoolId: school.id, studentId: student.id, feeTypeId: fee.id, amount: Math.round(Number(value)), reason: text.trim() })) {
      onToast(L('Montant enregistré', 'Saved'));
      onClose();
    }
  };
  const [submitOnce, saving] = useOnce(submit);
  return (
    <Modal title={`${L('Montant particulier', 'Specific amount')} · ${studentName(student)}`} onClose={onClose}>
      <form onSubmit={submitOnce} className="space-y-3">
        <p className="text-sm text-slate-600">{L('Bourse, réduction, ou inscription à un service facultatif (cantine, transport…).', 'Scholarship, discount or optional service.')}</p>
        <Field label={L('Ligne', 'Line')}><select value={feeId} onChange={(e) => { setFeeId(e.target.value); setAmount(null); setReason(null); }} className={inputCls}>{available.map((f) => <option key={f.id} value={f.id}>{f.label} ({formatMoney(f.amount, school.currency)}){f.optional ? L(' · facultatif', ' · optional') : ''}</option>)}</select></Field>
        <Field label={L('Montant dû par cet élève', 'Amount due')}><input required type="number" min={0} value={value} onChange={(e) => setAmount(e.target.value)} className={inputCls} /></Field>
        <Field label={L('Motif *', 'Reason *')}><input required maxLength={200} value={text} onChange={(e) => setReason(e.target.value)} placeholder={L('Bourse, fratrie, inscrit à la cantine…', 'Scholarship…')} className={inputCls} /></Field>
        <div className="flex gap-2">
          {existing && <button type="button" className="btn btn-ghost" onClick={async () => { if (await store.deleteFeeAdjustment(existing.id)) onClose(); }}>{L('Revenir au tarif normal', 'Back to standard')}</button>}
          <button type="submit" disabled={saving || !fee} className="btn btn-primary flex-1">{L('Enregistrer', 'Save')}</button>
        </div>
      </form>
    </Modal>
  );
};

/** Payment desk for one student: several lines can be paid on one receipt. */
const CashDesk: React.FC<Ctx & { studentId: string; onSelect: (id: string) => void }> = (ctx) => {
  const { store, lang, canWrite, user, onToast, accounts, studentId, onSelect } = ctx;
  const L = pick(lang);
  const t = getTranslations(lang);
  const { school, classes, payments } = store.dataset;
  const [search, setSearch] = useState('');
  const [classId, setClassId] = useState('');
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [reference, setReference] = useState('');
  const [payer, setPayer] = useState('');
  const [date, setDate] = useState(localIsoDate());
  const [adjusting, setAdjusting] = useState(false);
  const [busy, setBusy] = useState(false);
  // The accounts also hold the former students who still owe money.
  const students = [...store.dataset.students, ...[...accounts.values()].map((a) => a.student).filter((s) => s.archived)];
  const nameOfClass = (s: Student) => (s.archived ? `${s.className ?? ''} · ${L('parti', 'left')}` : classes.find((c) => c.id === s.classId)?.name ?? '—');
  const found = students.filter((s) => (!classId || s.classId === classId) && studentMatchesQuery(s, search)).sort((a, b) => studentName(a).localeCompare(studentName(b), 'fr'));
  const student = students.find((s) => s.id === studentId);
  const account = student ? accounts.get(student.id) : undefined;
  const entries = (account?.lines ?? []).map((l) => ({ line: l, amount: Math.round(Number(amounts[l.id]) || 0) })).filter((e) => e.amount > 0);
  const total = entries.reduce((a, e) => a + e.amount, 0);
  const tooMuch = entries.find((e) => e.amount > e.line.balance);

  const choose = (id: string) => { onSelect(id); setAmounts({}); setPayer(''); setReference(''); };
  const pay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!student || !account || entries.length === 0 || tooMuch || busy) return;
    setBusy(true);
    const receiptNumber = newReceiptNumber(date, newId('r').slice(-5));
    const createdAtIso = new Date().toISOString();
    const list: Payment[] = entries.map(({ line, amount }) => ({
      id: newId('pay'), ownerId: school.ownerId, schoolId: school.id, classId: student.classId, studentId: student.id, feeTypeId: line.id, label: line.label, category: line.category, amount, currency: school.currency,
      method, reference: reference.trim(), paidAt: date, payerName: payer.trim(), receiptNumber, receivedBy: user.uid, receivedByName: user.name, status: 'valid', createdAtIso,
    }));
    const ok = await store.addPayments(...list);
    setBusy(false);
    if (!ok) return;
    setAmounts({});
    setReference('');
    onToast(L(`Paiement enregistré · reçu ${receiptNumber}`, `Saved · receipt ${receiptNumber}`));
    printReceipt({ school, student, className: nameOfClass(student), payments: list, balance: account.balance - total });
  };

  return (
    <div className="grid lg:grid-cols-[20rem_1fr] gap-6 items-start">
      <Card title={L('Élève', 'Student')}>
        <div className="space-y-3">
          <StudentSearchInput value={search} onChange={setSearch} placeholder={L('Nom ou matricule…', 'Name or ID…')} className="w-full" />
          <ClassSelect classes={classes} value={classId} all={L('Toutes les classes', 'All classes')} onChange={setClassId} />
          <ul className="max-h-[50vh] overflow-y-auto -mx-2">
            {found.slice(0, 100).map((s) => (
              <li key={s.id}><button type="button" onClick={() => choose(s.id)} className={`w-full text-left px-3 py-2 rounded-lg ${s.id === studentId ? 'bg-primary-50 ring-1 ring-primary-300' : 'hover:bg-slate-50'}`}>
                <span className="block text-sm font-semibold text-slate-900">{studentName(s)}</span>
                <span className="text-xs text-slate-600">{nameOfClass(s)} · {(accounts.get(s.id)?.balance ?? 0) > 0 ? `${L('reste', 'due')} ${formatMoney(accounts.get(s.id)!.balance, school.currency)}` : L('à jour', 'settled')}</span>
              </button></li>
            ))}
            {found.length === 0 && <li className="px-3 py-4 text-sm text-slate-500">{L('Aucun élève.', 'No student.')}</li>}
          </ul>
        </div>
      </Card>
      {!student || !account ? <Empty icon={<Wallet className="w-6 h-6" />} title={L('Choisissez un élève', 'Pick a student')} text={L('Son compte, ses paiements et l’encaissement s’affichent ici.', 'The account shows up here.')} /> : (
        <div className="space-y-6">
          <form onSubmit={pay}>
            <Card title={studentName(student)} hint={`${nameOfClass(student)} · ${student.matricule} · ${student.parentName}`} action={canWrite && <button type="button" onClick={() => setAdjusting(true)} className="btn btn-ghost !min-h-[38px] !px-3 text-xs">{L('Bourse / option', 'Discount / option')}</button>}>
              {account.lines.length === 0 ? <p className="text-sm text-slate-600">{L('Aucune ligne de recette ne concerne cet élève. Créez-en dans « Lignes de recettes ».', 'No revenue line applies.')}</p> : (
                <Table head={<><th className={thCls}>{L('Ligne', 'Line')}</th><th className={`${thCls} text-right`}>{L('Dû', 'Due')}</th><th className={`${thCls} text-right`}>{L('Payé', 'Paid')}</th><th className={`${thCls} text-right`}>{L('Reste', 'Left')}</th>{canWrite && <th className={thCls}>{L('Encaisser', 'Pay now')}</th>}</>}>
                  {account.lines.map((l: AccountLine) => (
                    <tr key={l.id}>
                      <td className={tdCls}><span className="font-semibold text-slate-900">{l.label}</span>{l.adjusted && <span className="block text-xs text-slate-500">{l.adjusted}</span>}{l.nextDue && <span className={`block text-xs ${l.overdue > 0 ? 'text-red-700 font-semibold' : 'text-slate-500'}`}>{l.overdue > 0 ? L('En retard depuis le', 'Overdue since') : L('Échéance', 'Due')} {formatBirthDate(l.nextDue.dueDate, lang)}</span>}</td>
                      <td className={`${tdCls} text-right tabular-nums whitespace-nowrap`}>{formatMoney(l.due, '')}</td>
                      <td className={`${tdCls} text-right tabular-nums whitespace-nowrap`}>{formatMoney(l.paid, '')}</td>
                      <td className={`${tdCls} text-right tabular-nums whitespace-nowrap font-bold text-slate-900`}>{formatMoney(l.balance, '')}</td>
                      {canWrite && <td className={tdCls}>{l.balance > 0 ? <span className="flex gap-1.5"><input type="number" min={0} max={l.balance} step={1} aria-label={`${L('Montant', 'Amount')} ${l.label}`} value={amounts[l.id] ?? ''} onChange={(e) => setAmounts({ ...amounts, [l.id]: e.target.value })} className={`${inputCls} !w-28 !min-h-[38px] text-right`} /><button type="button" onClick={() => setAmounts({ ...amounts, [l.id]: String(l.balance) })} className="px-2 text-xs font-semibold text-primary-700 hover:underline">{L('Tout', 'All')}</button></span> : <Badge tone="good">{L('Soldé', 'Settled')}</Badge>}</td>}
                    </tr>
                  ))}
                </Table>
              )}
              <p className="mt-4 text-sm text-slate-700">{L('Reste total', 'Total left')} : <strong>{formatMoney(account.balance, school.currency)}</strong>{account.overdue > 0 && <> · <span className="text-red-700 font-semibold">{L('en retard', 'overdue')} {formatMoney(account.overdue, school.currency)}</span></>}</p>
              {canWrite && account.balance > 0 && (
                <div className="mt-4 pt-4 border-t border-slate-100 grid sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
                  <Field label={L('Mode de paiement', 'Method')}><select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)} className={inputCls}>{PAYMENT_METHODS.map((m) => <option key={m} value={m}>{t.fees.methods[m]}</option>)}</select></Field>
                  <Field label={L('Référence', 'Reference')}><input maxLength={60} value={reference} onChange={(e) => setReference(e.target.value)} placeholder={L('N° de transaction', 'Transaction no.')} className={inputCls} /></Field>
                  <Field label={L('Versé par', 'Paid by')}><input maxLength={120} value={payer} onChange={(e) => setPayer(e.target.value)} placeholder={student.parentName} className={inputCls} /></Field>
                  <Field label="Date"><input required type="date" max={localIsoDate()} value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} /></Field>
                  {tooMuch && <p role="alert" className="sm:col-span-2 lg:col-span-4 text-sm font-semibold text-red-700">{L(`« ${tooMuch.line.label} » : le montant dépasse le reste à payer.`, 'Amount exceeds the balance.')}</p>}
                  <button type="submit" disabled={total === 0 || !!tooMuch || busy} className="btn btn-accent sm:col-span-2 lg:col-span-4"><Printer className="w-4 h-4" />{total > 0 ? L(`Encaisser ${formatMoney(total, school.currency)} et imprimer le reçu`, `Record ${formatMoney(total, school.currency)} and print`) : L('Saisissez un montant', 'Enter an amount')}</button>
                </div>
              )}
            </Card>
          </form>
          <Card title={L('Historique des paiements', 'Payment history')}><PaymentTable {...ctx} rows={payments.filter((p) => p.studentId === student.id)} /></Card>
          {adjusting && <AdjustModal {...ctx} student={student} onClose={() => setAdjusting(false)} />}
        </div>
      )}
    </div>
  );
};

const LineForm: React.FC<Ctx & { fee: FeeType | null; onClose: () => void }> = ({ store, lang, onToast, fee, onClose }) => {
  const L = pick(lang);
  const { school, classes } = store.dataset;
  const [f, setF] = useState({ label: fee?.label ?? '', category: (fee?.category ?? 'scolarite') as FeeCategory, amount: String(fee?.amount ?? ''), optional: fee?.optional ?? false });
  const [classIds, setClassIds] = useState(new Set(fee?.classIds ?? []));
  const [parts, setParts] = useState<Installment[]>(fee?.installments ?? []);
  const [error, setError] = useState('');
  const amount = Math.round(Number(f.amount) || 0);
  const planned = parts.reduce((a, i) => a + i.amount, 0);
  const patch = (i: number, p: Partial<Installment>) => setParts(parts.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (amount <= 0) return setError(L('Indiquez un montant supérieur à 0.', 'Enter an amount above 0.'));
    if (parts.length > 0 && planned !== amount) return setError(L(`Les versements totalisent ${formatMoney(planned, school.currency)} au lieu de ${formatMoney(amount, school.currency)}.`, 'Instalments do not add up.'));
    if (parts.some((p) => !p.dueDate)) return setError(L('Chaque versement a besoin d’une date limite.', 'Each instalment needs a date.'));
    if (await store.saveFeeTypes({ id: fee?.id ?? newId('fee'), ownerId: school.ownerId, schoolId: school.id, label: f.label.trim(), category: f.category, amount, optional: f.optional, classIds: [...classIds], installments: parts, academicYear: school.academicYear, archived: false })) {
      onToast(L('Ligne enregistrée', 'Saved'));
      onClose();
    }
  };
  const [submitOnce, saving] = useOnce(submit);
  return (
    <Modal wide title={fee ? fee.label : L('Nouvelle ligne de recette', 'New revenue line')} onClose={onClose}>
      <form onSubmit={submitOnce} className="space-y-4">
        <div className="grid sm:grid-cols-3 gap-3">
          <Field label={L('Libellé *', 'Label *')}><input required autoFocus maxLength={120} value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} placeholder={L('Scolarité 6e', 'Tuition')} className={inputCls} /></Field>
          <Field label={L('Catégorie', 'Category')}><select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value as FeeCategory })} className={inputCls}>{FEE_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c[lang]}</option>)}</select></Field>
          <Field label={`${L('Montant', 'Amount')} (${school.currency}) *`}><input required type="number" min={1} step={1} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} className={inputCls} /></Field>
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-800"><input type="checkbox" className="h-4 w-4 accent-primary-600" checked={f.optional} onChange={(e) => setF({ ...f, optional: e.target.checked })} />{L('Facultatif : dû seulement par les élèves inscrits (cantine, transport…)', 'Optional: due by registered students only')}</label>
        <fieldset>
          <legend className="text-xs font-semibold text-slate-700 mb-2">{L('Classes concernées (aucune case cochée = toutes)', 'Classes (none ticked = all)')}</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-2 max-h-32 overflow-y-auto">
            {classes.map((c) => <label key={c.id} className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-primary-600" checked={classIds.has(c.id)} onChange={() => setClassIds((x) => { const n = new Set(x); if (!n.delete(c.id)) n.add(c.id); return n; })} />{c.name}</label>)}
          </div>
        </fieldset>
        <fieldset className="space-y-2">
          <legend className="text-xs font-semibold text-slate-700 mb-1">{L('Échéancier (facultatif)', 'Instalments (optional)')}</legend>
          {parts.map((p, i) => (
            <div key={i} className="grid grid-cols-[1fr_7rem_9.5rem_auto] gap-2">
              <input aria-label={L('Versement', 'Instalment')} required maxLength={60} value={p.label} onChange={(e) => patch(i, { label: e.target.value })} className={inputCls} />
              <input aria-label={L('Montant', 'Amount')} type="number" min={0} value={p.amount} onChange={(e) => patch(i, { amount: Math.round(Number(e.target.value) || 0) })} className={inputCls} />
              <input aria-label={L('Date limite', 'Due date')} type="date" required value={p.dueDate} onChange={(e) => patch(i, { dueDate: e.target.value })} className={inputCls} />
              <button type="button" onClick={() => setParts(parts.filter((_, j) => j !== i))} className="px-2 text-sm text-red-700" aria-label={L('Supprimer', 'Delete')}>✕</button>
            </div>
          ))}
          <button type="button" onClick={() => setParts([...parts, { label: `${L('Versement', 'Instalment')} ${parts.length + 1}`, amount: Math.max(0, amount - planned), dueDate: '' }])} className="btn btn-ghost !min-h-[36px] !px-3 text-xs"><Plus className="w-3.5 h-3.5" />{L('Ajouter un versement', 'Add')}</button>
        </fieldset>
        {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
        <button type="submit" disabled={saving} className="btn btn-primary w-full">{L('Enregistrer', 'Save')}</button>
      </form>
    </Modal>
  );
};

export const FinanceView: React.FC<{ store: SchoolStore; lang: Language; canWrite: boolean; user: { uid: string; name: string }; onToast: (m: string) => void }> = (props) => {
  const { store, lang, canWrite, onToast } = props;
  const L = pick(lang);
  const t = getTranslations(lang);
  const { school, classes, students, payments, feeTypes } = store.dataset;
  // Until a tab is picked, follows the data: it may still be loading.
  const [picked, setTab] = useState<Tab | null>(null);
  const tab: Tab = picked ?? (canWrite ? (feeTypes.length === 0 && payments.length === 0 ? 'lines' : 'cash') : 'accounts');
  const [studentId, setStudentId] = useState('');
  const [editing, setEditing] = useState<FeeType | 'new' | null>(null);
  const [classId, setClassId] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'due' | 'late'>('all');
  const today = localIsoDate();
  const [from, setFrom] = useState(`${today.slice(0, 7)}-01`);
  const [to, setTo] = useState(today);
  const [method, setMethod] = useState('');
  const [feeTypeId, setFeeTypeId] = useState('');
  const accounts = useMemo(() => schoolAccounts(store.dataset, store.archivedStudents), [store.dataset, store.archivedStudents]);
  const classNameOf = (s: Student) => (s.archived ? `${s.className ?? ''} · ${L('parti', 'left')}` : classes.find((c) => c.id === s.classId)?.name);
  const renew = renewFeeTypes(store.dataset, store.past.classes, () => newId('fee'));
  const canRenew = canWrite && renew.lines.length > 0 && feeTypes.every((f) => closedYearOf(school, f.id));
  const renewLines = async () => {
    if (!(await store.saveFeeTypes(...renew.lines))) return;
    onToast(renew.skipped.length > 0 ? L(`Lignes reconduites, sauf ${renew.skipped.map((f) => f.label).join(', ')} : classes introuvables`, 'Lines renewed, some skipped') : L('Lignes reconduites : vérifiez les montants et les dates', 'Lines renewed: check amounts and dates'));
  };
  const ctx: Ctx = { ...props, accounts };

  const listed = [...accounts.values()]
    .filter((a) => (!classId || a.student.classId === classId) && studentMatchesQuery(a.student, search) && (filter === 'all' || (filter === 'due' ? a.balance > 0 : a.overdue > 0)))
    .sort((a, b) => studentName(a.student).localeCompare(studentName(b.student), 'fr'));
  const totals = totalAccounts(listed);
  const journal = payments
    .filter((p) => (!from || p.paidAt >= from) && (!to || p.paidAt <= to) && (!method || p.method === method) && (!feeTypeId || p.feeTypeId === feeTypeId) && (!classId || p.classId === classId))
    .sort((a, b) => b.paidAt.localeCompare(a.paidAt) || b.createdAtIso.localeCompare(a.createdAtIso));
  const valid = journal.filter((p) => p.status === 'valid');
  const sum = (list: Payment[]) => list.reduce((a, p) => a + p.amount, 0);
  const group = (key: (p: Payment) => string) => {
    const m = new Map<string, number>();
    valid.forEach((p) => m.set(key(p), (m.get(key(p)) ?? 0) + p.amount));
    return [...m].sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value, display: formatMoney(value, school.currency) }));
  };
  const rows = journal.map((p) => ({ payment: p, student: students.find((s) => s.id === p.studentId) ?? store.archivedStudents.find((s) => s.id === p.studentId), className: [...classes, ...store.past.classes].find((c) => c.id === p.classId)?.name ?? '—' }));
  const title = `Journal des paiements des élèves du ${formatBirthDate(from, 'fr')} au ${formatBirthDate(to, 'fr')}`;

  return (
    <div className="space-y-6">
      <PageHeader title={L('Recettes et dépenses', 'Revenue and expenses')} subtitle={canWrite ? L('Encaissements, comptes des élèves, reçus, dépenses et soldes.', 'Payments, accounts, receipts, expenses and balances.') : L('Consultation. Recettes et dépenses sont enregistrées par l’économat.', 'Read only.')} />
      <Tabs<Tab>
        value={tab}
        onChange={setTab}
        tabs={[...(canWrite ? [{ id: 'cash' as const, label: L('Encaisser', 'Payment desk') }] : []), { id: 'accounts', label: L('Suivi des comptes', 'Accounts') }, { id: 'journal', label: L('Historique des paiements', 'Payment history') }, { id: 'lines', label: L('Lignes de recettes', 'Revenue lines') }, { id: 'expenses', label: L('Dépenses', 'Expenses') }, { id: 'treasury', label: L('Caisse et banque', 'Cash and bank') }]}
      />
      {tab === 'cash' && <CashDesk {...ctx} studentId={studentId} onSelect={setStudentId} />}
      {tab === 'accounts' && (
        <>
          <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatTile label={L('Attendu', 'Expected')} value={formatMoney(totals.due, school.currency)} />
            <StatTile label={L('Encaissé', 'Collected')} value={formatMoney(totals.paid, school.currency)} detail={totals.due > 0 ? `${Math.round((totals.paid / totals.due) * 100)} %` : undefined} />
            <StatTile label={L('Reste à payer', 'Balance')} value={formatMoney(totals.balance, school.currency)} detail={totals.arrears > 0 ? `${L('dont années précédentes', 'incl. previous years')} : ${formatMoney(totals.arrears, school.currency)}` : undefined} />
            <StatTile label={L('En retard', 'Overdue')} value={formatMoney(totals.overdue, school.currency)} detail={`${totals.late} ${L('élève(s)', 'student(s)')}`} />
          </div>
          <Card
            action={<div className="flex flex-wrap gap-2 w-full"><StudentSearchInput value={search} onChange={setSearch} placeholder={L('Nom ou matricule…', 'Name or ID…')} /><ClassSelect classes={classes} value={classId} all={L('Toutes les classes', 'All classes')} onChange={setClassId} /><select aria-label={L('Situation', 'Status')} value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} className={`${inputCls} !w-auto`}><option value="all">{L('Tous', 'All')}</option><option value="due">{L('Reste à payer', 'With a balance')}</option><option value="late">{L('En retard', 'Overdue')}</option></select></div>}
          >
            <Table head={<><th className={thCls}>{L('Élève', 'Student')}</th><th className={thCls}>{L('Classe', 'Class')}</th><th className={`${thCls} text-right`}>{L('Dû', 'Due')}</th><th className={`${thCls} text-right`}>{L('Payé', 'Paid')}</th><th className={`${thCls} text-right`}>{L('Reste', 'Left')}</th><th className={thCls}>{L('Situation', 'Status')}</th></>}>
              {listed.slice(0, 500).map((a) => (
                <tr key={a.student.id} className="hover:bg-slate-50">
                  <td className={tdCls}>{canWrite ? <button type="button" onClick={() => { setStudentId(a.student.id); setTab('cash'); }} className="font-semibold text-primary-800 hover:underline text-left">{studentName(a.student)}</button> : <span className="font-semibold text-slate-900">{studentName(a.student)}</span>}</td>
                  <td className={tdCls}>{classNameOf(a.student)}</td>
                  <td className={`${tdCls} text-right tabular-nums`}>{formatMoney(a.due, '')}</td><td className={`${tdCls} text-right tabular-nums`}>{formatMoney(a.paid, '')}</td><td className={`${tdCls} text-right tabular-nums font-bold`}>{formatMoney(a.balance, '')}</td>
                  <td className={tdCls}>{a.lines.length === 0 ? <Badge>—</Badge> : a.balance === 0 ? <Badge tone="good">{L('Soldé', 'Settled')}</Badge> : a.overdue > 0 ? <Badge tone="bad">{L('En retard', 'Overdue')}</Badge> : <Badge tone="warn">{L('En cours', 'Ongoing')}</Badge>}</td>
                </tr>
              ))}
            </Table>
            {listed.length > 500 && <p className="mt-3 text-xs text-slate-500">{L('500 premiers élèves affichés : filtrez par classe.', 'First 500 shown.')}</p>}
          </Card>
        </>
      )}
      {tab === 'journal' && (
        <>
          <Card>
            <div className="flex flex-wrap gap-3 items-end">
              <Field label={L('Du', 'From')}><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={inputCls} /></Field>
              <Field label={L('Au', 'To')}><input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={inputCls} /></Field>
              <Field label={L('Mode', 'Method')}><select value={method} onChange={(e) => setMethod(e.target.value)} className={inputCls}><option value="">{L('Tous', 'All')}</option>{PAYMENT_METHODS.map((m) => <option key={m} value={m}>{t.fees.methods[m]}</option>)}</select></Field>
              <Field label={L('Ligne', 'Line')}><select value={feeTypeId} onChange={(e) => setFeeTypeId(e.target.value)} className={inputCls}><option value="">{L('Toutes', 'All')}</option>{feeTypes.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</select></Field>
              <Field label={L('Classe', 'Class')}><ClassSelect classes={classes} value={classId} all={L('Toutes', 'All')} onChange={setClassId} /></Field>
              <button type="button" disabled={rows.length === 0} onClick={() => printJournal(school, rows, title)} className="btn btn-primary"><Printer className="w-4 h-4" />{L('Imprimer', 'Print')}</button>
              <button type="button" disabled={rows.length === 0} onClick={() => exportJournalExcel(school, rows, title)} className="btn btn-ghost"><FileSpreadsheet className="w-4 h-4" />Excel</button>
            </div>
          </Card>
          <div className="grid lg:grid-cols-3 gap-6 items-start">
            <StatTile label={L('Total encaissé sur la période', 'Collected')} value={formatMoney(sum(valid), school.currency)} detail={`${valid.length} ${L('paiement(s)', 'payment(s)')}`} />
            <Card title={L('Par ligne', 'By line')}><BarList items={group((p) => p.label).slice(0, 8)} /></Card>
            <Card title={L('Par mode de paiement', 'By method')}><BarList items={group((p) => t.fees.methods[p.method])} /></Card>
          </div>
          <Card title={L('Paiements', 'Payments')}><PaymentTable {...ctx} rows={journal} showStudent />{journal.length > 300 && <p className="mt-3 text-xs text-slate-500">{L('300 derniers affichés. L’impression et Excel contiennent tout.', 'Last 300 shown; print and Excel contain all.')}</p>}</Card>
        </>
      )}
      {tab === 'lines' && (
        <Card title={L('Lignes de recettes', 'Revenue lines')} hint={L('Scolarité, inscription, cotisations, cantine… Chaque ligne s’ajoute au compte des élèves concernés.', 'Each line is added to the accounts of the students concerned.')} action={canWrite && <span className="flex flex-wrap gap-2">{canRenew && <button type="button" onClick={renewLines} className="btn btn-accent">{L('Reconduire les lignes de l’an dernier', 'Renew last year’s lines')}</button>}<button type="button" onClick={() => setEditing('new')} className="btn btn-primary"><Plus className="w-4 h-4" />{L('Nouvelle ligne', 'New line')}</button></span>}>
          {feeTypes.length === 0 ? <p className="text-sm text-slate-600">{L('Aucune ligne pour le moment.', 'No line yet.')}</p> : (
            <Table head={<><th className={thCls}>{L('Libellé', 'Label')}</th><th className={thCls}>{L('Catégorie', 'Category')}</th><th className={thCls}>Classes</th><th className={`${thCls} text-right`}>{L('Montant', 'Amount')}</th><th className={`${thCls} text-right`}>{L('Encaissé', 'Collected')}</th><th className={thCls} /></>}>
              {[...feeTypes].sort((a, b) => Number(!!closedYearOf(school, a.id)) - Number(!!closedYearOf(school, b.id)) || Number(!!a.archived) - Number(!!b.archived) || a.label.localeCompare(b.label, 'fr')).map((f) => (
                <tr key={f.id} className={f.archived || closedYearOf(school, f.id) ? 'text-slate-500' : ''}>
                  <td className={tdCls}><span className="font-semibold">{f.label}</span> {closedYearOf(school, f.id) && <Badge>{closedYearOf(school, f.id)}</Badge>} {f.optional && <Badge>{L('Facultatif', 'Optional')}</Badge>} {f.archived && <Badge>{L('Archivée', 'Archived')}</Badge>}{f.installments.length > 0 && <span className="block text-xs text-slate-500">{f.installments.length} {L('versement(s)', 'instalment(s)')}</span>}</td>
                  <td className={tdCls}>{categoryLabel(f.category, lang)}</td>
                  <td className={`${tdCls} text-xs max-w-[16rem]`}>{f.classIds.length === 0 ? L('Toutes', 'All') : f.classIds.map((id) => [...classes, ...store.past.classes].find((c) => c.id === id)?.name).filter(Boolean).join(', ')}</td>
                  <td className={`${tdCls} text-right tabular-nums whitespace-nowrap`}>{formatMoney(f.amount, school.currency)}</td>
                  <td className={`${tdCls} text-right tabular-nums whitespace-nowrap`}>{formatMoney(sum(payments.filter((p) => p.feeTypeId === f.id && p.status === 'valid')), school.currency)}</td>
                  <td className={`${tdCls} text-right whitespace-nowrap`}>{canWrite && !closedYearOf(school, f.id) && <><button type="button" aria-label={`${L('Modifier', 'Edit')} ${f.label}`} onClick={() => setEditing(f)} className="p-2 text-slate-600 hover:text-primary-700"><Pencil className="w-4 h-4" /></button><button type="button" onClick={() => store.saveFeeTypes({ ...f, archived: !f.archived })} className="text-xs font-semibold text-slate-600 hover:underline">{f.archived ? L('Réactiver', 'Restore') : L('Archiver', 'Archive')}</button></>}</td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      )}
      {tab === 'expenses' && <ExpensesTab {...props} />}
      {tab === 'treasury' && <TreasuryTab {...props} />}
      {editing && <LineForm {...ctx} fee={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
};
