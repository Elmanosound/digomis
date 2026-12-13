/** Photo choisie sur l'appareil → JPEG de 1000 px au plus, prêt à servir de pochette. */
export async function toCover(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, 1000 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fff'; // le JPEG n'a pas de transparence
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.9));
    if (blob) return blob;
  } catch {
    /* message ci-dessous */
  } finally {
    URL.revokeObjectURL(url);
  }
  throw new Error('Cette image est illisible : essayez un JPEG ou un PNG');
}
