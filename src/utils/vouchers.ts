import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { getTranslations } from '../i18n';
import { Expense, School } from '../types';
import { drawFlagStripe, joinParts, pdfSafe } from './exports';
import { amountInWords, expenseCategoryLabel, formatMoney } from './finance';
import { printPdf } from './print';
import { drawLogo, GREEN, INK } from './receipts';
import { formatBirthDate } from './studentSearch';
import type { Ledger } from './treasury';
import { yearAt } from './yearChange';

const methodLabel = (e: Expense) => getTranslations('fr').fees.methods[e.method];

function drawVoucher(doc: jsPDF, school: School, e: Expense, top: number, copy: string) {
  const width = doc.internal.pageSize.getWidth();
  const left = 14;
  const right = width - 14;
  const used = drawLogo(doc, school, left, top, 18);
  doc.setTextColor(...INK);
  doc.setFont('helvetica', 'bold').setFontSize(12);
  doc.text(pdfSafe(school.name), left + used, top + 6, { maxWidth: 100 });
  doc.setFont('helvetica', 'normal').setFontSize(8);
  doc.text(pdfSafe(joinParts([school.address, school.region], ' · ')), left + used, top + 11);
  doc.text(pdfSafe(joinParts([school.phone, school.email], ' · ')), left + used, top + 15);
  doc.setFont('helvetica', 'bold').setFontSize(13).setTextColor(...GREEN);
  doc.text('BON DE DÉPENSE', right, top + 6, { align: 'right' });
  doc.setFontSize(10).setTextColor(...INK);
  doc.text(`N° ${e.voucherNumber}`, right, top + 11.5, { align: 'right' });
  doc.setFont('helvetica', 'normal').setFontSize(8);
  doc.text(`${copy} · Année ${yearAt(school, e.createdAtIso)}`, right, top + 16, { align: 'right' });
  drawFlagStripe(doc, left, top + 20, width - 28, 1.2);
  autoTable(doc, {
    startY: top + 25,
    theme: 'plain',
    styles: { fontSize: 9.5, cellPadding: 1.4, textColor: INK },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 38 } },
    body: [
      ['Payé à', pdfSafe(e.payee)],
      ['Motif', pdfSafe(e.label)],
      ['Catégorie', pdfSafe(expenseCategoryLabel(e.category, 'fr'))],
      ['Date', formatBirthDate(e.paidAt, 'fr')],
      ['Mode de paiement', pdfSafe(joinParts([methodLabel(e), e.reference], ' · '))],
      ['Pièce justificative', pdfSafe(e.documentNumber || 'Non renseignée')],
      ['Montant', formatMoney(e.amount, e.currency)],
    ],
    didParseCell: (d) => { if (d.row.index === 6) { d.cell.styles.fontStyle = 'bold'; d.cell.styles.fontSize = 12; } },
    margin: { left, right: 14 },
  });
  let y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
  doc.setFont('helvetica', 'italic').setFontSize(9);
  const unit = e.currency === 'FCFA' ? 'francs CFA' : e.currency;
  const words = doc.splitTextToSize(`Arrêté le présent bon à la somme de ${amountInWords(e.amount)} ${unit}.`, width - 28) as string[];
  doc.text(words, left, y);
  y += words.length * 4 + 5;
  doc.setFont('helvetica', 'normal').setFontSize(8.5);
  doc.text('Le bénéficiaire', left, y);
  doc.text("L'économe", width / 2, y, { align: 'center' });
  doc.text("Le chef d'établissement", right, y, { align: 'right' });
  doc.text(pdfSafe(e.recordedByName), width / 2, y + 16, { align: 'center' });
  if (e.status === 'cancelled') {
    doc.setTextColor(200, 30, 30).setFont('helvetica', 'bold').setFontSize(34);
    doc.text('ANNULÉ', width / 2, top + 62, { align: 'center', angle: 15 });
  }
}

/** A4 with two copies: one for the payee, one for the accounts. */
export function buildVoucher(school: School, e: Expense): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  drawVoucher(doc, school, e, 12, 'Exemplaire bénéficiaire');
  doc.setDrawColor(150).setLineDashPattern([2, 2], 0).line(8, 148.5, 202, 148.5).setLineDashPattern([], 0);
  drawVoucher(doc, school, e, 158, 'Souche école');
  return doc;
}
export const printVoucher = (school: School, e: Expense) => printPdf(buildVoucher(school, e));
export const downloadVoucher = (school: School, e: Expense) => buildVoucher(school, e).save(`Bon_${e.voucherNumber}.pdf`);

