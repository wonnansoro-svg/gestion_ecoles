import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { getTranslations } from '../i18n';
import {
  ClassStatistics,
  Language,
  School,
  SchoolClass,
  StudentTermResult,
  Subject,
  Term,
  TuitionFee,
} from '../types';
import { formatRank } from './calculations';
import { getPdfLogos, PdfLogos } from './officialLogos';

// Côte d'Ivoire flag colours used on printed documents.
const CI_GREEN_DARK: [number, number, number] = [0, 69, 44];
const CI_GREEN: [number, number, number] = [0, 110, 67];
const CI_ORANGE: [number, number, number] = [247, 127, 0];
const CI_FLAG_GREEN: [number, number, number] = [0, 158, 96];

/** Thin orange – white – green band under a document header. */
function drawFlagStripe(doc: jsPDF, x: number, y: number, width: number, height = 1.6) {
  const third = width / 3;
  doc.setFillColor(...CI_ORANGE);
  doc.rect(x, y, third, height, 'F');
  doc.setFillColor(255, 255, 255);
  doc.rect(x + third, y, third, height, 'F');
  doc.setFillColor(...CI_FLAG_GREEN);
  doc.rect(x + 2 * third, y, third, height, 'F');
}

/** Joins the non-empty parts (ignores blank and placeholder values). */
export const joinParts = (parts: (string | undefined | null)[], sep: string) =>
  parts.filter((p): p is string => !!p && !!p.trim() && p.trim() !== '—').join(sep);

export const pdfSafe = (s: string) => s.replace(/[’‘]/g, "'");

/**
 * Official letterhead: MEN logo + ministry lines on the left,
 * national coat of arms + republic lines on the right. First line of each side is bold.
 */
export function drawOfficialBand(
  doc: jsPDF,
  logos: PdfLogos,
  x: number,
  y: number,
  width: number,
  height: number,
  leftLines: string[],
  rightLines: string[]
) {
  leftLines = leftLines.filter((l) => l && l.trim() && l.trim() !== '—');
  rightLines = rightLines.filter((l) => l && l.trim() && l.trim() !== '—');
  const lineGap = 4;
  const textTop = (n: number) => y + height / 2 - ((n - 1) * lineGap) / 2 + 1.2;
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(8);

  let leftX = x;
  if (logos.men) {
    const w = height * logos.men.ratio;
    doc.addImage(logos.men.data, 'PNG', x, y, w, height, 'logo-men', 'FAST');
    leftX = x + w + 3;
  }
  leftLines.forEach((line, i) => {
    doc.setFont('helvetica', i === 0 ? 'bold' : 'normal');
    doc.text(pdfSafe(line), leftX, textTop(leftLines.length) + i * lineGap);
  });

  let rightX = x + width;
  if (logos.arms) {
    const w = height * logos.arms.ratio;
    doc.addImage(logos.arms.data, 'PNG', x + width - w, y, w, height, 'logo-arms', 'FAST');
    rightX = x + width - w - 3;
  }
  rightLines.forEach((line, i) => {
    doc.setFont('helvetica', i === 0 ? 'bold' : 'normal');
    doc.text(pdfSafe(line), rightX, textTop(rightLines.length) + i * lineGap, { align: 'right' });
  });
  doc.setFont('helvetica', 'normal');
}

export const MINISTRY_LINE = "MINISTÈRE DE L'ÉDUCATION NATIONALE";
export const REPUBLIC_LINE = "RÉPUBLIQUE DE CÔTE D'IVOIRE";
export const MOTTO_LINE = 'Union – Discipline – Travail';

