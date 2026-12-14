import { CreditCard, Download, Plus } from 'lucide-react';
import React, { useState } from 'react';
import { AppDataset } from '../data/defaultSeed';
import { getTranslations } from '../i18n';
import { studentMatchesQuery } from '../utils/studentSearch';
import { StudentSearchInput } from './StudentSearchInput';
import { FeeStatus, Language, PaymentMethod, TuitionFee } from '../types';
import { exportFeeReceiptPDF } from '../utils/exports';
import { sendBrowserPushNotification } from '../utils/pushNotifications';

interface FeesModuleViewProps {
  dataset: AppDataset;
  selectedClassId: string;
  onSelectClass: (id: string) => void;
  lang: Language;
  onUpsertFee: (fee: TuitionFee) => Promise<void>;
  onToast: (msg: string) => void;
}

export const FeesModuleView: React.FC<FeesModuleViewProps> = ({
  dataset,
  selectedClassId,
  onSelectClass,
  lang,
  onUpsertFee,
  onToast,
}) => {
  const t = getTranslations(lang);
  const classStudents = dataset.students.filter((s) => s.classId === selectedClassId);
  const classFees = dataset.fees.filter((f) => f.classId === selectedClassId);
  const schoolClass = dataset.classes.find((c) => c.id === selectedClassId);

  const [search, setSearch] = useState('');
  const matchingStudents = classStudents.filter((s) => studentMatchesQuery(s, search));
  const [studentId, setStudentId] = useState(classStudents[0]?.id || '');
  const effectiveStudentId = matchingStudents.some((s) => s.id === studentId)
    ? studentId
    : matchingStudents[0]?.id || '';
  const visibleFees = classFees.filter((f) => {
    const stu = dataset.students.find((s) => s.id === f.studentId);
    return stu ? studentMatchesQuery(stu, search) : !search.trim();
  });
  const [label, setLabel] = useState(lang === 'fr' ? 'Scolarité Trimestre 2' : 'Term 2 Tuition');
  const [amountDue, setAmountDue] = useState('150000');
  const [amountPaid, setAmountPaid] = useState('150000');
  const [method, setMethod] = useState<PaymentMethod>('mobile_money');

  const handleCreateFee = async (e: React.FormEvent) => {
    e.preventDefault();
    const stu = classStudents.find((s) => s.id === effectiveStudentId);
    if (!stu) return;
    const due = Math.max(0, Number(amountDue) || 0);
    const paid = Math.max(0, Math.min(due, Number(amountPaid) || 0));
    const status: FeeStatus = paid >= due ? 'paid' : paid > 0 ? 'partial' : 'pending';
    const receipt = paid > 0 ? `REC-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}` : '';

    await onUpsertFee({
      id: `fee-${Date.now()}`,
      ownerId: dataset.school.ownerId,
      schoolId: dataset.school.id,
      classId: selectedClassId,
      studentId: stu.id,
      parentEmail: stu.parentEmail,
      label: label.trim() || 'Scolarité',
      amountDue: due,
      amountPaid: paid,
      currency: dataset.school.currency,
      method,
      status,
      paidAt: paid > 0 ? new Date().toISOString().slice(0, 10) : '',
      receiptNumber: receipt,
    });
    onToast(t.common.savedToast);
  };

  const handlePayBalance = async (fee: TuitionFee) => {
    const receipt = fee.receiptNumber || `REC-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`;
    await onUpsertFee({
      ...fee,
      amountPaid: fee.amountDue,
      status: 'paid',
      paidAt: new Date().toISOString().slice(0, 10),
      receiptNumber: receipt,
    });
    const stu = dataset.students.find((s) => s.id === fee.studentId);
    await sendBrowserPushNotification(
      lang === 'fr' ? 'Paiement de scolarité enregistré' : 'Tuition Payment Recorded',
      `${stu ? `${stu.firstName} ${stu.lastName}` : ''} — ${fee.amountDue.toLocaleString()} ${fee.currency}`
    );
    onToast(t.common.savedToast);
  };

  const totalDue = classFees.reduce((a, b) => a + b.amountDue, 0);
  const totalPaid = classFees.reduce((a, b) => a + b.amountPaid, 0);

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{t.fees.title}</h1>
          <p className="text-sm text-slate-600 mt-0.5">{t.fees.subtitle}</p>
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

          <div className="px-4 py-2 rounded-lg bg-slate-100 text-xs font-mono-num text-slate-800">
            {totalPaid.toLocaleString()} / {totalDue.toLocaleString()} {dataset.school.currency}
          </div>
        </div>
      </div>

      {/* Add Tuition Invoice / Payment Form */}
      <form
        onSubmit={handleCreateFee}
        className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
      >
        <label className="block">
          <span className="text-xs font-semibold text-slate-600">{t.grades.student}</span>
          <select
            value={effectiveStudentId}
            onChange={(e) => setStudentId(e.target.value)}
            className="mt-1 w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
          >
            {matchingStudents.map((s) => (
              <option key={s.id} value={s.id}>
                {s.lastName.toUpperCase()} {s.firstName} ({s.matricule})
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="text-xs font-semibold text-slate-600">{t.fees.feeLabel}</span>
          <input
            type="text"
            required
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            className="mt-1 w-full min-h-[44px] rounded-lg border border-slate-300 px-3 text-sm"
          />
        </label>

        <label className="block">
          <span className="text-xs font-semibold text-slate-600">{t.fees.amountDue}</span>
          <input
            type="number"
            min={0}
            required
            value={amountDue}
            onChange={(e) => setAmountDue(e.target.value)}
            className="mt-1 w-full min-h-[44px] rounded-lg border border-slate-300 px-3 text-sm font-mono-num"
          />
        </label>

        <label className="block">
          <span className="text-xs font-semibold text-slate-600">{t.fees.amountPaid}</span>
          <input
            type="number"
            min={0}
            required
            value={amountPaid}
            onChange={(e) => setAmountPaid(e.target.value)}
            className="mt-1 w-full min-h-[44px] rounded-lg border border-slate-300 px-3 text-sm font-mono-num"
          />
        </label>

        <label className="block">
          <span className="text-xs font-semibold text-slate-600">{t.fees.method}</span>
          <select
            value={method}
            onChange={(e) => setMethod(e.target.value as PaymentMethod)}
            className="mt-1 w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
          >
            <option value="mobile_money">{t.fees.methods.mobile_money}</option>
            <option value="cash">{t.fees.methods.cash}</option>
            <option value="card">{t.fees.methods.card}</option>
            <option value="bank_transfer">{t.fees.methods.bank_transfer}</option>
          </select>
        </label>

        <button
          type="submit"
          className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-accent-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-accent-400"
        >
          <Plus className="w-4 h-4" />
          {t.common.add}
        </button>
      </form>

      {/* Tuition Records Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">{t.grades.student}</th>
                <th className="py-3 px-3">{t.fees.feeLabel}</th>
                <th className="py-3 px-3 text-right">{t.fees.amountDue}</th>
                <th className="py-3 px-3 text-right">{t.fees.amountPaid}</th>
                <th className="py-3 px-3 text-right">{t.fees.balance}</th>
                <th className="py-3 px-3">{t.fees.method}</th>
                <th className="py-3 px-3">{t.fees.status}</th>
                <th className="py-3 px-4 text-right">{t.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {visibleFees.map((fee) => {
                const stu = dataset.students.find((s) => s.id === fee.studentId);
                const balance = Math.max(0, fee.amountDue - fee.amountPaid);
                const fullName = stu ? `${stu.lastName.toUpperCase()} ${stu.firstName}` : fee.studentId;
                return (
                  <tr key={fee.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <span className="block font-semibold text-slate-900">{fullName}</span>
                      {stu && <span className="block text-xs font-mono-num text-slate-500">{stu.matricule}</span>}
                    </td>
                    <td className="py-3 px-3 text-slate-700">{fee.label}</td>
                    <td className="py-3 px-3 text-right font-mono-num">
                      {fee.amountDue.toLocaleString()} {fee.currency}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num font-semibold text-primary-700">
                      {fee.amountPaid.toLocaleString()} {fee.currency}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num font-semibold text-slate-900">
                      {balance.toLocaleString()} {fee.currency}
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-600">{t.fees.methods[fee.method]}</td>
                    <td className="py-3 px-3 text-xs font-bold">
                      <span
                        className={
                          fee.status === 'paid'
                            ? 'text-primary-700'
                            : fee.status === 'partial'
                            ? 'text-amber-700'
                            : 'text-red-600'
                        }
                      >
                        {t.fees[fee.status]}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        {fee.status !== 'paid' && (
                          <button
                            type="button"
                            onClick={() => handlePayBalance(fee)}
                            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-700 whitespace-nowrap"
                          >
                            <CreditCard className="w-3.5 h-3.5" />
                            {t.fees.payNow}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            exportFeeReceiptPDF(
                              dataset.school,
                              schoolClass,
                              fullName,
                              stu?.matricule || '',
                              fee,
                              lang
                            )
                          }
                          className="min-h-[38px] inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                        >
                          <Download className="w-3.5 h-3.5" />
                          {t.fees.receipt}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