export function printExpenses(school: School, rows: Expense[], title: string) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' });
  const used = drawLogo(doc, school, 12, 8, 16);
  doc.setFont('helvetica', 'bold').setFontSize(13).setTextColor(...INK).text(pdfSafe(school.name), 12 + used, 14);
  doc.setFont('helvetica', 'normal').setFontSize(10).text(pdfSafe(title), 12 + used, 20);
  const total = rows.reduce((a, e) => a + (e.status === 'valid' ? e.amount : 0), 0);
  autoTable(doc, {
    startY: 28,
    head: [['Date', 'Bon', 'Catégorie', 'Motif', 'Payé à', 'Pièce', 'Mode', 'Montant']],
    body: rows.map((e) => [
      formatBirthDate(e.paidAt, 'fr'), e.voucherNumber, pdfSafe(expenseCategoryLabel(e.category, 'fr')), pdfSafe(e.label), pdfSafe(e.payee), pdfSafe(e.documentNumber), methodLabel(e),
      e.status === 'valid' ? formatMoney(e.amount, e.currency) : 'Annulé',
    ]),
    foot: [['', '', '', '', '', '', 'Total', formatMoney(total, school.currency)]],
    showFoot: 'lastPage',
    styles: { fontSize: 8, cellPadding: 1.6, textColor: INK },
    headStyles: { fillColor: GREEN, textColor: [255, 255, 255] },
    footStyles: { fillColor: [232, 248, 240], textColor: INK },
    columnStyles: { 7: { halign: 'right' } },
    margin: { left: 12, right: 12 },
  });
  printPdf(doc);
}

export function exportExpensesExcel(school: School, rows: Expense[], title: string) {
  const ws = XLSX.utils.aoa_to_sheet([
    [school.name],
    [title],
    [],
    ['Date', 'Bon', 'Catégorie', 'Motif', 'Payé à', 'Pièce justificative', 'Mode', 'Référence', 'Enregistré par', 'Statut', 'Montant'],
    ...rows.map((e) => [
      e.paidAt, e.voucherNumber, expenseCategoryLabel(e.category, 'fr'), e.label, e.payee, e.documentNumber, methodLabel(e), e.reference, e.recordedByName,
      e.status === 'valid' ? 'Valide' : `Annulé : ${e.cancelReason ?? ''}`, e.status === 'valid' ? e.amount : 0,
    ]),
  ]);
  ws['!cols'] = [11, 18, 24, 30, 24, 18, 20, 16, 20, 14, 12].map((wch) => ({ wch }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Dépenses');
  XLSX.writeFile(wb, 'Journal_des_depenses.xlsx');
}

export interface LedgerRow {
  date: string;
  number: string;
  label: string;
  party: string;
  amount: number;
  balance: number | null;
}

/** Account book, oldest entry first, with the balance carried forward. */
export function printLedger(school: School, ledger: Ledger, rows: LedgerRow[], title: string) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' });
  const used = drawLogo(doc, school, 12, 8, 16);
  const cell = (n: number | null) => (n === null ? '—' : formatMoney(n, ''));
  doc.setFont('helvetica', 'bold').setFontSize(13).setTextColor(...INK).text(pdfSafe(school.name), 12 + used, 14);
  doc.setFont('helvetica', 'normal').setFontSize(10).text(pdfSafe(`${title} · en ${school.currency}`), 12 + used, 20);
  autoTable(doc, {
    startY: 28,
    head: [['Date', 'N°', 'Opération', 'Nom / référence', 'Entrée', 'Sortie', 'Solde']],
    body: [
      ...(ledger.start !== null ? [['', '', 'Solde reporté', '', '', '', cell(ledger.start)]] : []),
      ...rows.map((r) => [formatBirthDate(r.date, 'fr'), r.number, pdfSafe(r.label), pdfSafe(r.party), r.amount >= 0 ? cell(r.amount) : '', r.amount < 0 ? cell(-r.amount) : '', cell(r.balance)]),
    ],
    foot: [['', '', 'Totaux hors montant de départ, et solde final', '', cell(ledger.received), cell(ledger.spent), cell(ledger.end)]],
    showFoot: 'lastPage',
    styles: { fontSize: 8, cellPadding: 1.6, textColor: INK },
    headStyles: { fillColor: GREEN, textColor: [255, 255, 255] },
    footStyles: { fillColor: [232, 248, 240], textColor: INK },
    didParseCell: (d) => { if (d.column.index >= 4) d.cell.styles.halign = 'right'; },
    margin: { left: 12, right: 12 },
  });
  printPdf(doc);
}

export function exportLedgerExcel(school: School, ledger: Ledger, rows: LedgerRow[], title: string) {
  const ws = XLSX.utils.aoa_to_sheet([
    [school.name],
    [`${title} · en ${school.currency}`],
    [],
    ['Date', 'N°', 'Opération', 'Nom / référence', 'Entrée', 'Sortie', 'Solde'],
    ...(ledger.start !== null ? [['', '', 'Solde reporté', '', '', '', ledger.start]] : []),
    ...rows.map((r) => [r.date, r.number, r.label, r.party, r.amount >= 0 ? r.amount : '', r.amount < 0 ? -r.amount : '', r.balance ?? '']),
    ['', '', 'Totaux hors montant de départ, et solde final', '', ledger.received, ledger.spent, ledger.end ?? ''],
  ]);
  ws['!cols'] = [11, 18, 34, 28, 12, 12, 14].map((wch) => ({ wch }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Livre de compte');
  XLSX.writeFile(wb, 'Livre_de_compte.xlsx');
}
