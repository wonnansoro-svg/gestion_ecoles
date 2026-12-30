import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { getTranslations } from '../i18n';
import { Payment, School, Student } from '../types';
import { drawFlagStripe, joinParts, pdfSafe } from './exports';
import { amountInWords, categoryLabel, formatMoney } from './finance';
import { isStrongCode, studentName } from './roles';
import { formatBirthDate } from './studentSearch';
import { printPdf } from './print';
import { yearAt } from './yearChange';

export const GREEN: [number, number, number] = [0, 69, 44];
export const INK: [number, number, number] = [15, 23, 42];

/** Draws the school logo inside a square; returns the width used. */
export function drawLogo(doc: jsPDF, school: School, x: number, y: number, size: number): number {
  if (!school.logo) return 0;
  try {
    const { width, height } = doc.getImageProperties(school.logo);
    const k = size / Math.max(width, height);
    doc.addImage(school.logo, x, y + (size - height * k) / 2, width * k, height * k, 'school-logo', 'FAST');
    return width * k + 4;
  } catch {
    return 0;
  }
}

export interface ReceiptContext {
  school: School;
  student: Student | undefined;
  className: string;
  /** Paid at the same moment, under the same receipt number. */
  payments: Payment[];
  /** What the student still owes, all lines included. */
  balance: number;
}

function drawReceipt(doc: jsPDF, ctx: ReceiptContext, top: number, copy: string) {
  const { school, student, className, payments, balance } = ctx;
  const p = payments[0];
  const width = doc.internal.pageSize.getWidth();
  const total = payments.reduce((a, x) => a + x.amount, 0);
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
  doc.text('REÇU DE PAIEMENT', right, top + 6, { align: 'right' });
  doc.setFontSize(10).setTextColor(...INK);
  doc.text(`N° ${p.receiptNumber}`, right, top + 11.5, { align: 'right' });
  doc.setFont('helvetica', 'normal').setFontSize(8);
  doc.text(`${copy} · Année ${yearAt(school, p.createdAtIso)}`, right, top + 16, { align: 'right' });
  drawFlagStripe(doc, left, top + 20, width - 28, 1.2);

  autoTable(doc, {
    startY: top + 24,
    theme: 'plain',
    styles: { fontSize: 9, cellPadding: 1, textColor: INK },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 26 }, 1: { cellWidth: 74 }, 2: { fontStyle: 'bold', cellWidth: 26 } },
    body: [
      ['Élève', pdfSafe(studentName(student)), 'Date', formatBirthDate(p.paidAt, 'fr')],
      ['Matricule', student?.matricule ?? '—', 'Mode', getTranslations('fr').fees.methods[p.method] + (p.reference ? `\n${p.reference}` : '')],
      ['Classe', pdfSafe(className), 'Versé par', pdfSafe(p.payerName || student?.parentName || '—')],
    ],
    margin: { left, right: 14 },
  });
  const tableTop = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 2;
  autoTable(doc, {
    startY: tableTop,
    head: [['Libellé', 'Montant versé']],
    body: payments.map((x) => [pdfSafe(x.label), formatMoney(x.amount, x.currency)]),
    foot: [['Total', formatMoney(total, p.currency)]],
    styles: { fontSize: 9, cellPadding: 1.8, textColor: INK },
    headStyles: { fillColor: GREEN, textColor: [255, 255, 255] },
    footStyles: { fillColor: [232, 248, 240], textColor: INK },
    columnStyles: { 1: { halign: 'right', cellWidth: 45 } },
    didParseCell: (d) => { if (d.column.index === 1) d.cell.styles.halign = 'right'; },
    margin: { left, right: 14 },
  });
  let y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
  doc.setFont('helvetica', 'italic').setFontSize(9);
  const unit = p.currency === 'FCFA' ? 'francs CFA' : p.currency;
  const words = doc.splitTextToSize(`Arrêté le présent reçu à la somme de ${amountInWords(total)} ${unit}.`, width - 28) as string[];
  doc.text(words, left, y);
  y += words.length * 4 + 2;
  doc.setFont('helvetica', 'bold');
  doc.text(`Reste à payer à ce jour : ${formatMoney(balance, p.currency)}`, left, y);
  doc.setFont('helvetica', 'normal').setFontSize(8.5);
  doc.text('Signature et cachet', right, y, { align: 'right' });
  doc.text(pdfSafe(`Encaissé par ${p.receivedByName}`), left, y + 5);
  if (p.status === 'cancelled') {
    doc.setTextColor(200, 30, 30).setFont('helvetica', 'bold').setFontSize(34);
    doc.text('ANNULÉ', width / 2, top + 62, { align: 'center', angle: 15 });
  }
}

