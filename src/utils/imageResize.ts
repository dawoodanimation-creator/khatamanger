const MAX_QR_BYTES = 200 * 1024;
const MAX_QR_DIM = 360;

/**
 * Resize an image File client-side to fit within MAX_QR_DIM and MAX_QR_BYTES (~200KB).
 * Returns a data URL (image/jpeg or image/png).
 */
export async function resizeQrImageFile(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Failed to read image'));
    };
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Invalid image'));
    el.src = dataUrl;
  });

  const scale = Math.min(1, MAX_QR_DIM / Math.max(img.width || 1, img.height || 1));
  const w = Math.max(1, Math.round((img.width || MAX_QR_DIM) * scale));
  const h = Math.max(1, Math.round((img.height || MAX_QR_DIM) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);

  let quality = 0.85;
  let out = canvas.toDataURL('image/jpeg', quality);
  while (out.length > MAX_QR_BYTES * 1.37 && quality > 0.3) {
    quality -= 0.15;
    out = canvas.toDataURL('image/jpeg', quality);
  }
  return out;
}
