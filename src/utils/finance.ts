import type { AppDataset } from '../data/defaultSeed';
import { Expense, FeeCategory, FeeType, Installment, Language, Payment, PaymentMethod, SchoolClass, Student, TreasuryMovement } from '../types';

export const FEE_CATEGORIES: { id: FeeCategory; fr: string; en: string }[] = [
  { id: 'scolarite', fr: 'Scolarité', en: 'Tuition' },
  { id: 'inscription', fr: 'Inscription', en: 'Registration' },
  { id: 'cotisation', fr: 'Cotisation (COGES, APE…)', en: 'Contribution' },
  { id: 'cantine', fr: 'Cantine', en: 'Canteen' },
  { id: 'transport', fr: 'Transport', en: 'Transport' },
  { id: 'tenue', fr: 'Tenue / Fournitures', en: 'Uniform / Supplies' },
  { id: 'examen', fr: 'Frais d’examen', en: 'Exam fees' },
  { id: 'autre', fr: 'Autre', en: 'Other' },
];

export const categoryLabel = (id: FeeCategory, lang: Language) => FEE_CATEGORIES.find((c) => c.id === id)?.[lang] ?? id;

export const PAYMENT_METHODS: PaymentMethod[] = ['cash', 'mobile_money', 'bank_transfer', 'card'];

/** 150000 → "150 000 FCFA", with plain spaces so that PDF fonts can print it. */
export function formatMoney(amount: number, currency: string): string {
  return `${Math.round(amount).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} ${currency}`;
}

