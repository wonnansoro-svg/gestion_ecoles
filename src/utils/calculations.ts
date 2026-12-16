import {
  ClassStatistics,
  Grade,
  GradeScale,
  Language,
  Student,
  StudentTermResult,
  Subject,
  SubjectScoreDetail,
  Term,
} from '../types';

export function normalizeTo20(score: number, scale: GradeScale): number {
  return scale === 20 ? score : (score * 20) / scale;
}

export function getAppreciation(avgOn20: number | null) {
  if (avgOn20 === null) {
    return { fr: 'Non évalué', en: 'Not Graded', tier: 'none' as const };
  }
  if (avgOn20 >= 16) {
    return { fr: 'Très Bien · Félicitations', en: 'High Honors · Excellent', tier: 'excellent' as const };
  }
  if (avgOn20 >= 14) {
    return { fr: 'Bien · Tableau d’Honneur', en: 'Honors · Good', tier: 'good' as const };
  }
  if (avgOn20 >= 12) {
    return { fr: 'Assez Bien · Encouragements', en: 'Commended · Above Avg', tier: 'average' as const };
  }
  if (avgOn20 >= 10) {
    return { fr: 'Passable · Moyen', en: 'Satisfactory · Pass', tier: 'pass' as const };
  }
  return { fr: 'Insuffisant · Doit progresser', en: 'Needs Improvement', tier: 'low' as const };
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

export function computeStudentRawTermAverage(
  studentId: string,
  classSubjects: Subject[],
  grades: Grade[],
  term: Term
): number | null {
  let totalWeighted = 0;
  let totalCoeff = 0;

  for (const subj of classSubjects) {
    const g = grades.find(
      (item) => item.studentId === studentId && item.subjectId === subj.id && item.term === term
    );
    if (g !== undefined) {
      const norm20 = normalizeTo20(g.score, g.scale);
      totalWeighted += norm20 * subj.coefficient;
      totalCoeff += subj.coefficient;
    }
  }

  if (totalCoeff === 0) return null;
  return Number((totalWeighted / totalCoeff).toFixed(2));
}

export function computeClassResults(
  students: Student[],
  subjects: Subject[],
  grades: Grade[],
  classId: string,
  term: Term
): { results: StudentTermResult[]; stats: ClassStatistics } {
  const classStudents = students.filter((s) => s.classId === classId);
  const classSubjects = subjects.filter((s) => s.classId === classId);
  const classGrades = grades.filter((g) => g.classId === classId);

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

    const subjectDetails: SubjectScoreDetail[] = classSubjects.map((subj) => {
      const g = classGrades.find(
        (item) => item.studentId === student.id && item.subjectId === subj.id && item.term === term
      );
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
        };
      }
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
      totalCoefficients > 0 ? Number((totalWeightedPoints / totalCoefficients).toFixed(2)) : null;

    const t1 = computeStudentRawTermAverage(student.id, classSubjects, classGrades, 1);
    const t2 = computeStudentRawTermAverage(student.id, classSubjects, classGrades, 2);
    const t3 = computeStudentRawTermAverage(student.id, classSubjects, classGrades, 3);
    const validTerms = [t1, t2, t3].filter((v): v is number => v !== null);
    const annual =
      validTerms.length > 0
        ? Number((validTerms.reduce((a, b) => a + b, 0) / validTerms.length).toFixed(2))
        : null;

    return {
      student,
      term,
      subjectDetails,
      totalWeightedPoints: Number(totalWeightedPoints.toFixed(2)),
      totalCoefficients: Number(totalCoefficients.toFixed(1)),
      averageOn20,
      appreciation: getAppreciation(averageOn20),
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

  // Global statistics
  const validAvgs = results
    .map((r) => r.averageOn20)
    .filter((v): v is number => v !== null);

  const tierCounts = { excellent: 0, good: 0, average: 0, pass: 0, low: 0 };
  for (const r of results) {
    if (r.appreciation.tier !== 'none') {
      tierCounts[r.appreciation.tier]++;
    }
  }

  const stats: ClassStatistics = {
    classAverage:
      validAvgs.length > 0
        ? Number((validAvgs.reduce((a, b) => a + b, 0) / validAvgs.length).toFixed(2))
        : null,
    highestAverage: validAvgs.length > 0 ? Math.max(...validAvgs) : null,
    lowestAverage: validAvgs.length > 0 ? Math.min(...validAvgs) : null,
    passRate:
      validAvgs.length > 0
        ? Math.round((validAvgs.filter((v) => v >= 10).length / validAvgs.length) * 100)
        : 0,
    evaluatedCount: validAvgs.length,
    totalStudents: classStudents.length,
    tierCounts,
  };

  return { results, stats };
}
