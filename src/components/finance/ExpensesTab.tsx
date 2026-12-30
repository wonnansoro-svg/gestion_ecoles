import { Ban, Download, FileSpreadsheet, Plus, Printer } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import type { SchoolStore } from '../../hooks/useSchoolStore';
import { getTranslations } from '../../i18n';
import { Expense, Language, PaymentMethod } from '../../types';
import { cashFlow, EXPENSE_CATEGORIES, expenseCategoryLabel, formatMoney, localIsoDate, matchExpenseCategory, newReceiptNumber, PAYMENT_METHODS } from '../../utils/finance';
import { newId, pick } from '../../utils/roles';
import { formatBirthDate } from '../../utils/studentSearch';
import { downloadVoucher, exportExpensesExcel, printExpenses, printVoucher } from '../../utils/vouchers';
import { accountBalances, accountLabel, accountOf } from '../../utils/treasury';
import { Badge, BarList, Card, Field, inputCls, Modal, StatTile, Table, tdCls, thCls } from '../ui';

interface Props {
  store: SchoolStore;
  lang: Language;
  canWrite: boolean;
  user: { uid: string; name: string };
  onToast: (m: string) => void;
}

const NEW_CATEGORY = '__new';
const customCategories = (expenses: Expense[]) =>
  [...new Set(expenses.map((e) => e.category))].filter((c) => !EXPENSE_CATEGORIES.some((x) => x.id === c)).sort((a, b) => a.localeCompare(b, 'fr'));

const CategoryOptions: React.FC<{ custom: string[]; lang: Language }> = ({ custom, lang }) => (
  <>
    {EXPENSE_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c[lang]}</option>)}
    {custom.map((c) => <option key={c} value={c}>{c}</option>)}
  </>
);

