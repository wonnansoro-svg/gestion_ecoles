import { ArrowLeftRight, Ban, FileSpreadsheet, Plus, Printer } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import type { SchoolStore } from '../../hooks/useSchoolStore';
import { Language, TreasuryAccount, TreasuryMovement } from '../../types';
import { formatMoney, localIsoDate, newReceiptNumber } from '../../utils/finance';
import { newId, pick, studentName } from '../../utils/roles';
import { formatBirthDate } from '../../utils/studentSearch';
import { AccountBalance, accountBalances, accountLabel, accountLedger, ACCOUNTS, INCOME_CATEGORIES, incomeLabel, LedgerLine } from '../../utils/treasury';
import { exportLedgerExcel, LedgerRow, printLedger } from '../../utils/vouchers';
import { Card, Field, inputCls, Modal, StatTile, Table, tdCls, thCls } from '../ui';

interface Props {
  store: SchoolStore;
  lang: Language;
  canWrite: boolean;
  user: { uid: string; name: string };
  onToast: (m: string) => void;
}

type Kind = TreasuryMovement['kind'];

const MovementForm: React.FC<Props & { kind: Kind; account: TreasuryAccount; balances: AccountBalance[]; onClose: () => void }> = ({ store, lang, user, onToast, kind, account, balances, onClose }) => {
  const L = pick(lang);
  const { school } = store.dataset;
  const [f, setF] = useState({ account, toAccount: (account === 'bank' ? 'cash' : 'bank') as TreasuryAccount, amount: '', category: 'subvention', label: '', payer: '', reference: '', paidAt: localIsoDate() });
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const amount = Math.round(Number(f.amount) || 0);
  const from = balances.find((b) => b.account === f.account)!;
  const same = kind === 'transfer' && f.account === f.toAccount;
  const short = kind === 'transfer' && from.balance !== null && amount > from.balance;
  const ready = f.amount !== '' && (kind === 'opening' ? amount >= 0 : amount > 0) && !same;
  const title = { opening: L('Montant de départ', 'Starting amount'), income: L('Autre recette', 'Other income'), transfer: L('Transfert entre comptes', 'Transfer between accounts') }[kind];
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    const ok = await store.addTreasuryMovement({
      id: newId('mvt'), ownerId: school.ownerId, schoolId: school.id, kind, account: f.account, toAccount: kind === 'transfer' ? f.toAccount : '',
      category: kind === 'income' ? f.category : '', label: f.label.trim() || (kind === 'income' ? incomeLabel(f.category, 'fr') : kind === 'opening' ? 'Montant de départ' : 'Transfert'),
      payer: kind === 'income' ? f.payer.trim() : '', reference: f.reference.trim(), amount, currency: school.currency, paidAt: f.paidAt,
      number: newReceiptNumber(f.paidAt, newId('m').slice(-5), 'MVT'), recordedBy: user.uid, recordedByName: user.name, status: 'valid', createdAtIso: new Date().toISOString(),
    });
    setBusy(false);
    if (!ok) return;
    onToast(L('Mouvement enregistré', 'Saved'));
    onClose();
  };
  const accountSelect = (key: 'account' | 'toAccount', label: string, hint?: string) => (
    <Field label={label} hint={hint}><select value={f[key]} onChange={(e) => set({ [key]: e.target.value as TreasuryAccount })} className={inputCls}>{ACCOUNTS.map((a) => <option key={a.id} value={a.id}>{a[lang]}</option>)}</select></Field>
  );
  return (
    <Modal title={kind === 'opening' ? `${title} · ${accountLabel(account, lang)}` : title} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        {kind === 'opening' && <p className="text-sm text-slate-600">{L('Comptez l’argent présent au début de cette journée, avant toute opération du jour. Les opérations plus anciennes ne seront pas ajoutées : ce montant les contient déjà.', 'Count the money present at the start of that day. Older entries are not added: this amount already contains them.')}</p>}
        {kind === 'transfer' && <p className="text-sm text-slate-600">{L('Dépôt en banque, retrait… L’argent change de compte : ce n’est ni une recette ni une dépense. Des frais éventuels s’enregistrent dans « Dépenses ».', 'Deposit, withdrawal… Neither income nor expense. Enter any fees under Expenses.')}</p>}
        {kind === 'income' && (
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label={L('Type', 'Type')}><select value={f.category} onChange={(e) => set({ category: e.target.value })} className={inputCls}>{INCOME_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c[lang]}</option>)}</select></Field>
            {accountSelect('account', L('Reçu dans', 'Received in'))}
            <Field label={L('Versé par *', 'From *')}><input required maxLength={120} value={f.payer} onChange={(e) => set({ payer: e.target.value })} className={inputCls} /></Field>
            <Field label={L('Motif', 'Purpose')}><input maxLength={160} value={f.label} onChange={(e) => set({ label: e.target.value })} className={inputCls} /></Field>
          </div>
        )}
        {kind === 'transfer' && (
          <div className="grid sm:grid-cols-2 gap-3">
            {accountSelect('account', L('Depuis', 'From'), from.balance === null ? undefined : `${L('Solde', 'Balance')} : ${formatMoney(from.balance, school.currency)}`)}
            {accountSelect('toAccount', L('Vers', 'To'))}
          </div>
        )}
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label={`${L('Montant', 'Amount')} (${school.currency}) *`}><input required type="number" min={kind === 'opening' ? 0 : 1} max={1000000000} step={1} value={f.amount} onChange={(e) => set({ amount: e.target.value })} className={inputCls} /></Field>
          <Field label="Date *"><input required type="date" max={localIsoDate()} value={f.paidAt} onChange={(e) => set({ paidAt: e.target.value })} className={inputCls} /></Field>
        </div>
        {kind !== 'opening' && <Field label={L('Référence', 'Reference')} hint={L('N° de bordereau, de chèque ou de transaction.', 'Slip, cheque or transaction number.')}><input maxLength={60} value={f.reference} onChange={(e) => set({ reference: e.target.value })} className={inputCls} /></Field>}
        {same && <p role="alert" className="text-sm font-semibold text-red-700">{L('Choisissez deux comptes différents.', 'Pick two different accounts.')}</p>}
        {short && <p role="alert" className="text-sm font-semibold text-amber-800">{L('Ce montant dépasse le solde du compte. Vérifiez avant d’enregistrer.', 'This exceeds the balance. Check before saving.')}</p>}
        <button type="submit" disabled={!ready || busy} className="btn btn-primary w-full">{L('Enregistrer', 'Save')}</button>
      </form>
    </Modal>
  );
};