export const localIsoDate = (d: Date = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export interface AccountLine {
  /** Fee type id, or id of an invoice created with the first versions. */
  id: string;
  label: string;
  category: FeeCategory;
  due: number;
  paid: number;
  balance: number;
  /** Already due and not paid today. */
  overdue: number;
  nextDue: Installment | null;
  adjusted: string | null;
  /** Set on arrears: the closed year the line belongs to. */
  year?: string;
}

export interface StudentAccount {
  student: Student;
  lines: AccountLine[];
  /** Running year only. */
  due: number;
  paid: number;
  /** Everything still owed, arrears included. */
  balance: number;
  overdue: number;
  /** Part of the balance that comes from closed years. */
  arrears: number;
}

type FinanceData = Pick<AppDataset, 'students' | 'feeTypes' | 'feeAdjustments' | 'payments' | 'fees'> & { school?: AppDataset['school'] };

/** Closed year a revenue line belongs to, if any. */
export const closedYearOf = (school: AppDataset['school'] | undefined, feeTypeId: string) =>
  school?.pastYears?.find((y) => y.feeTypeIds.includes(feeTypeId))?.year;

const appliesTo = (f: FeeType, classId: string | undefined) => classId !== undefined && (f.classIds.length === 0 || f.classIds.includes(classId));

function dueState(installments: Installment[], paid: number, balance: number, today: string) {
  const sorted = [...installments].filter((i) => i.dueDate).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const expected = sorted.filter((i) => i.dueDate < today).reduce((a, i) => a + i.amount, 0);
  let covered = paid;
  let nextDue: Installment | null = null;
  for (const i of sorted) {
    if (covered >= i.amount) covered -= i.amount;
    else {
      nextDue = { ...i, amount: i.amount - covered };
      break;
    }
  }
  return { overdue: Math.min(balance, Math.max(0, expected - paid)), nextDue: balance > 0 ? nextDue : null };
}

/** Account of every student. Cancelled payments do not count. */
export function computeAccounts(data: FinanceData, today: string = localIsoDate()): Map<string, StudentAccount> {
  const paidBy = new Map<string, number>();
  const linesPaid = new Map<string, Payment[]>();
  for (const p of data.payments) {
    if (p.status !== 'valid') continue;
    const key = `${p.studentId}::${p.feeTypeId}`;
    paidBy.set(key, (paidBy.get(key) ?? 0) + p.amount);
    linesPaid.set(p.studentId, [...(linesPaid.get(p.studentId) ?? []), p]);
  }
  const adjustments = new Map(data.feeAdjustments.map((a) => [`${a.studentId}::${a.feeTypeId}`, a]));

  const accounts = new Map<string, StudentAccount>();
  for (const student of data.students) {
    const lines: AccountLine[] = [];
    const seen = new Set<string>();
    for (const fee of data.feeTypes) {
      const key = `${student.id}::${fee.id}`;
      const year = closedYearOf(data.school, fee.id);
      // The class of that year decides, not the present one; a student who left owes nothing new.
      const classId = year ? student.history?.find((h) => h.year === year)?.classId : student.archived ? undefined : student.classId;
      const adjustment = adjustments.get(key);
      const paid = paidBy.get(key) ?? 0;
      const standard = !fee.archived && appliesTo(fee, classId) && !fee.optional ? fee.amount : 0;
      const due = fee.archived ? paid : adjustment ? adjustment.amount : standard;
      if (due === 0 && paid === 0 && !adjustment) continue;
      seen.add(fee.id);
      const balance = Math.max(0, due - paid);
      if (year) {
        // Settled lines of closed years stay in the payment history only.
        if (balance > 0) lines.push({ id: fee.id, label: `${fee.label} (${year})`, category: fee.category, due, paid, balance, overdue: balance, nextDue: null, adjusted: adjustment ? adjustment.reason || 'Montant particulier' : null, year });
        continue;
      }
      // A specific amount spreads over the instalments in the same proportions.
      const ratio = fee.amount > 0 ? due / fee.amount : 0;
      const installments = fee.installments.map((i) => ({ ...i, amount: Math.round(i.amount * ratio) }));
      lines.push({
        id: fee.id,
        label: fee.label,
        category: fee.category,
        due,
        paid,
        balance,
        ...dueState(installments, paid, balance, today),
        adjusted: adjustment ? adjustment.reason || 'Montant particulier' : null,
      });
    }
    // Invoices recorded with the first versions keep their own balance.
    for (const old of data.fees) {
      if (old.studentId !== student.id) continue;
      seen.add(old.id);
      const paid = old.amountPaid + (paidBy.get(`${student.id}::${old.id}`) ?? 0);
      lines.push({
        id: old.id,
        label: old.label,
        category: 'scolarite',
        due: old.amountDue,
        paid,
        balance: Math.max(0, old.amountDue - paid),
        overdue: 0,
        nextDue: null,
        adjusted: null,
      });
    }
    // Payments whose line no longer exists still show up: money never disappears.
    for (const p of linesPaid.get(student.id) ?? []) {
      if (seen.has(p.feeTypeId)) continue;
      seen.add(p.feeTypeId);
      const paid = paidBy.get(`${student.id}::${p.feeTypeId}`) ?? 0;
      lines.push({ id: p.feeTypeId, label: p.label, category: p.category, due: paid, paid, balance: 0, overdue: 0, nextDue: null, adjusted: null });
    }
    const sum = (k: 'due' | 'paid' | 'balance' | 'overdue', from = lines) => from.reduce((a, l) => a + l[k], 0);
    const current = lines.filter((l) => !l.year);
    accounts.set(student.id, { student, lines, due: sum('due', current), paid: sum('paid', current), balance: sum('balance'), overdue: sum('overdue'), arrears: sum('balance') - sum('balance', current) });
  }
  return accounts;
}

/** Accounts of the present students, plus the former ones who still owe something. */
export function schoolAccounts(data: FinanceData, archived: Student[]): Map<string, StudentAccount> {
  const all = computeAccounts({ ...data, students: [...data.students, ...archived.filter((s) => s.history?.length)] });
  for (const [id, a] of all) if (a.student.archived && a.balance === 0) all.delete(id);
  return all;
}

export function totalAccounts(accounts: Iterable<StudentAccount>) {
  const total = { due: 0, paid: 0, balance: 0, overdue: 0, arrears: 0, late: 0 };
  for (const a of accounts) {
    total.due += a.due;
    total.paid += a.paid;
    total.balance += a.balance;
    total.overdue += a.overdue;
    total.arrears += a.arrears;
    if (a.overdue > 0) total.late++;
  }
  return total;
}

export const EXPENSE_CATEGORIES: { id: string; fr: string; en: string }[] = [
  { id: 'salaires', fr: 'Salaires et vacations', en: 'Salaries' },
  { id: 'fournitures', fr: 'Fournitures et matériel pédagogique', en: 'Supplies' },
  { id: 'eau_electricite', fr: 'Eau et électricité', en: 'Water and electricity' },
  { id: 'telephone_internet', fr: 'Téléphone et Internet', en: 'Phone and Internet' },
  { id: 'loyer', fr: 'Loyer', en: 'Rent' },
  { id: 'entretien', fr: 'Entretien et réparations', en: 'Maintenance' },
  { id: 'equipement', fr: 'Équipement', en: 'Equipment' },
  { id: 'cantine', fr: 'Cantine', en: 'Canteen' },
  { id: 'transport', fr: 'Transport et carburant', en: 'Transport and fuel' },
  { id: 'examens', fr: 'Examens et activités', en: 'Exams and activities' },
  { id: 'impots', fr: 'Impôts, taxes et assurances', en: 'Taxes and insurance' },
];

/** Categories typed by the bursar are stored as they are. */
export const expenseCategoryLabel = (category: string, lang: Language) => EXPENSE_CATEGORIES.find((c) => c.id === category)?.[lang] ?? category;

/** Reuses a known category when the typed name is the same, whatever the case and accents. */
export function matchExpenseCategory(typed: string, used: string[]): string {
  const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/\s+/g, ' ').toLowerCase();
  const name = typed.trim().replace(/\s+/g, ' ');
  return EXPENSE_CATEGORIES.find((c) => plain(c.fr) === plain(name) || plain(c.en) === plain(name))?.id ?? used.find((u) => plain(u) === plain(name)) ?? name;
}