function drawReportCardPage(
  doc: jsPDF,
  school: School,
  schoolClass: SchoolClass,
  result: StudentTermResult,
  stats: ClassStatistics,
  term: Term,
  lang: Language,
  logos: PdfLogos
) {
  const t = getTranslations(lang);
  const { student } = result;
  const pageWidth = doc.internal.pageSize.getWidth();

  // Official letterhead (MEN logo / coat of arms), then the school band
  drawOfficialBand(
    doc,
    logos,
    14,
    8,
    pageWidth - 28,
    20,
    [MINISTRY_LINE, school.drren, school.ief],
    [REPUBLIC_LINE, MOTTO_LINE, `Année scolaire ${school.academicYear}`]
  );

  doc.setFillColor(...CI_GREEN_DARK);
  doc.rect(14, 31, pageWidth - 28, 20, 'F');
  drawFlagStripe(doc, 14, 51, pageWidth - 28);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(pdfSafe(joinParts([school.country.toUpperCase(), school.region], '  ·  ')), 18, 38);
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text(pdfSafe(school.name), 18, 46);

  doc.setFontSize(11);
  doc.text(pdfSafe(t.bulletins.officialHeader), pageWidth - 18, 39, { align: 'right' });
  doc.setFontSize(10);
  doc.setTextColor(255, 186, 102);
  doc.text(lang === 'fr' ? `Trimestre ${term}` : `Term ${term}`, pageWidth - 18, 46, { align: 'right' });

  // Student Info Box at Top of Report Card
  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.rect(14, 55, pageWidth - 28, 24, 'FD');

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text(`${student.lastName.toUpperCase()} ${student.firstName}`, 18, 63);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`${t.school.matricule}: ${student.matricule}`, 18, 69);
  doc.text(`${t.school.dob}: ${student.dateOfBirth || '—'}  (${student.gender})`, 18, 74);

  doc.text(`${t.common.classLabel}: ${schoolClass.name} (${schoolClass.level})`, 110, 63);
  doc.text(`${t.school.teacherName}: ${schoolClass.teacherName}`, 110, 69);
  doc.text(`${t.school.parentName}: ${student.parentName} (${student.parentPhone})`, 110, 74);

  // Grades Table
  const rows = result.subjectDetails.map((d) => [
    d.subject.name,
    d.score !== null ? d.score.toFixed(2) : '—',
    d.subject.coefficient.toString(),
    d.score !== null ? d.weightedPoints.toFixed(2) : '—',
    d.classSubjectAvg !== null ? `${d.classSubjectAvg.toFixed(2)}/20` : '—',
    d.remark || '—',
  ]);

  autoTable(doc, {
    startY: 84,
    head: [
      [
        t.bulletins.subject,
        t.bulletins.grade,
        t.bulletins.coeff,
        t.bulletins.weighted,
        t.bulletins.classSubjectAvg,
        t.bulletins.remark,
      ],
    ],
    body: rows,
    styles: { fontSize: 8.5, cellPadding: 2.5, textColor: [15, 23, 42] },
    headStyles: { fillColor: CI_GREEN, textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [240, 249, 244] },
    columnStyles: {
      1: { halign: 'right', cellWidth: 18 },
      2: { halign: 'center', cellWidth: 15 },
      3: { halign: 'right', cellWidth: 20 },
      4: { halign: 'right', cellWidth: 24 },
    },
    margin: { left: 14, right: 14 },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 160;

  // Summary Stats Grid
  const summaryY = finalY + 8;
  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.rect(14, summaryY, pageWidth - 28, 34, 'FD');

  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'bold');
  doc.text(t.bulletins.termSummary, 18, summaryY + 7);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(
    `${t.bulletins.totalPoints}: ${result.totalWeightedPoints.toFixed(2)} / ${(result.totalCoefficients * 20).toFixed(0)}`,
    18,
    summaryY + 14
  );
  doc.text(
    `${t.bulletins.studentAvg}: ${result.averageOn20 !== null ? `${result.averageOn20.toFixed(2)} / 20` : '—'}`,
    18,
    summaryY + 20
  );
  doc.text(
    `${t.bulletins.rankLabel}: ${formatRank(result.rank, lang)} / ${result.totalStudents}`,
    18,
    summaryY + 26
  );

  doc.text(
    `${t.bulletins.classGeneralAvg}: ${stats.classAverage !== null ? `${stats.classAverage.toFixed(2)} / 20` : '—'}`,
    108,
    summaryY + 14
  );
  doc.text(
    `${t.bulletins.highestAvg}: ${stats.highestAverage !== null ? `${stats.highestAverage.toFixed(2)} / 20` : '—'}`,
    108,
    summaryY + 20
  );
  doc.text(
    `${t.bulletins.decision}: ${lang === 'fr' ? result.appreciation.fr : result.appreciation.en}`,
    108,
    summaryY + 26
  );

  // Signatures
  const sigY = Math.min(summaryY + 48, 265);
  doc.setFontSize(8.5);
  doc.text(t.bulletins.teacherSignature, 22, sigY);
  doc.text(schoolClass.teacherName, 22, sigY + 14);

  doc.text(t.bulletins.parentSignature, pageWidth / 2, sigY, { align: 'center' });

  doc.text(t.bulletins.directorSignature, pageWidth - 22, sigY, { align: 'right' });
  doc.text(school.directorName, pageWidth - 22, sigY + 14, { align: 'right' });
}

