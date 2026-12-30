import { describe, expect, it } from 'vitest';
import { annualAverage, averageFromDetails, classResults, DEFAULT_GRADING, getAppreciation } from '../../src/utils/calculations';
import { gradeGroupOf, subjectPresets } from '../../src/utils/presets';
import { generateAccessCode, isStrongCode, normalizeCode } from '../../src/utils/roles';

const g = (studentId: string, subjectId: string, score: number, term = 1, scale = 20) => ({ studentId, subjectId, classId: 'c', term, score, scale, remark: '' });
const data = (over = {}) =>
  ({
    school: { grading: undefined },
    classes: [{ id: 'c', name: '6e A', level: 'Collège' }],
    students: ['a', 'b', 'z'].map((id) => ({ id, classId: 'c', firstName: id, lastName: id })),
    subjects: [{ id: 'm', classId: 'c', name: 'Maths', coefficient: 3, scale: 20 }, { id: 'f', classId: 'c', name: 'Français', coefficient: 1, scale: 10 }],
    grades: [g('a', 'm', 12), g('a', 'f', 8, 1, 10), g('b', 'm', 9)],
    ...over,
  }) as never;
const byId = (r: ReturnType<typeof classResults>, id: string) => r.results.find((x) => x.student.id === id)!;

describe('secondaire', () => {
  it('moyenne pondérée, rang et admis', () => {
    const r = classResults(data(), 'c', 1);
    expect(byId(r, 'a').averageOn20).toBe(13); // (12×3 + 16×1) / 4
    expect(byId(r, 'b')).toMatchObject({ averageOn20: 9, rank: 2, admitted: false });
    expect(byId(r, 'z')).toMatchObject({ averageOn20: null, rank: null, admitted: null });
    expect(r.stats).toMatchObject({ evaluatedCount: 2, passRate: 50, classAverage: 11 });
  });
  it('note manquante comptée 0 si l’école le choisit, sauf élève jamais noté', () => {
    const r = classResults(data({ school: { grading: { missing: 'zero' } } }), 'c', 1);
    expect(byId(r, 'b').averageOn20).toBe(6.75);
    expect(byId(r, 'b').termAverages.term1).toBe(6.75);
    expect(byId(r, 'z').averageOn20).toBeNull();
  });
  it('seuil de réussite et appréciations personnalisés', () => {
    const r = classResults(data({ school: { grading: { passMark: 9, appreciations: [{ min: 9, label: 'OK' }, { min: 0, label: 'KO' }] } } }), 'c', 1);
    expect(byId(r, 'b')).toMatchObject({ admitted: true, appreciation: { fr: 'OK' } });
    expect(r.stats.bands.map((b) => b.count)).toEqual([2, 0]);
  });
  it('moyenne annuelle avec poids des périodes', () => {
    expect(annualAverage([10, 12, 14], DEFAULT_GRADING)).toBe(12);
    expect(annualAverage([10, 12, 14], { ...DEFAULT_GRADING, periodWeights: [1, 2, 2] })).toBe(12.4);
    expect(annualAverage([10, null, 14], { ...DEFAULT_GRADING, periodWeights: [1, 2, 2] })).toBe(12.67);
    expect(annualAverage([10, 14, 20], { ...DEFAULT_GRADING, periodMode: 'semestre' })).toBe(12);
  });
  it('moyenne d’une matière depuis ses devoirs', () => {
    const d = (score: number, scale: number, weight: number) => ({ label: '', score, scale, weight });
    expect(averageFromDetails([d(5, 10, 1), d(16, 20, 2)], 20)).toBe(14);
    expect(averageFromDetails([], 20)).toBeNull();
  });
  it('appréciation par défaut', () => expect(getAppreciation(14).fr).toMatch(/Tableau d’Honneur/));
});

describe('primaire', () => {
  const primary = data({
    classes: [{ id: 'c', name: 'CM2 A', level: 'Primaire', divisor: 7, passMark: 5 }],
    subjects: [{ id: 'm', classId: 'c', name: 'MATH', coefficient: 1, scale: 50 }, { id: 'd', classId: 'c', name: 'DICT', coefficient: 1, scale: 20 }],
    grades: [g('a', 'm', 40, 1, 50), g('a', 'd', 16), g('b', 'm', 20, 1, 50)],
  });
  it('TOTAL ÷ diviseur, base /10, absents non classés', () => {
    const r = classResults(primary, 'c', 1);
    expect(byId(r, 'a')).toMatchObject({ averageOn20: 8, base: 10, admitted: true, rank: 1 });
    expect(byId(r, 'b')).toMatchObject({ averageOn20: 2.86, admitted: false });
    expect(byId(r, 'z').averageOn20).toBeNull();
    expect(r.stats.passRate).toBe(50);
  });
});

describe('codes et niveaux', () => {
  it('codes lisibles et normalisés', () => {
    const c = generateAccessCode('teacher');
    expect(c).toMatch(/^ENS-[2-9A-Z]{4}-[2-9A-Z]{4}$/);
    expect(normalizeCode(c.toLowerCase().replace(/-/g, ' '))).toBe(c);
    expect(isStrongCode('PAR-1234')).toBe(false);
  });
  it('niveau d’une classe', () => {
    const lv = (name: string, level = 'Collège') => gradeGroupOf({ name, level } as never);
    expect([lv('6ème A'), lv('3e 2'), lv('Tle D', 'Lycée'), lv('Terminale A'), lv('1ère C'), lv('2nde C'), lv('CM2 B', 'Primaire')]).toEqual(['6e', '3e', 'Tle', 'Tle', '1ère', '2nde', 'CM2']);
    expect(subjectPresets('2nde A').some((s) => s.name === 'Philosophie')).toBe(false);
    expect(subjectPresets('CM2').find((s) => s.name === 'DICT')?.scale).toBe(20);
  });
});
