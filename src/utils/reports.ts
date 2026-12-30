import { ClassStatistics, PublishedReport, School, SchoolClass, Student, StudentTermResult, Term } from '../types';

export function buildReports(school: School, cls: SchoolClass, results: StudentTermResult[], stats: ClassStatistics, term: Term, byName: string): PublishedReport[] {
  return results
    .filter((r) => r.averageOn20 !== null)
    .map((r) => ({
      // The year is part of the id: next year's first term must not overwrite this one.
      id: `${r.student.id}_${school.academicYear.replace(/[^a-zA-Z0-9]+/g, '-')}_t${term}`,
      ownerId: school.ownerId,
      schoolId: school.id,
      studentId: r.student.id,
      classId: cls.id,
      className: cls.name,
      classLevel: cls.level,
      teacherName: cls.teacherName,
      term,
      academicYear: school.academicYear,
      average: r.averageOn20,
      base: r.base,
      rank: r.rank,
      total: r.totalStudents,
      admitted: r.admitted,
      appreciation: r.appreciation.fr,
      totalPoints: r.totalWeightedPoints,
      totalCoefficients: r.totalCoefficients,
      classAverage: stats.classAverage,
      highest: stats.highestAverage,
      lowest: stats.lowestAverage,
      annual: r.termAverages.annual,
      subjects: r.subjectDetails.map((d) => ({
        name: d.subject.name,
        coefficient: d.subject.coefficient,
        scale: d.subject.scale,
        score: d.score,
        weighted: d.weightedPoints,
        classAverage: d.classSubjectAvg,
        remark: d.remark,
        details: d.details ?? [],
      })),
      publishedAtIso: new Date().toISOString(),
      publishedByName: byName,
    }));
}

/** Published report → shape used by the report card PDF. */
export function reportToResult(report: PublishedReport, student: Student): { cls: SchoolClass; result: StudentTermResult; stats: ClassStatistics } {
  const meta = { ownerId: report.ownerId, schoolId: report.schoolId };
  return {
    cls: { ...meta, id: report.classId, name: report.className, level: report.classLevel, teacherName: report.teacherName, academicYear: report.academicYear },
    result: {
      student,
      term: report.term,
      subjectDetails: report.subjects.map((s, i) => ({
        subject: { ...meta, id: String(i), classId: report.classId, name: s.name, coefficient: s.coefficient, scale: s.scale },
        score: s.score,
        normalizedOn20: null,
        weightedPoints: s.weighted,
        classSubjectAvg: s.classAverage,
        remark: s.remark,
        details: s.details,
      })),
      totalWeightedPoints: report.totalPoints,
      totalCoefficients: report.totalCoefficients,
      averageOn20: report.average,
      base: report.base,
      admitted: report.admitted,
      rank: report.rank,
      totalStudents: report.total,
      appreciation: { fr: report.appreciation, en: report.appreciation, min: null },
      termAverages: { term1: null, term2: null, term3: null, annual: report.annual },
    },
    stats: { classAverage: report.classAverage, highestAverage: report.highest, lowestAverage: report.lowest, passRate: 0, evaluatedCount: 0, totalStudents: report.total, base: report.base, admittedCount: 0, bands: [] },
  };
}
