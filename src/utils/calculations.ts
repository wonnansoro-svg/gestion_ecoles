import {
  AppreciationBand,
  ClassStatistics,
  Grade,
  GradeDetail,
  GradeScale,
  GradingConfig,
  Language,
  School,
  SchoolClass,
  Student,
  StudentTermResult,
  Subject,
  SubjectScoreDetail,
  Term,
} from '../types';
import { computePrimaryResults, DEFAULT_PASS_MARK, defaultDivisor, isPrimaryClass, primarySubjectScale } from './primary';

export function normalizeTo20(score: number, scale: GradeScale): number {
  return scale === 20 ? score : (score * 20) / scale;
}

export const DEFAULT_APPRECIATIONS: AppreciationBand[] = [
  { min: 16, label: 'Très Bien · Félicitations' },
  { min: 14, label: 'Bien · Tableau d’Honneur' },
  { min: 12, label: 'Assez Bien · Encouragements' },
  { min: 10, label: 'Passable · Moyen' },
  { min: 0, label: 'Insuffisant · Doit progresser' },
];

export const DEFAULT_GRADING: GradingConfig = {
  periodMode: 'trimestre',
  periodWeights: [1, 1, 1],
  passMark: 10,
  decimals: 2,
  missing: 'ignore',
  evaluationKinds: [
    { id: 'interro', label: 'Interrogation', weight: 1, scale: 20 },
    { id: 'devoir', label: 'Devoir surveillé', weight: 2, scale: 20 },
    { id: 'compo', label: 'Composition', weight: 3, scale: 20 },
  ],
  appreciations: DEFAULT_APPRECIATIONS,
  scales: [10, 20, 30, 40, 50, 100],
};

export function gradingOf(school: Pick<School, 'grading'> | undefined): GradingConfig {
  return { ...DEFAULT_GRADING, ...(school?.grading ?? {}) };
}

export function termsOf(school: Pick<School, 'grading'> | undefined): Term[] {
  return gradingOf(school).periodMode === 'semestre' ? [1, 2] : [1, 2, 3];
}

export function termLabel(school: Pick<School, 'grading'> | undefined, term: Term, lang: Language = 'fr'): string {
  if (gradingOf(school).periodMode === 'semestre') return lang === 'fr' ? `Semestre ${term}` : `Semester ${term}`;
  return lang === 'fr' ? `Trimestre ${term}` : `Term ${term}`;
}

export const termShort = (school: Pick<School, 'grading'> | undefined, term: Term) =>
  `${gradingOf(school).periodMode === 'semestre' ? 'S' : 'T'}${term}`;

export const roundTo = (v: number, digits: number) => Number((Math.round((v + Number.EPSILON) * 10 ** digits) / 10 ** digits).toFixed(digits));

const ENGLISH_LABELS: Record<string, string> = {
  'Très Bien · Félicitations': 'High Honors · Excellent',
  'Bien · Tableau d’Honneur': 'Honors · Good',
  'Assez Bien · Encouragements': 'Commended · Above Avg',
  'Passable · Moyen': 'Satisfactory · Pass',
  'Insuffisant · Doit progresser': 'Needs Improvement',
};

const sortedBands = (g: GradingConfig) => [...g.appreciations].sort((x, y) => y.min - x.min);

export function getAppreciation(avgOn20: number | null, grading: GradingConfig = DEFAULT_GRADING) {
  if (avgOn20 === null) return { fr: 'Non évalué', en: 'Not Graded', min: null };
  const bands = sortedBands(grading);
  const band = bands.find((x) => avgOn20 >= x.min) ?? bands[bands.length - 1];
  if (!band) return { fr: '', en: '', min: null };
  return { fr: band.label, en: ENGLISH_LABELS[band.label] ?? band.label, min: band.min };
}

