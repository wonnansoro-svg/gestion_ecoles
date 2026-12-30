import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { School, SchoolClass, Subject, Term } from '../types';
import {
  formatPrimaryNumber,
  formatPrimaryRank,
  PrimaryRow,
  PrimarySheetSettings,
  PrimaryStats,
} from './primary';
import { getPdfLogos } from './officialLogos';
import './pdfText';

// Standard PDF fonts only cover WinAnsi: replace typographic apostrophes.
const pdfText = (s: string) => s.replace(/[’‘]/g, "'");

const fileSafe = (s: string) => s.replace(/[^\w-]+/g, '_');

interface PrimaryExportInput {
  school: School;
  schoolClass: SchoolClass;
  subjects: Subject[];
  rows: PrimaryRow[];
  stats: PrimaryStats;
  divisor: number;
  term: Term;
  settings: PrimarySheetSettings;
}

function fullName(row: PrimaryRow) {
  return `${row.student.lastName.toUpperCase()} ${row.student.firstName.toUpperCase()}`;
}

function statsLines(stats: PrimaryStats): [string, string][] {
  return [
    ['INSCRITS', String(stats.enrolled)],
    ['PRÉSENTS', String(stats.present)],
    ['ABSENTS', String(stats.absent)],
    ['ADMIS', String(stats.admitted)],
    ['REFUSÉS', String(stats.refused)],
    ['TAUX DE RÉUSSITE', stats.successRate === null ? '—' : `${formatPrimaryNumber(stats.successRate)} %`],
  ];
}

/** Printable class roster in the official primary-school layout (landscape A4). */
export async function exportPrimaryRosterPDF(input: PrimaryExportInput) {
  const { school, schoolClass, subjects, rows, stats, divisor, term, settings } = input;
  const logos = await getPdfLogos();
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const right = pageWidth / 2 + 25;

  // Official emblems: MEN logo top-left, national coat of arms top-right.
  let leftX = 16;
  if (logos.men) {
    const w = 22 * logos.men.ratio;
    doc.addImage(logos.men.data, 'PNG', 14, 7, w, 22, 'logo-men', 'FAST');
    leftX = 14 + w + 3;
  }
  if (logos.arms) {
    const w = 22 * logos.arms.ratio;
    doc.addImage(logos.arms.data, 'PNG', pageWidth - 14 - w, 7, w, 22, 'logo-arms', 'FAST');
  }

  doc.setTextColor(0, 0, 0);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(pdfText(`DRENET : ${school.drren}`), leftX, 16);
  doc.text(pdfText(`IEPP : ${school.ief}`), leftX, 21);
  doc.text(pdfText(`Secteur Pédagogique : ${settings.sector || '................'}`), leftX, 26);

  doc.setFont('helvetica', 'bold');
  doc.text(pdfText(settings.republic.toUpperCase()), right + 20, 16, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.text(pdfText(settings.motto), right + 20, 21, { align: 'center' });
  doc.text(pdfText(`Année scolaire : ${school.academicYear}`), right, 27);
  doc.text(pdfText(`École : ${school.name}`), right, 32);
  doc.text(pdfText(`Cours : ${schoolClass.name}`), right, 37);
  doc.text(pdfText(`Maître(sse) : ${schoolClass.teacherName}`), right, 42);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(
    pdfText(`LISTE DE CLASSE — RÉSULTATS DU TRIMESTRE ${term} (MOY = TOTAL ÷ ${formatPrimaryNumber(divisor)})`),
    pageWidth / 2,
    52,
    { align: 'center' }
  );

  autoTable(doc, {
    startY: 57,
    head: [[{ content: 'STATISTIQUES', colSpan: 2, styles: { halign: 'center' } }]],
    body: statsLines(stats),
    theme: 'grid',
    tableWidth: 70,
    margin: { left: 16 },
    styles: { fontSize: 8.5, cellPadding: 1.4, textColor: [0, 0, 0], lineColor: [0, 0, 0], lineWidth: 0.2 },
    headStyles: { fillColor: [255, 255, 255], textColor: [0, 0, 0], fontStyle: 'bold' },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 45 }, 1: { halign: 'center' } },
  });

  const afterStats =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 95;

  const head = [
    ['RANG', 'NOM ET PRÉNOMS', ...subjects.map((s) => (s.coefficient !== 1 ? `${s.name} (coef. ${formatPrimaryNumber(s.coefficient)})` : s.name)), 'TOTAL', 'MOY', 'Rang', 'Obsv'],
  ];
  const body = rows.map((r) => [
    r.rank === null ? '' : String(r.rank),
    fullName(r),
    ...r.scores.map((s) => formatPrimaryNumber(s)),
    formatPrimaryNumber(r.total),
    formatPrimaryNumber(r.average),
    r.present ? formatPrimaryRank(r.rank) : '',
    r.observation,
  ]);

  autoTable(doc, {
    startY: afterStats + 6,
    head,
    body: body.map((line) => line.map(pdfText)),
    theme: 'grid',
    margin: { left: 12, right: 12 },
    styles: {
      fontSize: 8,
      cellPadding: 1.3,
      halign: 'center',
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.2,
    },
    headStyles: { fillColor: [255, 255, 255], textColor: [0, 0, 0], fontStyle: 'bold', valign: 'middle' },
    columnStyles: { 1: { halign: 'left', cellWidth: 62 } },
    didParseCell: (data) => {
      // Girls' names in red, as on the official roster.
      if (data.section === 'body' && data.column.index === 1 && rows[data.row.index]?.student.gender === 'F') {
        data.cell.styles.textColor = [220, 38, 38];
      }
    },
  });

  let y = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 180) + 8;
  if (y > doc.internal.pageSize.getHeight() - 25) {
    doc.addPage();
    y = 20;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(pdfText(`Fait à ${settings.city || '................'} le ....................`), pageWidth / 2, y, {
    align: 'center',
  });
  doc.text(pdfText('Le Maître(sse)'), 30, y + 7);
  doc.text(pdfText("Le Directeur de l'école"), pageWidth / 2 + 10, y + 7);

  doc.save(`Liste_Primaire_${fileSafe(schoolClass.name)}_T${term}.pdf`);
}

