import jsPDF from 'jspdf';

/** Characters of the standard PDF fonts beyond Latin-1 (Windows-1252). */
const EXTRA = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');
/** Letters used in Ivorian and neighbouring languages, plus a few signs, that these fonts do not have. */
const NEAREST: Record<string, string> = {
  'ɔ': 'o', 'Ɔ': 'O', 'ɛ': 'e', 'Ɛ': 'E', 'ŋ': 'ng', 'Ŋ': 'Ng', 'ɲ': 'ny', 'Ɲ': 'Ny', 'ɩ': 'i', 'Ɩ': 'I', 'ʋ': 'u', 'Ʋ': 'U', 'ɓ': 'b', 'Ɓ': 'B', 'ɗ': 'd', 'Ɗ': 'D', 'ı': 'i', 'ł': 'l', 'Ł': 'L',
  '→': '>', '≥': '>=', '≤': '<=', '−': '-', '‑': '-',
};
const printable = (c: string) => c.charCodeAt(0) <= 0xff || EXTRA.has(c);

/** One missing character garbles its whole line: use the nearest letter instead. */
export function toPrintable(s: string): string {
  return Array.from(s.normalize('NFC'), (c) => {
    if (printable(c)) return c;
    if (NEAREST[c]) return NEAREST[c];
    if (/\s/.test(c)) return ' ';
    const base = Array.from(c.normalize('NFD')).filter((x) => !/\p{M}/u.test(x)).map((x) => NEAREST[x] ?? x).join('');
    return /\p{M}|\p{Cf}/u.test(c) ? '' : base && Array.from(base).every(printable) ? base : '?';
  }).join('');
}

type TextPayload = { text: string | string[] };
// Applies to every document, tables included.
(jsPDF.API as unknown as { events: [string, (p: TextPayload) => void][] }).events.push([
  'preProcessText',
  (p) => {
    if (typeof p.text === 'string') p.text = toPrintable(p.text);
    else if (Array.isArray(p.text)) p.text = p.text.map((t) => (typeof t === 'string' ? toPrintable(t) : t));
  },
]);
