import jsPDF from 'jspdf';
import { describe, expect, it } from 'vitest';
import { toPrintable } from '../../src/utils/pdfText';

describe('texte des PDF', () => {
  it('garde le français intact', () => {
    const s = 'Cœur, Œuvre, ÉÈÀÇÊÎÔÛŸ « guillemets » – N° 12 · 5 € … l’élève';
    expect(toPrintable(s)).toBe(s);
    expect(toPrintable('E\u0301lodie')).toBe('Élodie');
  });
  it('remplace ce que la police ne sait pas écrire', () => {
    expect(toPrintable('Kɔnan Ŋgbè Ɛbɛ')).toBe('Konan Nggbè Ebe');
    expect(toPrintable('12\u202f000')).toBe('12 000');
    expect(toPrintable('Ẽɔ́ Ọla 😀')).toBe('Eo Ola ?');
  });
  it('s’applique à chaque document', () => {
    const doc = new jsPDF({ compress: false });
    doc.text(['Kɔnan', 'Ama'], 10, 10);
    expect(doc.output()).toContain('(Konan)');
  });
});