/** Same roster as an Excel workbook (formulas are not needed: values are pre-computed). */
export function exportPrimaryRosterExcel(input: PrimaryExportInput) {
  const { school, schoolClass, subjects, rows, stats, divisor, term, settings } = input;

  const header: (string | number)[][] = [
    [`DRENET : ${school.drren}`, '', '', '', '', '', settings.republic.toUpperCase()],
    [`IEPP : ${school.ief}`, '', '', '', '', '', settings.motto],
    [`Secteur Pédagogique : ${settings.sector}`, '', '', '', '', '', `Année scolaire : ${school.academicYear}`],
    ['', '', '', '', '', '', `École : ${school.name}`],
    ['', '', '', '', '', '', `Cours : ${schoolClass.name}`],
    [],
    [`LISTE DE CLASSE — RÉSULTATS DU TRIMESTRE ${term} (MOY = TOTAL ÷ ${formatPrimaryNumber(divisor)})`],
    [],
    ['STATISTIQUES'],
    ...statsLines(stats),
    [],
  ];

  const columns = ['RANG', 'NOM ET PRÉNOMS', 'MATRICULE', ...subjects.map((s) => (s.coefficient !== 1 ? `${s.name} (coef. ${formatPrimaryNumber(s.coefficient)})` : s.name)), 'TOTAL', 'MOY', 'Rang', 'Obsv'];
  const dataRows = rows.map((r) => [
    r.rank ?? '',
    fullName(r),
    r.student.matricule,
    ...r.scores.map((s) => (s === null ? '' : s)),
    r.total ?? '',
    r.average ?? '',
    r.present ? formatPrimaryRank(r.rank) : '',
    r.observation,
  ]);

  const footer = [
    [],
    [`Fait à ${settings.city || '................'} le ....................`],
    ['Le Maître(sse)', '', '', '', '', '', "Le Directeur de l'école"],
  ];

  const ws = XLSX.utils.aoa_to_sheet([...header, columns, ...dataRows, ...footer]);
  ws['!cols'] = [{ wch: 6 }, { wch: 36 }, { wch: 14 }, ...subjects.map(() => ({ wch: 9 })), { wch: 8 }, { wch: 8 }, { wch: 9 }, { wch: 14 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, `${schoolClass.name}_T${term}`.slice(0, 31));
  XLSX.writeFile(wb, `Liste_Primaire_${fileSafe(schoolClass.name)}_T${term}.xlsx`);
}
