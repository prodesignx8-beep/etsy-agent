import { AspectRatioOption } from '../types/etsy';

/**
 * Renders an SVG string onto a high-resolution HTML5 Canvas and triggers
 * a crisp PNG file download suitable for Etsy digital downloads.
 */
export async function downloadSvgAsPng(
  svgMarkup: string,
  aspectRatio: AspectRatioOption,
  filenameBase: string
): Promise<void> {
  const targetWidth = aspectRatio === '5:7' ? 1500 : 1080;
  const targetHeight = aspectRatio === '5:7' ? 2100 : 1920;

  const svgBlob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
  const blobUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Gagal merender gambar SVG ke PNG.'));
      image.src = blobUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context tidak tersedia di browser.');
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error('Gagal mengonversi canvas ke PNG.'));
        },
        'image/png',
        1.0
      );
    });

    const downloadUrl = URL.createObjectURL(pngBlob);
    const safeName = filenameBase
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60);

    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = `${safeName || 'etsy-invitation'}-${aspectRatio.replace(':', 'x')}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(downloadUrl);
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}
