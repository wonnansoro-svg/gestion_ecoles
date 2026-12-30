import { describe, expect, it } from 'vitest';
import { amountInWords, cashFlow, computeAccounts, expenseCategoryLabel, formatMoney, matchExpenseCategory, monthlyCashFlow, newReceiptNumber } from '../../src/utils/finance';

const student = (id: string, classId: string) => ({ id, classId }) as never;
const fee = (over = {}) => ({ id: 'f1', label: 'Scolarité', category: 'scolarite', amount: 90000, classIds: [], optional: false, installments: [], ...over }) as never;
const pay = (over = {}) => ({ studentId: 's1', feeTypeId: 'f1', amount: 30000, status: 'valid', label: 'Scolarité', category: 'scolarite', ...over }) as never;
const run = (d: object, today = '2026-12-01') =>
  computeAccounts({ students: [student('s1', 'c1'), student('s2', 'c2')], feeTypes: [], feeAdjustments: [], payments: [], fees: [], ...d } as never, today);

describe('comptes élèves', () => {
  it('ignore les paiements annulés', () => {
    const a = run({ feeTypes: [fee()], payments: [pay(), pay({ status: 'cancelled' })] }).get('s1')!;
    expect([a.due, a.paid, a.balance]).toEqual([90000, 30000, 60000]);
  });
  it('limite une ligne à ses classes et une ligne facultative à ses inscrits', () => {
    const accounts = run({
      feeTypes: [fee({ classIds: ['c1'] }), fee({ id: 'bus', optional: true, amount: 10000 })],
      feeAdjustments: [{ studentId: 's2', feeTypeId: 'bus', amount: 10000, reason: 'Inscrit' }],
    });
    expect(accounts.get('s1')!.due).toBe(90000);
    expect(accounts.get('s2')!.due).toBe(10000);
  });
  it('calcule le retard selon l’échéancier et la bourse', () => {
    const installments = [{ label: '1', amount: 45000, dueDate: '2026-10-15' }, { label: '2', amount: 45000, dueDate: '2027-01-15' }];
    const a = run({ feeTypes: [fee({ installments })], payments: [pay()] }).get('s1')!;
    expect(a.overdue).toBe(15000);
    expect(a.lines[0].nextDue).toMatchObject({ dueDate: '2026-10-15', amount: 15000 });
    const half = run({ feeTypes: [fee({ installments })], payments: [pay()], feeAdjustments: [{ studentId: 's1', feeTypeId: 'f1', amount: 45000, reason: 'Bourse' }] }).get('s1')!;
    expect([half.balance, half.overdue]).toEqual([15000, 0]);
  });
  it('reprend les anciennes factures', () => {
    const a = run({ fees: [{ id: 'old', studentId: 's1', label: 'T1', amountDue: 50000, amountPaid: 20000 }], payments: [pay({ feeTypeId: 'old', amount: 10000 })] }).get('s1')!;
    expect([a.paid, a.balance]).toEqual([30000, 20000]);
  });
});

describe('dépenses', () => {
  const data = {
    payments: [{ amount: 50000, paidAt: '2026-10-31', status: 'valid' }, { amount: 9000, paidAt: '2026-10-31', status: 'cancelled' }, { amount: 20000, paidAt: '2026-11-02', status: 'valid' }],
    expenses: [{ amount: 60000, paidAt: '2026-10-01', status: 'valid' }, { amount: 7000, paidAt: '2026-10-02', status: 'cancelled' }],
    treasury: [{ kind: 'income', amount: 1000, paidAt: '2026-10-05', status: 'valid' }, { kind: 'opening', amount: 9999, paidAt: '2026-10-05', status: 'valid' }, { kind: 'transfer', amount: 500, paidAt: '2026-10-05', status: 'valid' }],
  } as never;
  it('compare recettes et dépenses valides, bornes comprises', () => {
    expect(cashFlow(data, '2026-10-01', '2026-10-31')).toEqual({ received: 51000, other: 1000, spent: 60000, result: -9000 });
    expect(cashFlow(data)).toEqual({ received: 71000, other: 1000, spent: 60000, result: 11000 });
    expect(formatMoney(-10000, 'FCFA')).toBe('-10 000 FCFA');
  });
  it('résume les derniers mois, même au changement d’année', () => {
    expect(monthlyCashFlow(data, 4, new Date(2027, 0, 31)).map((m) => [m.month, m.result])).toEqual([['2026-10', -9000], ['2026-11', 20000], ['2026-12', 0], ['2027-01', 0]]);
  });
  it('ne crée pas deux fois la même catégorie', () => {
    expect(matchExpenseCategory(' eau et  ELECTRICITE ', [])).toBe('eau_electricite');
    expect(matchExpenseCategory('gardiennage', ['Gardiennage'])).toBe('Gardiennage');
    expect(matchExpenseCategory(' Fête  de fin d’année ', [])).toBe('Fête de fin d’année');
    expect(expenseCategoryLabel('Gardiennage', 'fr')).toBe('Gardiennage');
  });
});

describe('reçu', () => {
  it('écrit le montant en lettres', () => {
    const cases: [number, string][] = [
      [0, 'zéro'], [21, 'vingt et un'], [71, 'soixante et onze'], [80, 'quatre-vingts'], [81, 'quatre-vingt-un'], [91, 'quatre-vingt-onze'],
      [100, 'cent'], [200, 'deux cents'], [1000, 'mille'], [71580, 'soixante et onze mille cinq cent quatre-vingts'],
      [80000, 'quatre-vingt mille'], [200000, 'deux cent mille'], [150000, 'cent cinquante mille'], [1200500, 'un million deux cent mille cinq cents'],
    ];
    for (const [n, words] of cases) expect(amountInWords(n)).toBe(words);
  });
  it('met en forme montants et numéros', () => {
    expect(formatMoney(1250000, 'FCFA')).toBe('1 250 000 FCFA');
    expect(newReceiptNumber('2026-10-05', 'k7qf')).toBe('REC-261005-K7QF');
  });
});