interface FlowData {
  payments: Payment[];
  expenses: Expense[];
  treasury: TreasuryMovement[];
}

export interface CashFlow {
  /** Student payments and other income. */
  received: number;
  /** Part of the money received that does not come from students. */
  other: number;
  spent: number;
  /** Received minus spent on the period; the money in hand also depends on the starting amounts. */
  result: number;
}

/** Money in and out between two dates, both included. Cancelled entries do not count. */
export function cashFlow(data: FlowData, from = '', to = ''): CashFlow {
  const sum = (list: { status: string; paidAt: string; amount: number }[]) =>
    list.reduce((a, x) => (x.status === 'valid' && (!from || x.paidAt >= from) && (!to || x.paidAt <= to) ? a + x.amount : a), 0);
  const other = sum(data.treasury.filter((m) => m.kind === 'income'));
  const received = sum(data.payments) + other;
  const spent = sum(data.expenses);
  return { received, other, spent, result: received - spent };
}

/** The last months, oldest first. */
export function monthlyCashFlow(data: FlowData, count = 6, now = new Date()): (CashFlow & { month: string })[] {
  return Array.from({ length: count }, (_, i) => {
    const month = localIsoDate(new Date(now.getFullYear(), now.getMonth() - count + 1 + i, 1)).slice(0, 7);
    return { month, ...cashFlow(data, `${month}-01`, `${month}-31`) };
  });
}

/** Date + random part: two offline cashiers cannot produce the same number. */
export function newReceiptNumber(date: string, random: string, prefix = 'REC'): string {
  return `${prefix}-${date.replace(/-/g, '').slice(2)}-${random.toUpperCase()}`;
}

const UNITS = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf'];
const TENS = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', 'soixante', 'quatre-vingt', 'quatre-vingt'];

function under100(n: number, final: boolean): string {
  if (n < 20) return UNITS[n];
  const ten = Math.floor(n / 10);
  const unit = n % 10;
  if (ten === 7 || ten === 9) {
    const rest = UNITS[10 + unit];
    return ten === 7 && unit === 1 ? 'soixante et onze' : `${TENS[ten]}-${rest}`;
  }
  if (unit === 0) return ten === 8 && final ? 'quatre-vingts' : TENS[ten];
  if (unit === 1 && ten !== 8) return `${TENS[ten]} et un`;
  return `${TENS[ten]}-${UNITS[unit]}`;
}

function under1000(n: number, final: boolean): string {
  const h = Math.floor(n / 100);
  const rest = n % 100;
  if (h === 0) return under100(rest, final);
  const head = h === 1 ? 'cent' : `${UNITS[h]} cent${rest === 0 && final ? 's' : ''}`;
  return rest === 0 ? head : `${head} ${under100(rest, final)}`;
}

/** Amount in French words, as required on a receipt: 71 580 → "soixante et onze mille cinq cent quatre-vingts". */
export function amountInWords(value: number): string {
  let n = Math.round(Math.abs(value));
  if (n === 0) return UNITS[0];
  const parts: string[] = [];
  const billions = Math.floor(n / 1e9);
  n %= 1e9;
  const millions = Math.floor(n / 1e6);
  n %= 1e6;
  const thousands = Math.floor(n / 1000);
  n %= 1000;
  if (billions) parts.push(`${under1000(billions, true)} milliard${billions > 1 ? 's' : ''}`);
  if (millions) parts.push(`${under1000(millions, true)} million${millions > 1 ? 's' : ''}`);
  if (thousands) parts.push(thousands === 1 ? 'mille' : `${under1000(thousands, false)} mille`);
  if (n) parts.push(under1000(n, true));
  return parts.join(' ');
}

/** Copies last year's lines, due dates one year later. Lines whose classes no longer exist are left out. */
export function renewFeeTypes(data: Pick<AppDataset, 'school' | 'classes' | 'feeTypes'>, pastClasses: SchoolClass[], makeId: () => string): { lines: FeeType[]; skipped: FeeType[] } {
  const last = data.school.pastYears?.at(-1);
  const lines: FeeType[] = [];
  const skipped: FeeType[] = [];
  const later = (d: string) => (/^\d{4}-/.test(d) ? `${+d.slice(0, 4) + 1}${d.slice(4)}`.replace(/-02-29$/, '-02-28') : d);
  for (const f of data.feeTypes) {
    if (f.archived || !last?.feeTypeIds.includes(f.id)) continue;
    const names = new Set(f.classIds.map((id) => pastClasses.find((c) => c.id === id)?.name));
    const classIds = data.classes.filter((c) => names.has(c.name)).map((c) => c.id);
    // An empty list means "every class": never widen a line by accident.
    if (f.classIds.length > 0 && classIds.length === 0) skipped.push(f);
    else lines.push({ ...f, id: makeId(), classIds, academicYear: data.school.academicYear, installments: f.installments.map((i) => ({ ...i, dueDate: later(i.dueDate) })) });
  }
  return { lines, skipped };
}