export async function exportStudentReportCardPDF(
  school: School,
  schoolClass: SchoolClass,
  result: StudentTermResult,
  stats: ClassStatistics,
  term: Term,
  lang: Language
) {
  const logos = await getPdfLogos();
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  drawReportCardPage(doc, school, schoolClass, result, stats, term, lang, logos);
  const safeName = `${result.student.lastName}_${result.student.firstName}_T${term}`.replace(/\s+/g, '_');
  doc.save(`Bulletin_${safeName}.pdf`);
}

export async function exportAllReportCardsPDF(
  school: School,
  schoolClass: SchoolClass,
  results: StudentTermResult[],
  stats: ClassStatistics,
  term: Term,
  lang: Language
) {
  if (results.length === 0) return;
  const logos = await getPdfLogos();
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  results.forEach((res, idx) => {
    if (idx > 0) doc.addPage();
    drawReportCardPage(doc, school, schoolClass, res, stats, term, lang, logos);
  });
  doc.save(`Bulletins_${schoolClass.name.replace(/\s+/g, '_')}_T${term}.pdf`);
}

export async function exportClassRosterPDF(
  school: School,
  schoolClass: SchoolClass,
  results: StudentTermResult[],
  stats: ClassStatistics,
  term: Term,
  lang: Language
) {
  const t = getTranslations(lang);
  const logos = await getPdfLogos();
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  drawOfficialBand(
    doc,
    logos,
    12,
    7,
    pageWidth - 24,
    18,
    [MINISTRY_LINE, school.drren, school.ief],
    [REPUBLIC_LINE, MOTTO_LINE, `Année scolaire ${school.academicYear}`]
  );

  doc.setFillColor(...CI_GREEN_DARK);
  doc.rect(12, 28, pageWidth - 24, 18, 'F');
  drawFlagStripe(doc, 12, 46, pageWidth - 24);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text(pdfSafe(joinParts([school.name, `${t.roster.title} (T${term})`], ' — ')), 16, 35.5);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.text(
    pdfSafe(`${joinParts([school.country, school.region], ' · ')} | ${t.common.classLabel}: ${schoolClass.name} | ${t.school.teacherName}: ${schoolClass.teacherName}`),
    16,
    41.5
  );

  const sorted = [...results].sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999));

  autoTable(doc, {
    startY: 51,
    head: [
      [
        t.grades.rank,
        t.school.matricule,
        `${t.school.lastName} & ${t.school.firstName}`,
        t.school.gender,
        t.school.dob,
        t.roster.t1,
        t.roster.t2,
        t.roster.t3,
        t.roster.annualAvg,
        t.grades.appreciation,
      ],
    ],
    body: sorted.map((r) => [
      formatRank(r.rank, lang),
      r.student.matricule,
      `${r.student.lastName.toUpperCase()} ${r.student.firstName}`,
      r.student.gender,
      r.student.dateOfBirth,
      r.termAverages.term1 !== null ? r.termAverages.term1.toFixed(2) : '—',
      r.termAverages.term2 !== null ? r.termAverages.term2.toFixed(2) : '—',
      r.termAverages.term3 !== null ? r.termAverages.term3.toFixed(2) : '—',
      r.termAverages.annual !== null ? r.termAverages.annual.toFixed(2) : '—',
      lang === 'fr' ? r.appreciation.fr : r.appreciation.en,
    ]),
    styles: { fontSize: 8.5, cellPadding: 2.2 },
    headStyles: { fillColor: CI_GREEN, textColor: [255, 255, 255] },
    margin: { left: 12, right: 12 },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 150;
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'bold');
  doc.text(
    `${t.bulletins.classGeneralAvg} (T${term}): ${stats.classAverage?.toFixed(2) ?? '—'}/20   |   ${t.dashboard.passRate}: ${stats.passRate}%   |   ${t.bulletins.highestAvg}: ${stats.highestAverage?.toFixed(2) ?? '—'}/20   |   ${t.bulletins.lowestAvg}: ${stats.lowestAverage?.toFixed(2) ?? '—'}/20`,
    12,
    finalY + 9
  );

  doc.save(`Liste_Classe_${schoolClass.name.replace(/\s+/g, '_')}_T${term}.pdf`);
}

