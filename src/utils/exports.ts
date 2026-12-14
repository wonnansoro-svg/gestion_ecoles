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

function drawReportCardPage(
  doc: jsPDF,
  school: School,
  schoolClass: SchoolClass,
  result: StudentTermResult,
  stats: ClassStatistics,
  term: Term,
  lang: Language
) {
  const t = getTranslations(lang);
  const { student } = result;
  const pageWidth = doc.internal.pageSize.getWidth();

  // Official Administrative Header
  doc.setFillColor(15, 23, 42);
  doc.rect(14, 12, pageWidth - 28, 28, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`${school.country.toUpperCase()}  ·  ${school.region}`, 18, 19);
  doc.text(`${school.drren}  ·  ${school.ief}`, 18, 24);
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text(school.name, 18, 32);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`${school.academicYear}`, pageWidth - 18, 19, { align: 'right' });
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text(
    `${t.bulletins.officialHeader} — ${lang === 'fr' ? `Trimestre ${term}` : `Term ${term}`}`,
    pageWidth - 18,
    32,
    { align: 'right' }
  );

  // Student Info Box at Top of Report Card
  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.rect(14, 44, pageWidth - 28, 24, 'FD');

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text(`${student.lastName.toUpperCase()} ${student.firstName}`, 18, 52);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`${t.school.matricule}: ${student.matricule}`, 18, 58);
  doc.text(`${t.school.dob}: ${student.dateOfBirth || '—'}  (${student.gender})`, 18, 63);

  doc.text(`${t.common.classLabel}: ${schoolClass.name} (${schoolClass.level})`, 110, 52);
  doc.text(`${t.school.teacherName}: ${schoolClass.teacherName}`, 110, 58);
  doc.text(`${t.school.parentName}: ${student.parentName} (${student.parentPhone})`, 110, 63);

  // Grades Table
  const rows = result.subjectDetails.map((d) => [
    d.subject.name,
    `/${d.subject.scale}`,
    d.score !== null ? d.score.toFixed(2) : '—',
    d.subject.coefficient.toString(),
    d.score !== null ? d.weightedPoints.toFixed(2) : '—',
    d.classSubjectAvg !== null ? `${d.classSubjectAvg.toFixed(2)}/20` : '—',
    d.remark || '—',
  ]);

  autoTable(doc, {
    startY: 73,
    head: [
      [
        t.bulletins.subject,
        t.bulletins.scale,
        t.bulletins.grade,
        t.bulletins.coeff,
        t.bulletins.weighted,
        t.bulletins.classSubjectAvg,
        t.bulletins.remark,
      ],
    ],
    body: rows,
    styles: { fontSize: 8.5, cellPadding: 2.5, textColor: [15, 23, 42] },
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      1: { halign: 'center', cellWidth: 16 },
      2: { halign: 'right', cellWidth: 18 },
      3: { halign: 'center', cellWidth: 15 },
      4: { halign: 'right', cellWidth: 20 },
      5: { halign: 'right', cellWidth: 24 },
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

  // Term progression bar visual in PDF
  const progY = summaryY + 42;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(t.bulletins.progressionTitle, 14, progY);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `T1: ${result.termAverages.term1?.toFixed(2) ?? '—'}/20   ·   T2: ${result.termAverages.term2?.toFixed(2) ?? '—'}/20   ·   T3: ${result.termAverages.term3?.toFixed(2) ?? '—'}/20   ·   ${t.roster.annualAvg}: ${result.termAverages.annual?.toFixed(2) ?? '—'}/20`,
    14,
    progY + 6
  );

  // Signatures
  const sigY = Math.min(progY + 22, 265);
  doc.setFontSize(8.5);
  doc.text(t.bulletins.teacherSignature, 22, sigY);
  doc.text(schoolClass.teacherName, 22, sigY + 14);

  doc.text(t.bulletins.parentSignature, pageWidth / 2, sigY, { align: 'center' });

  doc.text(t.bulletins.directorSignature, pageWidth - 22, sigY, { align: 'right' });
  doc.text(school.directorName, pageWidth - 22, sigY + 14, { align: 'right' });
}

export function exportStudentReportCardPDF(
  school: School,
  schoolClass: SchoolClass,
  result: StudentTermResult,
  stats: ClassStatistics,
  term: Term,
  lang: Language
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  drawReportCardPage(doc, school, schoolClass, result, stats, term, lang);
  const safeName = `${result.student.lastName}_${result.student.firstName}_T${term}`.replace(/\s+/g, '_');
  doc.save(`Bulletin_${safeName}.pdf`);
}

export function exportAllReportCardsPDF(
  school: School,
  schoolClass: SchoolClass,
  results: StudentTermResult[],
  stats: ClassStatistics,
  term: Term,
  lang: Language
) {
  if (results.length === 0) return;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  results.forEach((res, idx) => {
    if (idx > 0) doc.addPage();
    drawReportCardPage(doc, school, schoolClass, res, stats, term, lang);
  });
  doc.save(`Bulletins_${schoolClass.name.replace(/\s+/g, '_')}_T${term}.pdf`);
}

export function exportClassRosterPDF(
  school: School,
  schoolClass: SchoolClass,
  results: StudentTermResult[],
  stats: ClassStatistics,
  term: Term,
  lang: Language
) {
  const t = getTranslations(lang);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(15, 23, 42);
  doc.rect(12, 10, pageWidth - 24, 22, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text(`${school.name} — ${t.roster.title}`, 16, 19);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `${school.country} · ${school.region} · ${school.drren} · ${school.ief} | ${t.common.classLabel}: ${schoolClass.name} | ${t.school.teacherName}: ${schoolClass.teacherName}`,
    16,
    27
  );

  const sorted = [...results].sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999));

  autoTable(doc, {
    startY: 37,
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
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255] },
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

  doc.setFillColor(15, 23, 42);
  doc.rect(10, 10, pageWidth - 20, 22, 'F');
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
