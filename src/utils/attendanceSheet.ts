import jsPDF from 'jspdf';
import autoTable, { CellDef } from 'jspdf-autotable';
import { AttendanceRecord, School, SchoolClass, Student } from '../types';
import { drawOfficialBand, joinParts, MINISTRY_LINE, MOTTO_LINE, pdfSafe, REPUBLIC_LINE } from './exports';
import { getPdfLogos } from './officialLogos';
import { isPrimaryClass } from './primary';
import './pdfText';

export type AttendanceSheetPeriod = 'month' | 'week';

export interface AttendanceSheetOptions {
  period: AttendanceSheetPeriod;
  /** 'YYYY-MM' for a month, any 'YYYY-MM-DD' of the week for a week. */
  anchor: string;
  includeSaturday: boolean;
  /** Pre-fill A / R from the absences and late arrivals already recorded. */
  prefill: boolean;
}

export interface SheetDay {
  /** 'YYYY-MM-DD' (local date). */
  iso: string;
  date: Date;
}

const pad = (n: number) => String(n).padStart(2, '0');
const toIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const DAY_LETTERS = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
const DAY_SHORT = ['Dim.', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];

function parseIsoDate(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(iso);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, m[3] ? Number(m[3]) : 1);
  return Number.isNaN(d.getTime()) ? null : d;
}

const isSchoolDay = (d: Date, includeSaturday: boolean) =>
  d.getDay() >= 1 && d.getDay() <= (includeSaturday ? 6 : 5);

/** School days covered by the sheet: every weekday of the month, or Monday → Friday/Saturday of the week. */
export function buildSheetDays(period: AttendanceSheetPeriod, anchor: string, includeSaturday: boolean): SheetDay[] {
  const start = parseIsoDate(anchor);
  if (!start) return [];
  const days: SheetDay[] = [];
  if (period === 'month') {
    const month = start.getMonth();
    for (let d = new Date(start.getFullYear(), month, 1); d.getMonth() === month; d.setDate(d.getDate() + 1)) {
      if (isSchoolDay(d, includeSaturday)) days.push({ iso: toIso(d), date: new Date(d) });
    }
  } else {
    const monday = new Date(start);
    monday.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    for (let i = 0; i < (includeSaturday ? 6 : 5); i++) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      days.push({ iso: toIso(d), date: d });
    }
  }
  return days;
}

function periodTitle(period: AttendanceSheetPeriod, days: SheetDay[]): string {
  if (days.length === 0) return '';
  if (period === 'month') {
    return `MOIS DE ${days[0].date.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }).toUpperCase()}`;
  }
  const fmt = (d: Date) => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  return `SEMAINE DU ${fmt(days[0].date).toUpperCase()} AU ${fmt(days[days.length - 1].date).toUpperCase()}`;
}

const sortStudents = (students: Student[]) =>
  [...students].sort((a, b) =>
    `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`, 'fr', { sensitivity: 'base' })
  );

const markFor = (record: AttendanceRecord | undefined) =>
  record?.status === 'absent' ? 'A' : record?.status === 'late' ? 'R' : '';