const ExpenseForm: React.FC<Props & { onClose: () => void }> = ({ store, lang, user, onToast, onClose }) => {
  const L = pick(lang);
  const t = getTranslations(lang);
  const { school, expenses } = store.dataset;
  const balances = useMemo(() => accountBalances(store.dataset), [store.dataset]);
  const custom = customCategories(expenses);
  const [f, setF] = useState({ category: '', newCategory: '', label: '', payee: '', amount: '', method: 'cash' as PaymentMethod, reference: '', documentNumber: '', paidAt: localIsoDate() });
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const amount = Math.round(Number(f.amount) || 0);
  const category = f.category === NEW_CATEGORY ? matchExpenseCategory(f.newCategory, custom) : f.category;
  const source = balances.find((b) => b.account === accountOf(f.method))!;
  const short = source.balance !== null && amount > source.balance;
  const payees = [...new Set(expenses.map((e) => e.payee))].slice(0, 100);
  const ready = amount > 0 && !!category && !!f.label.trim() && !!f.payee.trim();
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready || busy) return;
    const print = ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value === 'print';
    setBusy(true);
    const expense: Expense = {
      id: newId('exp'), ownerId: school.ownerId, schoolId: school.id, category, label: f.label.trim(), payee: f.payee.trim(), amount, currency: school.currency,
      method: f.method, reference: f.reference.trim(), documentNumber: f.documentNumber.trim(), paidAt: f.paidAt,
      voucherNumber: newReceiptNumber(f.paidAt, newId('v').slice(-5), 'DEP'), recordedBy: user.uid, recordedByName: user.name, status: 'valid', createdAtIso: new Date().toISOString(),
    };
    const ok = await store.addExpense(expense);
    setBusy(false);
    if (!ok) return;
    onToast(L(`Dépense enregistrée · bon ${expense.voucherNumber}`, `Saved · voucher ${expense.voucherNumber}`));
    if (print) printVoucher(school, expense);
    onClose();
  };
  return (
    <Modal wide title={L('Nouvelle dépense', 'New expense')} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label={L('Catégorie *', 'Category *')}>
            <select required autoFocus value={f.category} onChange={(e) => set({ category: e.target.value })} className={inputCls}>
              <option value="">{L('Choisir…', 'Choose…')}</option>
              <CategoryOptions custom={custom} lang={lang} />
              <option value={NEW_CATEGORY}>{L('+ Nouvelle catégorie…', '+ New category…')}</option>
            </select>
          </Field>
          {f.category === NEW_CATEGORY && <Field label={L('Nom de la catégorie *', 'Category name *')}><input required maxLength={60} value={f.newCategory} onChange={(e) => set({ newCategory: e.target.value })} className={inputCls} /></Field>}
          <Field label={`${L('Montant', 'Amount')} (${school.currency}) *`}><input required type="number" min={1} max={1000000000} step={1} value={f.amount} onChange={(e) => set({ amount: e.target.value })} className={inputCls} /></Field>
          <Field label={L('Motif *', 'Purpose *')}><input required maxLength={160} value={f.label} onChange={(e) => set({ label: e.target.value })} placeholder={L('Achat de craies, facture CIE…', 'Chalk, electricity bill…')} className={inputCls} /></Field>
          <Field label={L('Payé à *', 'Paid to *')}><input required maxLength={120} list="expense-payees" value={f.payee} onChange={(e) => set({ payee: e.target.value })} placeholder={L('Fournisseur ou personne', 'Supplier or person')} className={inputCls} /></Field>
          <datalist id="expense-payees">{payees.map((p) => <option key={p} value={p} />)}</datalist>
          <Field label="Date *"><input required type="date" max={localIsoDate()} value={f.paidAt} onChange={(e) => set({ paidAt: e.target.value })} className={inputCls} /></Field>
          <Field label={L('Mode de paiement', 'Method')} hint={source.balance === null ? undefined : `${accountLabel(source.account, lang)} : ${formatMoney(source.balance, school.currency)}`}><select value={f.method} onChange={(e) => set({ method: e.target.value as PaymentMethod })} className={inputCls}>{PAYMENT_METHODS.map((m) => <option key={m} value={m}>{t.fees.methods[m]}</option>)}</select></Field>
          <Field label={L('Pièce justificative', 'Supporting document')} hint={L('Numéro de la facture ou du reçu à conserver.', 'Number of the invoice or receipt to keep.')}><input maxLength={60} value={f.documentNumber} onChange={(e) => set({ documentNumber: e.target.value })} className={inputCls} /></Field>
          <Field label={L('Référence du paiement', 'Payment reference')} hint={L('N° de transaction, de chèque ou de virement.', 'Transaction, cheque or transfer number.')}><input maxLength={60} value={f.reference} onChange={(e) => set({ reference: e.target.value })} className={inputCls} /></Field>
        </div>
        {short && <p role="alert" className="text-sm font-semibold text-amber-800">{L('Ce montant dépasse le solde du compte. Vérifiez avant d’enregistrer.', 'This exceeds the balance. Check before saving.')}</p>}
        <p className="text-xs text-slate-600">{L('Une dépense enregistrée ne se modifie pas : en cas d’erreur, annulez-la avec un motif puis ressaisissez-la.', 'A saved expense cannot be edited: cancel it with a reason and enter it again.')}</p>
        <div className="flex flex-wrap gap-2">
          <button type="submit" value="save" disabled={!ready || busy} className="btn btn-primary flex-1">{L('Enregistrer', 'Save')}</button>
          <button type="submit" value="print" disabled={!ready || busy} className="btn btn-accent flex-1"><Printer className="w-4 h-4" />{L('Enregistrer et imprimer le bon', 'Save and print')}</button>
        </div>
      </form>
    </Modal>
  );
};

