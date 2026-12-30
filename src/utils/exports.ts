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
} from '../types';
import { formatBirthDate } from './studentSearch';
import { formatAverage, formatRank, termLabel, termShort, termsOf } from './calculations';
import { getPdfLogos, PdfLogos } from './officialLogos';
import './pdfText';

// Côte d'Ivoire flag colours used on printed documents.
const CI_GREEN_DARK: [number, number, number] = [0, 69, 44];
const CI_GREEN: [number, number, number] = [0, 110, 67];
const CI_ORANGE: [number, number, number] = [247, 127, 0];
const CI_FLAG_GREEN: [number, number, number] = [0, 158, 96];

/** Thin orange – white – green band under a document header. */
export function drawFlagStripe(doc: jsPDF, x: number, y: number, width: number, height = 1.6) {
  const third = width / 3;
  doc.setFillColor(...CI_ORANGE);
  doc.rect(x, y, third, height, 'F');
  doc.setFillColor(255, 255, 255);
  doc.rect(x + third, y, third, height, 'F');
  doc.setFillColor(...CI_FLAG_GREEN);
  doc.rect(x + 2 * third, y, third, height, 'F');
}

/** Joins the non-empty parts (ignores blank and placeholder values). */
export const joinParts = (parts: (string | undefined | null)[], sep = ' · ') =>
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
  doc.text(pdfSafe(joinParts([school.country.toUpperCase(), school.region], '  ·  ')), school.logo ? 38 : 18, 38);
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  let nameX = 18;
  if (school.logo) {
    try {
      const { width, height } = doc.getImageProperties(school.logo);
      const k = 16 / Math.max(width, height);
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(16, 32, 18, 18, 1.5, 1.5, 'F');
      doc.addImage(school.logo, 17 + (16 - width * k) / 2, 33 + (16 - height * k) / 2, width * k, height * k, 'school-logo', 'FAST');
      nameX = 38;
    } catch {
      // An unreadable logo must not block the report card.
    }
  }
  doc.text(pdfSafe(school.name), nameX, 46, { maxWidth: 92 });

  doc.setFontSize(11);
  doc.text(pdfSafe(t.bulletins.officialHeader), pageWidth - 18, 39, { align: 'right' });
  doc.setFontSize(10);
  doc.setTextColor(255, 186, 102);
  doc.text(termLabel(school, term, lang), pageWidth - 18, 46, { align: 'right' });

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
  doc.text(`${t.school.dob}: ${student.dateOfBirth ? formatBirthDate(student.dateOfBirth, lang) : '—'}  (${student.gender})`, 18, 74);

  doc.text(`${t.common.classLabel}: ${schoolClass.name} (${schoolClass.level})`, 110, 63);
  doc.text(`${t.school.teacherName}: ${schoolClass.teacherName}`, 110, 69);
  doc.text(`${t.school.parentName}: ${joinParts([student.parentName, student.parentPhone], ' - ') || '—'}`, 110, 74);

  // Grades Table
  const rows = result.subjectDetails.map((d) => [
    d.subject.name,
    d.score !== null ? `${d.score.toFixed(2)}/${d.subject.scale}` : '—',
    d.subject.coefficient.toString(),
    d.score !== null ? d.weightedPoints.toFixed(2) : '—',
    d.classSubjectAvg !== null ? `${d.classSubjectAvg.toFixed(2)}${result.base === 20 ? '/20' : `/${d.subject.scale}`}` : '—',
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
      1: { halign: 'right', cellWidth: 22 },
      2: { halign: 'center', cellWidth: 15 },
      3: { halign: 'right', cellWidth: 20 },
      4: { halign: 'right', cellWidth: 24 },
    },
    // Column styles do not reach the header row.
    didParseCell: (d) => {
      if (d.section === 'head' && [1, 2, 3, 4].includes(d.column.index)) d.cell.styles.halign = d.column.index === 2 ? 'center' : 'right';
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
    `${t.bulletins.totalPoints}: ${result.totalWeightedPoints.toFixed(2)}${result.base ? ` / ${(result.totalCoefficients * result.base).toFixed(0)}` : ''}`,
    18,
    summaryY + 14
  );
  doc.text(
    `${t.bulletins.studentAvg}: ${formatAverage(result.averageOn20, result.base)}`,
    18,
    summaryY + 20
  );
  doc.text(
    `${t.bulletins.rankLabel}: ${formatRank(result.rank, lang)} / ${result.totalStudents}`,
    18,
    summaryY + 26
  );

  doc.text(
    `${t.bulletins.classGeneralAvg}: ${formatAverage(stats.classAverage, stats.base)}`,
    108,
    summaryY + 14
  );
  doc.text(
    `${t.bulletins.highestAvg}: ${formatAverage(stats.highestAverage, stats.base)}`,
    108,
    summaryY + 20
  );
  doc.text(
    pdfSafe(`${t.bulletins.decision}: ${lang === 'fr' ? result.appreciation.fr : result.appreciation.en}`),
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
  doc.text(pdfSafe(joinParts([school.name, `${t.roster.title} (${termShort(school, term)})`], ' — ')), 16, 35.5);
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
        ...termsOf(school).map((n) => `Moy. ${termShort(school, n)}`),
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
      ...termsOf(school).map((n) => r.termAverages[`term${n}`]?.toFixed(2) ?? '—'),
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
    ...termsOf(school).map((n) => `Moy. ${termShort(school, n)}`),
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
    ...termsOf(school).map((n) => r.termAverages[`term${n}`] ?? ''),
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