/** Weighted annual average over the terms that have one. */
export function annualAverage(values: (number | null)[], grading: GradingConfig): number | null {
  const terms = grading.periodMode === 'semestre' ? values.slice(0, 2) : values;
  let sum = 0;
  let weights = 0;
  terms.forEach((v, i) => {
    const w = grading.periodWeights[i] ?? 1;
    if (v !== null && w > 0) {
      sum += v * w;
      weights += w;
    }
  });
  return weights > 0 ? roundTo(sum / weights, grading.decimals) : null;
}

/** "12,50 / 20", or the bare figure when the maximum is not a round number. */
export function formatAverage(value: number | null, base: number | null): string {
  if (value === null) return '—';
  return base ? `${value.toFixed(2)} / ${base}` : value.toFixed(2);
}

export function formatRank(rank: number | null, lang: Language): string {
  if (rank === null) return '—';
  if (lang === 'fr') {
    return rank === 1 ? '1er' : `${rank}e`;
  }
  const mod100 = rank % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${rank}th`;
  switch (rank % 10) {
    case 1:
      return `${rank}st`;
    case 2:
      return `${rank}nd`;
    case 3:
      return `${rank}rd`;
    default:
      return `${rank}th`;
  }
}

const gradeKey = (studentId: string, subjectId: string, term: Term) => `${studentId}::${subjectId}::${term}`;

/** Index of the grades: a whole school is computed at once on the head's dashboard. */
const indexGrades = (grades: Grade[]) =>
  new Map(grades.map((g) => [gradeKey(g.studentId, g.subjectId, g.term), g]));

function rawTermAverage(
  studentId: string,
  classSubjects: Subject[],
  grades: Map<string, Grade>,
  term: Term,
  grading: GradingConfig
): number | null {
  let totalWeighted = 0;
  let totalCoeff = 0;
  let graded = false;

  for (const subj of classSubjects) {
    const g = grades.get(gradeKey(studentId, subj.id, term));
    if (g !== undefined) {
      const norm20 = normalizeTo20(g.score, g.scale);
      totalWeighted += norm20 * subj.coefficient;
      totalCoeff += subj.coefficient;
      graded = true;
    } else if (grading.missing === 'zero') {
      totalCoeff += subj.coefficient;
    }
  }

  // Without a single grade the student is "not graded", even when missing grades count as 0.
  if (!graded || totalCoeff === 0) return null;
  return roundTo(totalWeighted / totalCoeff, grading.decimals);
}

export function computeClassResults(
  students: Student[],
  subjects: Subject[],
  grades: Grade[],
  classId: string,
  term: Term,
  grading: GradingConfig = DEFAULT_GRADING
): { results: StudentTermResult[]; stats: ClassStatistics } {
  const classStudents = students.filter((s) => s.classId === classId);
  const classSubjects = subjects.filter((s) => s.classId === classId);
  const subjectIds = new Set(classSubjects.map((s) => s.id));
  const classGrades = grades.filter((g) => g.classId === classId && subjectIds.has(g.subjectId));
  const gradeIndex = indexGrades(classGrades);

  // Per-subject class average on /20 for selected term
  const subjectClassAvgMap = new Map<string, number | null>();
  for (const subj of classSubjects) {
    const subjGrades = classGrades.filter((g) => g.subjectId === subj.id && g.term === term);
    if (subjGrades.length === 0) {
      subjectClassAvgMap.set(subj.id, null);
    } else {
      const sum = subjGrades.reduce((acc, g) => acc + normalizeTo20(g.score, g.scale), 0);
      subjectClassAvgMap.set(subj.id, Number((sum / subjGrades.length).toFixed(2)));
    }
  }

  const interim = classStudents.map((student) => {
    let totalWeightedPoints = 0;
    let totalCoefficients = 0;
    const countMissing =
      grading.missing === 'zero' && classGrades.some((g) => g.studentId === student.id && g.term === term);

    const subjectDetails: SubjectScoreDetail[] = classSubjects.map((subj) => {
      const g = gradeIndex.get(gradeKey(student.id, subj.id, term));
      if (g !== undefined) {
        const norm20 = normalizeTo20(g.score, g.scale);
        const weightedPoints = Number((norm20 * subj.coefficient).toFixed(2));
        totalWeightedPoints += weightedPoints;
        totalCoefficients += subj.coefficient;
        return {
          subject: subj,
          score: g.score,
          normalizedOn20: Number(norm20.toFixed(2)),
          weightedPoints,
          classSubjectAvg: subjectClassAvgMap.get(subj.id) ?? null,
          remark: g.remark || '',
          details: g.details,
        };
      }
      if (countMissing) totalCoefficients += subj.coefficient;
      return {
        subject: subj,
        score: null,
        normalizedOn20: null,
        weightedPoints: 0,
        classSubjectAvg: subjectClassAvgMap.get(subj.id) ?? null,
        remark: '',
      };
    });

    const averageOn20 =
      totalCoefficients > 0 ? roundTo(totalWeightedPoints / totalCoefficients, grading.decimals) : null;

    const t1 = rawTermAverage(student.id, classSubjects, gradeIndex, 1, grading);
    const t2 = rawTermAverage(student.id, classSubjects, gradeIndex, 2, grading);
    const t3 = rawTermAverage(student.id, classSubjects, gradeIndex, 3, grading);
    const annual = annualAverage([t1, t2, t3], grading);

    return {
      student,
      term,
      subjectDetails,
      totalWeightedPoints: Number(totalWeightedPoints.toFixed(2)),
      totalCoefficients: Number(totalCoefficients.toFixed(1)),
      averageOn20,
      base: 20,
      admitted: averageOn20 === null ? null : averageOn20 >= grading.passMark,
      appreciation: getAppreciation(averageOn20, grading),
      termAverages: { term1: t1, term2: t2, term3: t3, annual },
    };
  });

  // Rank calculation with tie support
  const rankedPool = interim
    .filter((r) => r.averageOn20 !== null)
    .sort((a, b) => (b.averageOn20 ?? 0) - (a.averageOn20 ?? 0));

  const rankByStudentId = new Map<string, number>();
  let currentRank = 1;
  rankedPool.forEach((item, idx) => {
    if (idx > 0 && item.averageOn20 === rankedPool[idx - 1].averageOn20) {
      rankByStudentId.set(item.student.id, rankByStudentId.get(rankedPool[idx - 1].student.id)!);
    } else {
      currentRank = idx + 1;
      rankByStudentId.set(item.student.id, currentRank);
    }
  });

  const results: StudentTermResult[] = interim.map((item) => ({
    ...item,
    rank: rankByStudentId.get(item.student.id) ?? null,
    totalStudents: classStudents.length,
  }));

  return { results, stats: buildStats(results, 20, grading) };
}

function buildStats(results: StudentTermResult[], base: number | null, grading: GradingConfig): ClassStatistics {
  const valid = results.map((r) => r.averageOn20).filter((v): v is number => v !== null);
  const admittedCount = results.filter((r) => r.admitted).length;
  return {
    classAverage: valid.length > 0 ? roundTo(valid.reduce((a, b) => a + b, 0) / valid.length, 2) : null,
    highestAverage: valid.length > 0 ? Math.max(...valid) : null,
    lowestAverage: valid.length > 0 ? Math.min(...valid) : null,
    passRate: valid.length > 0 ? Math.round((admittedCount / valid.length) * 100) : 0,
    evaluatedCount: valid.length,
    totalStudents: results.length,
    base,
    admittedCount,
    bands: sortedBands(grading).map((b) => ({
      ...b,
      count: results.filter((r) => r.averageOn20 !== null && r.appreciation.min === b.min).length,
    })),
  };
}

export interface ResultSource {
  school: School;
  classes: SchoolClass[];
  students: Student[];
  subjects: Subject[];
  grades: Grade[];
}

/**
 * Results of any class, with the rules that apply to it:
 * weighted average on 20 in secondary, TOTAL ÷ divisor in primary.
 */
export function classResults(
  data: ResultSource,
  classId: string,
  term: Term
): { results: StudentTermResult[]; stats: ClassStatistics } {
  const grading = gradingOf(data.school);
  const schoolClass = data.classes.find((c) => c.id === classId);
  if (!isPrimaryClass(schoolClass)) {
    return computeClassResults(data.students, data.subjects, data.grades, classId, term, grading);
  }

  const subjects = data.subjects.filter((s) => s.classId === classId);
  const divisor = schoolClass?.divisor && schoolClass.divisor > 0 ? schoolClass.divisor : defaultDivisor(subjects);
  const passMark = schoolClass?.passMark && schoolClass.passMark > 0 ? schoolClass.passMark : DEFAULT_PASS_MARK;
  const maxTotal = subjects.reduce((acc, s) => acc + primarySubjectScale(schoolClass, s) * (s.coefficient || 1), 0);
  const max = divisor > 0 ? maxTotal / divisor : 0;
  const base = max > 0 && Math.abs(max - Math.round(max)) < 0.005 ? Math.round(max) : null;

  const perTerm = ([1, 2, 3] as Term[]).map((t) =>
    computePrimaryResults(data.students, data.subjects, data.grades, classId, t, divisor, passMark)
  );
  const averageOf = (i: number, studentId: string) => {
    const v = perTerm[i].rows.find((r) => r.student.id === studentId)?.average ?? null;
    return v === null ? null : roundTo(v, 2);
  };
  const current = perTerm[term - 1];
  const subjectAverages = subjects.map((_, i) => {
    const vals = current.rows.map((r) => r.scores[i]).filter((v): v is number => v !== null);
    return vals.length > 0 ? roundTo(vals.reduce((a, b) => a + b, 0) / vals.length, 2) : null;
  });

  const results: StudentTermResult[] = current.rows.map((row) => {
    const averageOn20 = row.average === null ? null : roundTo(row.average, 2);
    const [t1, t2, t3] = [0, 1, 2].map((i) => averageOf(i, row.student.id));
    const on20 = averageOn20 !== null && max > 0 ? (averageOn20 * 20) / max : null;
    const grades = data.grades.filter((g) => g.studentId === row.student.id && g.term === term);
    return {
      student: row.student,
      term,
      subjectDetails: subjects.map((subject, i) => {
        const scale = primarySubjectScale(schoolClass, subject);
        const score = row.scores[i];
        const grade = grades.find((g) => g.subjectId === subject.id);
        return {
          subject: { ...subject, scale },
          score,
          normalizedOn20: score === null ? null : roundTo(normalizeTo20(score, scale), 2),
          weightedPoints: score === null ? 0 : roundTo(score * (subject.coefficient || 1), 2),
          classSubjectAvg: subjectAverages[i],
          remark: grade?.remark ?? '',
          details: grade?.details,
        };
      }),
      totalWeightedPoints: row.total ?? 0,
      totalCoefficients: divisor,
      averageOn20,
      base,
      admitted: row.admitted,
      rank: row.rank,
      totalStudents: current.rows.length,
      appreciation: {
        fr: row.average === null ? 'Non évalué' : row.observation,
        en: row.average === null ? 'Not Graded' : row.observation,
        min: getAppreciation(on20, grading).min,
      },
      termAverages: { term1: t1, term2: t2, term3: t3, annual: annualAverage([t1, t2, t3], grading) },
    };
  });
  return { results, stats: buildStats(results, base, grading) };
}

/** Average on the subject's scale from its assessments; null when the student has none. */
export function averageFromDetails(details: GradeDetail[], scale: GradeScale): number | null {
  let sum = 0;
  let weights = 0;
  for (const d of details) {
    if (d.scale > 0 && d.weight > 0) {
      sum += (d.score / d.scale) * d.weight;
      weights += d.weight;
    }
  }
  return weights > 0 ? roundTo((sum / weights) * scale, 2) : null;
}