export function exportClassRosterExcel(
  school: School,
  schoolClass: SchoolClass,
  subjects: Subject[],
  results: StudentTermResult[],
  stats: ClassStatistics,
  term: Term,
  lang: Language
) {
  const t = getTranslations(lang);
  const classSubjects = subjects.filter((s) => s.classId === schoolClass.id);
  const sorted = [...results].sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999));

  const headerMeta = [
    [school.name, `${school.country} - ${school.region}`],
    [school.drren, school.ief],
    [`${t.common.classLabel}: ${schoolClass.name}`, `${t.school.teacherName}: ${schoolClass.teacherName}`],
    [`${t.common.termLabel}: ${term}`, `${t.bulletins.classGeneralAvg}: ${stats.classAverage ?? '—'}/20`],
    [],
  ];

  const columns = [
    t.grades.rank,
    t.school.matricule,
    t.school.lastName,
    t.school.firstName,
    t.school.gender,
    t.school.dob,
    ...classSubjects.map((s) => `${s.name} (/${s.scale}, c.${s.coefficient})`),
    t.grades.totalWeighted,
    t.grades.average,
    t.roster.t1,
    t.roster.t2,
    t.roster.t3,
    t.roster.annualAvg,
    t.grades.appreciation,
  ];

  const dataRows = sorted.map((r) => [
    formatRank(r.rank, lang),
    r.student.matricule,
    r.student.lastName.toUpperCase(),
    r.student.firstName,
    r.student.gender,
    r.student.dateOfBirth,
    ...r.subjectDetails.map((sd) => (sd.score !== null ? sd.score : '')),
    r.totalWeightedPoints,
    r.averageOn20 ?? '',
    r.termAverages.term1 ?? '',
    r.termAverages.term2 ?? '',
    r.termAverages.term3 ?? '',
    r.termAverages.annual ?? '',
    lang === 'fr' ? r.appreciation.fr : r.appreciation.en,
  ]);

  const ws = XLSX.utils.aoa_to_sheet([...headerMeta, columns, ...dataRows]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, `${schoolClass.name}_T${term}`);

  // Summary sheet
  const summarySheet = XLSX.utils.aoa_to_sheet([
    [t.roster.title, schoolClass.name],
    [t.school.schoolName, school.name],
    [t.school.drren, school.drren],
    [t.school.ief, school.ief],
    [t.school.teacherName, schoolClass.teacherName],
    [t.roster.totalStudents, stats.totalStudents],
    [t.bulletins.classGeneralAvg, stats.classAverage ?? '—'],
    [t.bulletins.highestAvg, stats.highestAverage ?? '—'],
    [t.bulletins.lowestAvg, stats.lowestAverage ?? '—'],
    [t.dashboard.passRate, `${stats.passRate}%`],
  ]);
  XLSX.utils.book_append_sheet(wb, summarySheet, 'Summary');

  XLSX.writeFile(wb, `Classe_${schoolClass.name.replace(/\s+/g, '_')}_T${term}.xlsx`);
}

export function exportFeeReceiptPDF(
  school: School,
  schoolClass: SchoolClass | undefined,
  studentName: string,
  matricule: string,
  fee: TuitionFee,
  lang: Language
) {
  const t = getTranslations(lang);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a5' });
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(...CI_GREEN_DARK);
  doc.rect(10, 10, pageWidth - 20, 22, 'F');
  drawFlagStripe(doc, 10, 32, pageWidth - 20);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text(school.name, 14, 19);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.text(`${school.drren} · ${school.ief}`, 14, 26);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text(
    lang === 'fr' ? `REÇU DE PAIEMENT N° ${fee.receiptNumber || fee.id.slice(0, 8)}` : `PAYMENT RECEIPT #${fee.receiptNumber || fee.id.slice(0, 8)}`,
    14,
    42
  );

  autoTable(doc, {
    startY: 48,
    body: [
      [t.grades.student, `${studentName} (${matricule})`],
      [t.common.classLabel, schoolClass?.name ?? '—'],
      [t.fees.feeLabel, fee.label],
      [t.fees.amountDue, `${fee.amountDue.toLocaleString()} ${fee.currency}`],
      [t.fees.amountPaid, `${fee.amountPaid.toLocaleString()} ${fee.currency}`],
      [t.fees.balance, `${Math.max(0, fee.amountDue - fee.amountPaid).toLocaleString()} ${fee.currency}`],
      [t.fees.method, t.fees.methods[fee.method]],
      [t.fees.status, t.fees[fee.status]],
      ['Date', fee.paidAt || new Date().toISOString().slice(0, 10)],
    ],
    styles: { fontSize: 9.5, cellPadding: 3 },
    theme: 'grid',
    margin: { left: 10, right: 10 },
  });

  doc.save(`Recu_${fee.receiptNumber || fee.id}.pdf`);
}
