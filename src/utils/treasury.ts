import { Expense, Language, Payment, PaymentMethod, TreasuryAccount, TreasuryMovement } from '../types';

export const ACCOUNTS: { id: TreasuryAccount; fr: string; en: string }[] = [
  { id: 'cash', fr: 'Caisse (espèces)', en: 'Cash box' },
  { id: 'mobile', fr: 'Mobile Money', en: 'Mobile Money' },
  { id: 'bank', fr: 'Banque', en: 'Bank' },
];
export const accountLabel = (id: TreasuryAccount, lang: Language) => ACCOUNTS.find((a) => a.id === id)![lang];

export const INCOME_CATEGORIES: { id: string; fr: string; en: string }[] = [
  { id: 'subvention', fr: 'Subvention', en: 'Grant' },
  { id: 'don', fr: 'Don', en: 'Gift' },
  { id: 'location', fr: 'Location', en: 'Rental' },
  { id: 'vente', fr: 'Vente', en: 'Sale' },
  { id: 'autre', fr: 'Autre recette', en: 'Other income' },
];
export const incomeLabel = (id: string, lang: Language) => INCOME_CATEGORIES.find((c) => c.id === id)?.[lang] ?? id;

/** Where the money of each payment method goes: cards and transfers end up at the bank. */
export const accountOf = (method: PaymentMethod): TreasuryAccount => (method === 'cash' ? 'cash' : method === 'mobile_money' ? 'mobile' : 'bank');

export interface TreasuryData {
  payments: Payment[];
  expenses: Expense[];
  treasury: TreasuryMovement[];
}

export interface LedgerLine {
  key: string;
  date: string;
  createdAtIso: string;
  number: string;
  /** Payment and expense lines are cancelled on their own screens. */
  payment?: Payment;
  expense?: Expense;
  movement?: TreasuryMovement;
  /** Positive when the money comes in. */
  amount: number;
  /** Null as long as the starting amount is unknown. */
  balance: number | null;
}

/** Starting amount in force. It is the money counted before the first entry of that day. */
export const openingOf = (treasury: TreasuryMovement[], account: TreasuryAccount): TreasuryMovement | undefined =>
  treasury
    .filter((m) => m.kind === 'opening' && m.status === 'valid' && m.account === account)
    .sort((a, b) => b.paidAt.localeCompare(a.paidAt) || b.createdAtIso.localeCompare(a.createdAtIso))[0];

/**
 * Every valid entry of an account with its running balance, oldest first.
 * Entries dated before the starting amount are left out: that amount already contains them.
 */
export function accountLines(data: TreasuryData, account: TreasuryAccount): LedgerLine[] {
  const opening = openingOf(data.treasury, account);
  const lines: LedgerLine[] = [];
  const add = (key: string, x: { paidAt: string; createdAtIso: string }, number: string, amount: number, source: Pick<LedgerLine, 'payment' | 'expense' | 'movement'>) => {
    if (!opening || x.paidAt >= opening.paidAt) lines.push({ key, date: x.paidAt, createdAtIso: x.createdAtIso, number, amount, balance: null, ...source });
  };
  for (const p of data.payments) if (p.status === 'valid' && accountOf(p.method) === account) add(p.id, p, p.receiptNumber, p.amount, { payment: p });
  for (const e of data.expenses) if (e.status === 'valid' && accountOf(e.method) === account) add(e.id, e, e.voucherNumber, -e.amount, { expense: e });
  for (const m of data.treasury) {
    if (m.status !== 'valid') continue;
    if (m.kind === 'opening') {
      if (m.id === opening?.id) add(m.id, m, m.number, m.amount, { movement: m });
      continue;
    }
    if (m.account === account) add(m.id, m, m.number, m.kind === 'transfer' ? -m.amount : m.amount, { movement: m });
    if (m.kind === 'transfer' && m.toAccount === account) add(`${m.id}-in`, m, m.number, m.amount, { movement: m });
  }
  const first = (l: LedgerLine) => (opening && l.movement?.id === opening.id ? 0 : 1);
  lines.sort((a, b) => a.date.localeCompare(b.date) || first(a) - first(b) || a.createdAtIso.localeCompare(b.createdAtIso));
  if (opening) {
    let balance = 0;
    for (const l of lines) l.balance = balance += l.amount;
  }
  return lines;
}

export interface Ledger {
  lines: LedgerLine[];
  /** Balance carried into the period; null when the account had no known balance yet. */
  start: number | null;
  end: number | null;
  received: number;
  spent: number;
}

/** Entries between two dates, both included. The starting amount is neither money received nor spent. */
export function accountLedger(data: TreasuryData, account: TreasuryAccount, from = '', to = ''): Ledger {
  const all = accountLines(data, account);
  const before = all.filter((l) => from && l.date < from);
  const lines = all.filter((l) => (!from || l.date >= from) && (!to || l.date <= to));
  const moves = lines.filter((l) => l.movement?.kind !== 'opening');
  const start = before.at(-1)?.balance ?? null;
  return {
    lines,
    start,
    end: lines.length > 0 ? lines.at(-1)!.balance : start,
    received: moves.reduce((a, l) => a + Math.max(0, l.amount), 0),
    spent: moves.reduce((a, l) => a + Math.max(0, -l.amount), 0),
  };
}

export interface AccountBalance {
  account: TreasuryAccount;
  /** Null as long as the starting amount is not entered. */
  balance: number | null;
  opening: TreasuryMovement | undefined;
}

export const accountBalances = (data: TreasuryData): AccountBalance[] =>
  ACCOUNTS.map(({ id }) => ({ account: id, balance: accountLines(data, id).at(-1)?.balance ?? null, opening: openingOf(data.treasury, id) }));
