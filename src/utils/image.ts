/** Shrinks a logo to fit 320 px and returns a small PNG data URL, stored with the school. */
export async function logoToDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Choisissez une image (PNG ou JPG).');
  if (file.size > 10 * 1024 * 1024) throw new Error('Image trop lourde : 10 Mo au maximum.');
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode().catch(() => {
      throw new Error('Image illisible : essayez un autre fichier.');
    });
    for (const size of [320, 240, 160]) {
      const ratio = Math.min(1, size / Math.max(img.naturalWidth || size, img.naturalHeight || size));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round((img.naturalWidth || size) * ratio));
      canvas.height = Math.max(1, Math.round((img.naturalHeight || size) * ratio));
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL('image/png');
      if (data.length < 300_000) return data;
    }
    throw new Error('Logo trop détaillé : essayez une image plus simple.');
  } finally {
    URL.revokeObjectURL(url);
  }
}