export const TreasuryTab: React.FC<Props> = (props) => {
  const { store, lang, canWrite, user, onToast } = props;
  const L = pick(lang);
  const { dataset, archivedStudents } = store;
  const { school, students, payments, expenses, treasury } = dataset;
  const today = localIsoDate();
  const [account, setAccount] = useState<TreasuryAccount>('cash');
  const [from, setFrom] = useState(`${today.slice(0, 7)}-01`);
  const [to, setTo] = useState(today);
  const [adding, setAdding] = useState<{ kind: Kind; account: TreasuryAccount } | null>(null);
  const money = (n: number) => formatMoney(n, school.currency);
  const data = useMemo(() => ({ payments, expenses, treasury }), [payments, expenses, treasury]);
  const balances = useMemo(() => accountBalances(data), [data]);
  const ledger = useMemo(() => accountLedger(data, account, from, to), [data, account, from, to]);
  const names = useMemo(() => new Map([...students, ...archivedStudents].map((s) => [s.id, studentName(s)])), [students, archivedStudents]);
  const known = balances.filter((b) => b.balance !== null);
  const opening = balances.find((b) => b.account === account)!.opening;
  const cancelled = treasury.filter((m) => m.status === 'cancelled').sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));

  const describe = (l: LedgerLine, into: Language): { label: string; party: string } => {
    if (l.payment) return { label: l.payment.label, party: names.get(l.payment.studentId) ?? l.payment.payerName };
    if (l.expense) return { label: l.expense.label, party: l.expense.payee };
    const m = l.movement!;
    if (m.kind === 'transfer') {
      const other = l.amount < 0 ? (m.toAccount as TreasuryAccount) : m.account;
      const way = l.amount < 0 ? pick(into)('Transfert vers', 'Transfer to') : pick(into)('Transfert depuis', 'Transfer from');
      return { label: `${way} : ${accountLabel(other, into)}`, party: m.reference };
    }
    return m.kind === 'opening' ? { label: pick(into)('Montant de départ', 'Starting amount'), party: '' } : { label: m.label, party: m.payer };
  };
  const rows = (): LedgerRow[] => ledger.lines.map((l) => ({ date: l.date, number: l.number, ...describe(l, 'fr'), amount: l.amount, balance: l.balance }));
  const day = (d: string) => formatBirthDate(d, 'fr');
  const dates = from && to ? `du ${day(from)} au ${day(to)}` : from ? `depuis le ${day(from)}` : to ? `jusqu'au ${day(to)}` : '(toutes les dates)';
  const title = `Livre de compte · ${accountLabel(account, 'fr')} ${dates}`;
  const cancel = async (m: TreasuryMovement) => {
    const reason = window.prompt(L(`Motif de l’annulation de ${formatMoney(m.amount, m.currency)} (${m.label}) :`, 'Reason for cancelling:'))?.trim();
    if (!reason) return;
    if (await store.cancelTreasuryMovement(m.id, reason.slice(0, 200), user.name)) onToast(L('Mouvement annulé', 'Cancelled'));
  };
  const num = `${tdCls} text-right tabular-nums whitespace-nowrap`;

  return (
    <>
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {balances.map((b) => (
          <StatTile
            key={b.account}
            label={accountLabel(b.account, lang)}
            value={b.balance === null ? '—' : <span className={b.balance < 0 ? 'text-red-700' : ''}>{money(b.balance)}</span>}
            detail={
              b.opening ? (
                <>
                  {b.balance! < 0 && <span className="block font-semibold text-red-700">{L('Solde négatif : une recette manque ou une date est fausse.', 'Negative: an entry is missing or misdated.')}</span>}
                  {L('Compté depuis le', 'Counted since')} {formatBirthDate(b.opening.paidAt, lang)}
                </>
              ) : canWrite ? (
                <button type="button" onClick={() => setAdding({ kind: 'opening', account: b.account })} className="text-sm font-semibold text-primary-700 hover:underline text-left">{L('Indiquer le montant de départ', 'Enter the starting amount')}</button>
              ) : L('Montant de départ non renseigné par l’économat', 'Starting amount not entered yet')
            }
          />
        ))}
        <StatTile label={L('Total disponible', 'Total available')} value={known.length === 0 ? '—' : money(known.reduce((a, b) => a + b.balance!, 0))} detail={known.length < balances.length ? L(`${known.length} compte(s) sur ${balances.length} renseigné(s)`, `${known.length} of ${balances.length} accounts set`) : undefined} />
      </div>
      <Card>
        <div className="flex flex-wrap gap-3 items-end">
          <Field label={L('Compte', 'Account')}><select value={account} onChange={(e) => setAccount(e.target.value as TreasuryAccount)} className={inputCls}>{ACCOUNTS.map((a) => <option key={a.id} value={a.id}>{a[lang]}</option>)}</select></Field>
          <Field label={L('Du', 'From')}><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={inputCls} /></Field>
          <Field label={L('Au', 'To')}><input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={inputCls} /></Field>
          {canWrite && (
            <div className="flex flex-wrap gap-2 sm:ml-auto">
              <button type="button" onClick={() => setAdding({ kind: 'income', account })} className="btn btn-accent"><Plus className="w-4 h-4" />{L('Autre recette', 'Other income')}</button>
              <button type="button" onClick={() => setAdding({ kind: 'transfer', account })} className="btn btn-primary"><ArrowLeftRight className="w-4 h-4" />{L('Transfert', 'Transfer')}</button>
            </div>
          )}
        </div>
      </Card>
      <Card
        title={`${L('Livre de compte', 'Ledger')} · ${accountLabel(account, lang)}`}
        hint={`${L('Entrées', 'In')} ${money(ledger.received)} · ${L('Sorties', 'Out')} ${money(ledger.spent)}`}
        action={
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={ledger.lines.length === 0} onClick={() => printLedger(school, ledger, rows(), title)} className="btn btn-primary"><Printer className="w-4 h-4" />{L('Imprimer', 'Print')}</button>
            <button type="button" disabled={ledger.lines.length === 0} onClick={() => exportLedgerExcel(school, ledger, rows(), title)} className="btn btn-ghost"><FileSpreadsheet className="w-4 h-4" />Excel</button>
          </div>
        }
      >
        {!opening && <p className="mb-4 rounded-lg bg-amber-50 border border-amber-200 p-3 text-sm text-amber-900">{L('Le solde s’affichera quand le montant de départ de ce compte sera renseigné.', 'The balance shows once the starting amount is entered.')}</p>}
        {ledger.lines.length === 0 && ledger.start === null ? <p className="text-sm text-slate-500">{L('Aucune opération sur la période.', 'No entry on this period.')}</p> : (
          <Table head={<><th className={thCls}>Date</th><th className={thCls}>N°</th><th className={thCls}>{L('Opération', 'Entry')}</th><th className={`${thCls} text-right`}>{L('Entrée', 'In')}</th><th className={`${thCls} text-right`}>{L('Sortie', 'Out')}</th><th className={`${thCls} text-right`}>{L('Solde', 'Balance')}</th><th className={thCls} /></>}>
            {/* Newest first on screen; print and Excel follow the order of the book. */}
            {[...ledger.lines].reverse().slice(0, 300).map((l) => {
              const d = describe(l, lang);
              return (
                <tr key={l.key}>
                  <td className={`${tdCls} whitespace-nowrap`}>{formatBirthDate(l.date, lang)}</td>
                  <td className={`${tdCls} text-xs font-mono-num whitespace-nowrap`}>{l.number}</td>
                  <td className={tdCls}><span className="block font-semibold text-slate-900">{d.label}</span>{d.party && <span className="text-xs text-slate-500">{d.party}</span>}</td>
                  <td className={num}>{l.amount >= 0 ? formatMoney(l.amount, '') : ''}</td>
                  <td className={num}>{l.amount < 0 ? formatMoney(-l.amount, '') : ''}</td>
                  <td className={`${num} font-bold ${l.balance !== null && l.balance < 0 ? 'text-red-700' : 'text-slate-900'}`}>{l.balance === null ? '—' : formatMoney(l.balance, '')}</td>
                  <td className={`${tdCls} text-right`}>{canWrite && l.movement && <button type="button" title={L('Annuler', 'Cancel')} aria-label={`${L('Annuler', 'Cancel')} ${l.number}`} onClick={() => cancel(l.movement!)} className="p-2 text-slate-600 hover:text-red-700"><Ban className="w-4 h-4" /></button>}</td>
                </tr>
              );
            })}
            {ledger.start !== null && <tr className="bg-slate-50"><td className={`${tdCls} whitespace-nowrap`}>{formatBirthDate(from, lang)}</td><td className={tdCls} /><td className={`${tdCls} font-semibold`}>{L('Solde reporté', 'Carried forward')}</td><td /><td /><td className={`${num} font-bold`}>{formatMoney(ledger.start, '')}</td><td /></tr>}
          </Table>
        )}
        {ledger.lines.length > 300 && <p className="mt-3 text-xs text-slate-500">{L('300 dernières affichées. L’impression et Excel contiennent tout.', 'Last 300 shown; print and Excel contain all.')}</p>}
        <p className="mt-4 text-xs text-slate-600">{L('Les paiements et les dépenses s’ajoutent seuls, selon leur mode : espèces en caisse, Mobile Money à part, virement et carte en banque. Pour les annuler, passez par leur onglet.', 'Payments and expenses are added by themselves, by method: transfers and cards go to the bank. Cancel them on their own tab.')}</p>
      </Card>
      {cancelled.length > 0 && (
        <Card title={L('Mouvements annulés', 'Cancelled entries')}>
          <ul className="space-y-2 text-sm text-slate-600">
            {cancelled.slice(0, 50).map((m) => <li key={m.id}>{formatBirthDate(m.paidAt, lang)} · {m.number} · {m.label} ({accountLabel(m.account, lang)}) · <span className="line-through">{formatMoney(m.amount, m.currency)}</span> · {m.cancelReason} ({m.cancelledByName})</li>)}
          </ul>
        </Card>
      )}
      {adding && <MovementForm {...props} {...adding} balances={balances} onClose={() => setAdding(null)} />}
    </>
  );
};
