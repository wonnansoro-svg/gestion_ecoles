import armsUrl from '../assets/logos/armoiries-ci.png';
import menUrl from '../assets/logos/logo-men.png';

/** Official emblems printed on report cards and class lists. */
export const OFFICIAL_LOGO_URLS = {
  /** Armoiries de la République de Côte d'Ivoire. */
  arms: armsUrl,
  /** Logo du Ministère de l'Éducation Nationale. */
  men: menUrl,
} as const;

export interface PdfLogo {
  /** PNG data URL, ready for jsPDF.addImage. */
  data: string;
  /** Width divided by height. */
  ratio: number;
}

export interface PdfLogos {
  arms: PdfLogo | null;
  men: PdfLogo | null;
}

async function loadPdfLogo(url: string): Promise<PdfLogo | null> {
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const blob = await response.blob();
    const data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
    const image = new Image();
    image.src = data;
    await image.decode();
    return { data, ratio: image.naturalWidth / Math.max(1, image.naturalHeight) };
  } catch {
    // A missing logo must never block an export: the document is produced without it.
    return null;
  }
}

let logosPromise: Promise<PdfLogos> | null = null;

/** Loads both logos once (they are bundled and precached, so this also works offline). */
export function getPdfLogos(): Promise<PdfLogos> {
  if (!logosPromise) {
    logosPromise = Promise.all([loadPdfLogo(OFFICIAL_LOGO_URLS.arms), loadPdfLogo(OFFICIAL_LOGO_URLS.men)]).then(
      ([arms, men]) => ({ arms, men })
    );
  }
  return logosPromise;
}