/** A4 with two copies: one for the family, one for the school. */
export function buildReceipt(ctx: ReceiptContext): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  drawReceipt(doc, ctx, 12, 'Exemplaire parent');
  if (ctx.payments.length <= 6) {
    doc.setDrawColor(150).setLineDashPattern([2, 2], 0).line(8, 148.5, 202, 148.5).setLineDashPattern([], 0);
  } else doc.addPage();
  drawReceipt(doc, ctx, ctx.payments.length <= 6 ? 158 : 12, 'Souche école');
  return doc;
}

export const printReceipt = (ctx: ReceiptContext) => printPdf(buildReceipt(ctx));
export const downloadReceipt = (ctx: ReceiptContext) => buildReceipt(ctx).save(`Recu_${ctx.payments[0].receiptNumber}.pdf`);

export interface JournalRow {
  payment: Payment;
  student: Student | undefined;
  className: string;
}

export function printJournal(school: School, rows: JournalRow[], title: string) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' });
  const valid = rows.filter((r) => r.payment.status === 'valid');
  const used = drawLogo(doc, school, 12, 8, 16);
  doc.setFont('helvetica', 'bold').setFontSize(13).setTextColor(...INK).text(pdfSafe(school.name), 12 + used, 14);
  doc.setFont('helvetica', 'normal').setFontSize(10).text(pdfSafe(title), 12 + used, 20);
  autoTable(doc, {
    startY: 28,
    head: [['Date', 'Reçu', 'Élève', 'Classe', 'Libellé', 'Mode', 'Encaissé par', 'Montant']],
    body: rows.map(({ payment: p, student, className }) => [
      formatBirthDate(p.paidAt, 'fr'), p.receiptNumber, pdfSafe(studentName(student)), pdfSafe(className), pdfSafe(p.label), getTranslations('fr').fees.methods[p.method], pdfSafe(p.receivedByName),
      p.status === 'valid' ? formatMoney(p.amount, p.currency) : 'Annulé',
    ]),
    foot: [['', '', '', '', '', '', 'Total', formatMoney(valid.reduce((a, r) => a + r.payment.amount, 0), school.currency)]],
    showFoot: 'lastPage',
    styles: { fontSize: 8, cellPadding: 1.6, textColor: INK },
    headStyles: { fillColor: GREEN, textColor: [255, 255, 255] },
    footStyles: { fillColor: [232, 248, 240], textColor: INK },
    columnStyles: { 7: { halign: 'right' } },
    margin: { left: 12, right: 12 },
  });
  printPdf(doc);
}

export function exportJournalExcel(school: School, rows: JournalRow[], title: string) {
  const ws = XLSX.utils.aoa_to_sheet([
    [school.name],
    [title],
    [],
    ['Date', 'Reçu', 'Matricule', 'Élève', 'Classe', 'Catégorie', 'Libellé', 'Mode', 'Référence', 'Encaissé par', 'Statut', 'Montant'],
    ...rows.map(({ payment: p, student, className }) => [
      p.paidAt, p.receiptNumber, student?.matricule ?? '', studentName(student), className, categoryLabel(p.category, 'fr'), p.label, getTranslations('fr').fees.methods[p.method], p.reference, p.receivedByName,
      p.status === 'valid' ? 'Valide' : `Annulé : ${p.cancelReason ?? ''}`, p.status === 'valid' ? p.amount : 0,
    ]),
  ]);
  ws['!cols'] = [11, 18, 14, 28, 10, 18, 24, 20, 16, 20, 14, 12].map((wch) => ({ wch }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Journal');
  XLSX.writeFile(wb, 'Journal_des_paiements.xlsx');
}

/** Slips to cut out: how each parent opens their space. */
export function printParentCoupons(school: School, items: { student: Student; className: string }[]) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const w = 95;
  const h = 46;
  items.forEach(({ student, className }, i) => {
    const slot = i % 12;
    if (i > 0 && slot === 0) doc.addPage();
    const x = 10 + (slot % 2) * w;
    const y = 10 + Math.floor(slot / 2) * h;
    doc.setDrawColor(170).setLineDashPattern([1.5, 1.5], 0).rect(x, y, w, h);
    doc.setTextColor(...INK).setFont('helvetica', 'bold').setFontSize(9).text(pdfSafe(school.name), x + 4, y + 7, { maxWidth: w - 8 });
    doc.setFontSize(10).text(pdfSafe(studentName(student)), x + 4, y + 15, { maxWidth: w - 8 });
    doc.setFont('helvetica', 'normal').setFontSize(8).text(pdfSafe(`${className} · ${student.matricule}`), x + 4, y + 20);
    doc.setFont('courier', 'bold').setFontSize(15).setTextColor(...GREEN).text(isStrongCode(student.parentAccessCode) ? student.parentAccessCode : 'Code à créer', x + 4, y + 29);
    doc.setTextColor(...INK).setFont('helvetica', 'normal').setFontSize(7.5);
    doc.text(pdfSafe(`Résultats, absences et scolarité : ${window.location.host}`), x + 4, y + 36);
    doc.text('Onglet « Parent », puis saisissez ce code personnel.', x + 4, y + 40);
  });
  printPdf(doc);
}
