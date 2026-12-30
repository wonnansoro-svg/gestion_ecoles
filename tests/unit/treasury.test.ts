import { describe, expect, it } from 'vitest';
import { accountBalances, accountLedger } from '../../src/utils/treasury';

let n = 0;
const at = (paidAt: string, over: object) => ({ id: `x${++n}`, paidAt, createdAtIso: `${paidAt}T10:00:${String(n % 60).padStart(2, '0')}Z`, status: 'valid', ...over });
const pay = (d: string, amount: number, method = 'cash', over = {}) => at(d, { amount, method, receiptNumber: 'R', ...over });
const spend = (d: string, amount: number, method = 'cash') => at(d, { amount, method, voucherNumber: 'D' });
const move = (d: string, kind: string, amount: number, account = 'cash', over = {}) => at(d, { kind, amount, account, toAccount: '', number: 'M', ...over });
const data = (d: object) => ({ payments: [], expenses: [], treasury: [], ...d }) as never;
const balances = (d: object) => accountBalances(data(d)).map((b) => b.balance);

describe('caisse et banque', () => {
  it('n’affiche aucun solde sans montant de départ', () => {
    expect(balances({ payments: [pay('2026-10-01', 5000)] })).toEqual([null, null, null]);
    expect(balances({ treasury: [move('2026-10-01', 'opening', 0)] })).toEqual([0, null, null]);
  });
  it('range chaque opération dans son compte', () => {
    const treasury = ['cash', 'mobile', 'bank'].map((a) => move('2026-10-01', 'opening', 1000, a));
    const payments = [pay('2026-10-02', 100), pay('2026-10-02', 200, 'mobile_money'), pay('2026-10-02', 300, 'card'), pay('2026-10-02', 400, 'bank_transfer'), pay('2026-10-02', 9000, 'cash', { status: 'cancelled' })];
    expect(balances({ treasury, payments, expenses: [spend('2026-10-03', 50), spend('2026-10-03', 60, 'bank_transfer')] })).toEqual([1050, 1200, 1640]);
  });
  it('compte le jour de départ, pas les jours d’avant', () => {
    expect(balances({ treasury: [move('2026-10-10', 'opening', 1000)], payments: [pay('2026-10-09', 500), pay('2026-10-10', 70)] })[0]).toBe(1070);
  });
  it('un transfert déplace l’argent sans changer le total', () => {
    const treasury = [move('2026-10-01', 'opening', 1000), move('2026-10-01', 'opening', 0, 'bank'), move('2026-10-02', 'transfer', 600, 'cash', { toAccount: 'bank' }), move('2026-10-02', 'transfer', 50, 'cash', { toAccount: 'bank', status: 'cancelled' })];
    expect(balances({ treasury })).toEqual([400, null, 600]);
  });
  it('un départ annulé puis ressaisi remplace l’ancien', () => {
    expect(balances({ treasury: [move('2026-10-01', 'opening', 1000, 'cash', { status: 'cancelled' }), move('2026-10-01', 'opening', 800)] })[0]).toBe(800);
  });
  it('reporte le solde au début de la période', () => {
    const d = data({ treasury: [move('2026-10-01', 'opening', 1000), move('2026-11-05', 'income', 300)], payments: [pay('2026-10-01', 200)], expenses: [spend('2026-11-03', 150), spend('2026-12-01', 5)] });
    const nov = accountLedger(d, 'cash', '2026-11-01', '2026-11-30');
    expect(nov).toMatchObject({ start: 1200, end: 1350, received: 300, spent: 150 });
    expect(nov.lines.map((l) => l.balance)).toEqual([1050, 1350]);
    const oct = accountLedger(d, 'cash', '2026-10-01', '2026-10-31');
    expect(oct).toMatchObject({ start: null, end: 1200, received: 200 });
    expect(accountLedger(d, 'cash', '2026-09-01', '2026-09-30')).toMatchObject({ start: null, end: null, lines: [] });
    expect(accountLedger(d, 'cash', '2027-01-01', '2027-01-31')).toMatchObject({ start: 1345, end: 1345 });
  });
});