export const ExpensesTab: React.FC<Props> = (props) => {
  const { store, lang, canWrite, user, onToast } = props;
  const L = pick(lang);
  const t = getTranslations(lang);
  const { school, expenses } = store.dataset;
  const today = localIsoDate();
  const [from, setFrom] = useState(`${today.slice(0, 7)}-01`);
  const [to, setTo] = useState(today);
  const [category, setCategory] = useState('');
  const [method, setMethod] = useState('');
  const [adding, setAdding] = useState(false);
  const money = (n: number) => formatMoney(n, school.currency);
  const flow = cashFlow(store.dataset, from, to);
  const period = expenses.filter((e) => (!from || e.paidAt >= from) && (!to || e.paidAt <= to));
  const rows = period
    .filter((e) => (!category || e.category === category) && (!method || e.method === method))
    .sort((a, b) => b.paidAt.localeCompare(a.paidAt) || b.createdAtIso.localeCompare(a.createdAtIso));
  const valid = rows.filter((e) => e.status === 'valid');
  const listed = valid.reduce((a, e) => a + e.amount, 0);
  const byCategory = new Map<string, number>();
  period.filter((e) => e.status === 'valid').forEach((e) => byCategory.set(e.category, (byCategory.get(e.category) ?? 0) + e.amount));
  const share = (v: number) => `${money(v)} · ${Math.round((v / flow.spent) * 100)} %`;
  const day = (d: string) => formatBirthDate(d, 'fr');
  const dates = from && to ? `du ${day(from)} au ${day(to)}` : from ? `depuis le ${day(from)}` : to ? `jusqu'au ${day(to)}` : '(toutes les dates)';
  const filters = [category && expenseCategoryLabel(category, 'fr'), method && getTranslations('fr').fees.methods[method as PaymentMethod]].filter(Boolean).join(', ');
  const title = `Journal des dépenses ${dates}${filters ? ` · ${filters}` : ''}`;

  const cancel = async (e: Expense) => {
    const reason = window.prompt(L(`Motif de l’annulation de ${formatMoney(e.amount, e.currency)} (${e.label}) :`, 'Reason for cancelling:'))?.trim();
    if (!reason) return;
    if (await store.cancelExpense(e.id, reason.slice(0, 200), user.name)) onToast(L('Dépense annulée', 'Expense cancelled'));
  };

  return (
    <>
      <Card>
        <div className="flex flex-wrap gap-3 items-end">
          <Field label={L('Du', 'From')}><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={inputCls} /></Field>
          <Field label={L('Au', 'To')}><input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={inputCls} /></Field>
          {canWrite && <button type="button" onClick={() => setAdding(true)} className="btn btn-accent sm:ml-auto"><Plus className="w-4 h-4" />{L('Nouvelle dépense', 'New expense')}</button>}
        </div>
      </Card>
      <div className="grid sm:grid-cols-3 gap-4">
        <StatTile label={L('Recettes de la période', 'Received')} value={money(flow.received)} detail={flow.other > 0 ? `${L('dont autres recettes', 'incl. other income')} : ${money(flow.other)}` : undefined} />
        <StatTile label={L('Dépenses de la période', 'Spent')} value={money(flow.spent)} />
        <StatTile label={L('Recettes moins dépenses', 'Received minus spent')} value={<span className={flow.result < 0 ? 'text-red-700' : ''}>{money(flow.result)}</span>} detail={L('Le solde réel se trouve dans « Caisse et banque »', 'See Cash and bank for the actual balance')} />
      </div>
      <Card title={L('Par catégorie', 'By category')}>
        <BarList empty={L('Aucune dépense sur la période.', 'No expense on this period.')} items={[...byCategory].sort((a, b) => b[1] - a[1]).map(([c, v]) => ({ label: expenseCategoryLabel(c, lang), value: v, display: share(v) }))} />
      </Card>
      <Card
        title={L('Dépenses', 'Expenses')}
        hint={`${valid.length} ${L('dépense(s)', 'expense(s)')} · ${money(listed)}`}
        action={
          <div className="flex flex-wrap gap-2">
            <select aria-label={L('Catégorie', 'Category')} value={category} onChange={(e) => setCategory(e.target.value)} className={`${inputCls} !w-auto`}><option value="">{L('Toutes les catégories', 'All categories')}</option><CategoryOptions custom={customCategories(expenses)} lang={lang} /></select>
            <select aria-label={L('Mode', 'Method')} value={method} onChange={(e) => setMethod(e.target.value)} className={`${inputCls} !w-auto`}><option value="">{L('Tous les modes', 'All methods')}</option>{PAYMENT_METHODS.map((m) => <option key={m} value={m}>{t.fees.methods[m]}</option>)}</select>
            <button type="button" disabled={rows.length === 0} onClick={() => printExpenses(school, rows, title)} className="btn btn-primary"><Printer className="w-4 h-4" />{L('Imprimer', 'Print')}</button>
            <button type="button" disabled={rows.length === 0} onClick={() => exportExpensesExcel(school, rows, title)} className="btn btn-ghost"><FileSpreadsheet className="w-4 h-4" />Excel</button>
          </div>
        }
      >
        {rows.length === 0 ? <p className="text-sm text-slate-500">{L('Aucune dépense à afficher.', 'No expense to show.')}</p> : (
          <Table head={<><th className={thCls}>Date</th><th className={thCls}>{L('Bon', 'Voucher')}</th><th className={thCls}>{L('Motif', 'Purpose')}</th><th className={thCls}>{L('Payé à', 'Paid to')}</th><th className={thCls}>{L('Mode', 'Method')}</th><th className={thCls}>{L('Pièce', 'Document')}</th><th className={`${thCls} text-right`}>{L('Montant', 'Amount')}</th><th className={thCls} /></>}>
            {rows.slice(0, 300).map((e) => {
              const off = e.status === 'cancelled';
              return (
                <tr key={e.id} className={off ? 'text-slate-500' : ''}>
                  <td className={`${tdCls} whitespace-nowrap`}>{formatBirthDate(e.paidAt, lang)}</td>
                  <td className={`${tdCls} text-xs font-mono-num whitespace-nowrap`}>{e.voucherNumber}</td>
                  <td className={tdCls}><span className={`block font-semibold ${off ? '' : 'text-slate-900'}`}>{e.label}</span><span className="text-xs text-slate-500">{expenseCategoryLabel(e.category, lang)}</span>{off && <span className="block text-xs">{L('Annulé', 'Cancelled')} : {e.cancelReason} ({e.cancelledByName})</span>}</td>
                  <td className={tdCls}>{e.payee}</td>
                  <td className={`${tdCls} text-xs`}>{t.fees.methods[e.method]}{e.reference && <span className="block text-slate-500">{e.reference}</span>}</td>
                  <td className={`${tdCls} text-xs`}>{e.documentNumber || <Badge tone="warn">{L('Manquante', 'Missing')}</Badge>}</td>
                  <td className={`${tdCls} text-right font-semibold tabular-nums whitespace-nowrap ${off ? 'line-through' : 'text-slate-900'}`}>{formatMoney(e.amount, e.currency)}</td>
                  <td className={`${tdCls} text-right whitespace-nowrap`}>
                    <button type="button" title={L('Imprimer le bon', 'Print')} aria-label={`${L('Imprimer le bon', 'Print')} ${e.voucherNumber}`} onClick={() => printVoucher(school, e)} className="p-2 text-slate-600 hover:text-primary-700"><Printer className="w-4 h-4" /></button>
                    <button type="button" title={L('Télécharger', 'Download')} aria-label={`${L('Télécharger', 'Download')} ${e.voucherNumber}`} onClick={() => downloadVoucher(school, e)} className="p-2 text-slate-600 hover:text-primary-700"><Download className="w-4 h-4" /></button>
                    {canWrite && !off && <button type="button" title={L('Annuler', 'Cancel')} aria-label={`${L('Annuler', 'Cancel')} ${e.voucherNumber}`} onClick={() => cancel(e)} className="p-2 text-slate-600 hover:text-red-700"><Ban className="w-4 h-4" /></button>}
                  </td>
                </tr>
              );
            })}
          </Table>
        )}
        {rows.length > 300 && <p className="mt-3 text-xs text-slate-500">{L('300 dernières affichées. L’impression et Excel contiennent tout.', 'Last 300 shown; print and Excel contain all.')}</p>}
      </Card>
      {adding && <ExpenseForm {...props} onClose={() => setAdding(false)} />}
    </>
  );
};