/** Printable attendance sheet (landscape A4) with the official letterhead and logos. */
export async function exportAttendanceSheetPDF(
  school: School,
  schoolClass: SchoolClass,
  students: Student[],
  attendance: AttendanceRecord[],
  options: AttendanceSheetOptions
) {
  const days = buildSheetDays(options.period, options.anchor, options.includeSaturday);
  if (days.length === 0 || students.length === 0) return;

  const logos = await getPdfLogos();
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 10;
  const primary = isPrimaryClass(schoolClass);
  const weekly = options.period === 'week';

  drawOfficialBand(
    doc,
    logos,
    margin,
    6,
    pageWidth - 2 * margin,
    18,
    primary
      ? [MINISTRY_LINE, school.drren ? `DRENET : ${school.drren}` : '', school.ief ? `IEPP : ${school.ief}` : '']
      : [MINISTRY_LINE, school.drren, school.ief],
    [REPUBLIC_LINE, MOTTO_LINE, `Année scolaire ${school.academicYear}`]
  );

  // Title + class information
  doc.setTextColor(0, 69, 44);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('FEUILLE DE PRÉSENCE', pageWidth / 2, 31, { align: 'center' });
  doc.setFontSize(10);
  doc.setTextColor(194, 94, 0);
  doc.text(pdfSafe(periodTitle(options.period, days)), pageWidth / 2, 36.5, { align: 'center' });

  const sorted = sortStudents(students);
  const girls = sorted.filter((s) => s.gender === 'F').length;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    pdfSafe(
      joinParts(
        [
          school.name && `École : ${school.name}`,
          `Classe : ${schoolClass.name}`,
          schoolClass.teacherName && `${primary ? 'Maître(sse)' : 'Professeur principal'} : ${schoolClass.teacherName}`,
          `Effectif : ${sorted.length} (G : ${sorted.length - girls} · F : ${girls})`,
        ],
        '     |     '
      )
    ),
    pageWidth / 2,
    42,
    { align: 'center' }
  );

  // Header rows
  const fixedHead: CellDef[] = [
    { content: 'N°', rowSpan: 2 },
    { content: 'MATRICULE', rowSpan: 2 },
    { content: 'NOM ET PRÉNOMS', rowSpan: 2 },
    { content: 'SEXE', rowSpan: 2 },
  ];
  const totalsHead: CellDef[] = [
    { content: 'ABS.', rowSpan: 2 },
    { content: 'RET.', rowSpan: 2 },
  ];
  const head: CellDef[][] = weekly
    ? [
        [
          ...fixedHead,
          ...days.map(
            (d): CellDef => ({
              content: `${DAY_SHORT[d.date.getDay()]} ${pad(d.date.getDate())}/${pad(d.date.getMonth() + 1)}`,
              colSpan: 2,
            })
          ),
          ...totalsHead,
        ],
        days.flatMap((): CellDef[] => [{ content: 'Matin' }, { content: 'Soir' }]),
      ]
    : [
        [...fixedHead, ...days.map((d): CellDef => ({ content: DAY_LETTERS[d.date.getDay()] })), ...totalsHead],
        days.map((d): CellDef => ({ content: String(d.date.getDate()) })),
      ];

  const recordsByKey = new Map<string, AttendanceRecord>();
  if (options.prefill) {
    const dayIsos = new Set(days.map((d) => d.iso));
    attendance.forEach((a) => {
      if (dayIsos.has(a.date)) recordsByKey.set(`${a.studentId}|${a.date}`, a);
    });
  }

  const absentsPerDay = days.map(() => 0);
  const body: CellDef[][] = sorted.map((s, index) => {
    let absences = 0;
    let lates = 0;
    const dayCells = days.flatMap((d, dayIndex): CellDef[] => {
      const mark = markFor(recordsByKey.get(`${s.id}|${d.iso}`));
      if (mark === 'A') {
        absences++;
        absentsPerDay[dayIndex]++;
      }
      if (mark === 'R') lates++;
      const styles = mark ? { fontStyle: 'bold' as const, textColor: mark === 'A' ? ([200, 30, 30] as [number, number, number]) : ([194, 94, 0] as [number, number, number]) } : {};
      // A recorded absence covers the whole day: span both half-day boxes on the weekly sheet.
      if (weekly) return mark ? [{ content: mark, colSpan: 2, styles }] : [{ content: '' }, { content: '' }];
      return [{ content: mark, styles }];
    });
    return [
      { content: String(index + 1) },
      { content: s.matricule },
      { content: `${s.lastName.toUpperCase()} ${s.firstName}` },
      { content: s.gender },
      ...dayCells,
      { content: options.prefill && absences ? String(absences) : '' },
      { content: options.prefill && lates ? String(lates) : '' },
    ];
  });

  body.push([
    { content: 'TOTAL DES ABSENTS DU JOUR', colSpan: 4, styles: { fontStyle: 'bold', halign: 'right' } },
    ...days.map(
      (_, i): CellDef => ({
        content: options.prefill && absentsPerDay[i] ? String(absentsPerDay[i]) : '',
        colSpan: weekly ? 2 : 1,
        styles: { fontStyle: 'bold' },
      })
    ),
    { content: '', colSpan: 2 },
  ]);

  // Column widths: identity columns fixed, day boxes share the rest.
  const usable = pageWidth - 2 * margin;
  const fixed = { num: 8, matricule: 24, name: weekly ? 62 : 52, sex: 10, total: 10 };
  const dayColumns = weekly ? days.length * 2 : days.length;
  const dayWidth =
    (usable - fixed.num - fixed.matricule - fixed.name - fixed.sex - 2 * fixed.total) / Math.max(1, dayColumns);
  const columnStyles: Record<number, { cellWidth: number; halign?: 'left' | 'center' }> = {
    0: { cellWidth: fixed.num },
    1: { cellWidth: fixed.matricule },
    2: { cellWidth: fixed.name, halign: 'left' },
    3: { cellWidth: fixed.sex },
  };
  for (let i = 0; i < dayColumns; i++) columnStyles[4 + i] = { cellWidth: dayWidth };
  columnStyles[4 + dayColumns] = { cellWidth: fixed.total };
  columnStyles[5 + dayColumns] = { cellWidth: fixed.total };

  const bodyFontSize = sorted.length > 45 ? 7 : 8;
  autoTable(doc, {
    startY: 46,
    head,
    body,
    theme: 'grid',
    margin: { left: margin, right: margin, top: 14, bottom: 28 },
    styles: {
      fontSize: bodyFontSize,
      cellPadding: { top: 1.4, bottom: 1.4, left: 1, right: 1 },
      halign: 'center',
      valign: 'middle',
      textColor: [15, 23, 42],
      lineColor: [120, 130, 140],
      lineWidth: 0.15,
      minCellHeight: 6,
    },
    headStyles: {
      fillColor: [0, 110, 67],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: weekly ? 7.5 : 7,
      lineColor: [255, 255, 255],
      lineWidth: 0.15,
    },
    alternateRowStyles: { fillColor: [240, 249, 244] },
    columnStyles,
    didParseCell: (data) => {
      // Girls' names in red, as on the official class lists.
      if (data.section === 'body' && data.column.index === 2 && sorted[data.row.index]?.gender === 'F') {
        data.cell.styles.textColor = [200, 30, 30];
      }
    },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 150;
  let footerY = finalY + 6;
  if (footerY > pageHeight - 26) {
    doc.addPage();
    footerY = 20;
  }
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(
    weekly
      ? 'Légende : cocher la case si présent · A : absent · R : retard · une case par demi-journée (matin / soir).'
      : 'Légende : cocher la case si présent · A : absent · R : retard.',
    margin,
    footerY
  );
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('Fait à ................................ le ................................', pageWidth / 2, footerY + 7, {
    align: 'center',
  });
  doc.text(primary ? 'Le Maître(sse)' : "L'Enseignant(e)", margin + 20, footerY + 14);
  doc.text(primary ? "Le Directeur de l'école" : "Le Chef d'Établissement", pageWidth - margin - 20, footerY + 14, {
    align: 'right',
  });

  // Page numbers
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      pdfSafe(`${schoolClass.name} — Feuille de présence — page ${p} / ${pages}`),
      pageWidth - margin,
      pageHeight - 6,
      { align: 'right' }
    );
  }

  const suffix = options.period === 'month' ? days[0].iso.slice(0, 7) : `semaine_${days[0].iso}`;
  doc.save(`Feuille_presence_${schoolClass.name.replace(/[^\w-]+/g, '_')}_${suffix}.pdf`);
}
