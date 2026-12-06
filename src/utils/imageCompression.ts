export interface CompressedImageResult {
  base64: string;
  mimeType: string;
  previewUrl: string;
  thumbnailDataUrl: string;
  sizeKb: number;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not read this image file."));
    img.src = src;
  });
}

function drawResizedJpeg(
  img: HTMLImageElement,
  maxSide: number,
  quality: number
): string {
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas image processing is unavailable in this browser.");
  }
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL("image/jpeg", quality);
}

export async function compressFieldImage(
  file: File
): Promise<CompressedImageResult> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl);
    const fullDataUrl = drawResizedJpeg(img, 960, 0.78);
    const thumbnailDataUrl = drawResizedJpeg(img, 240, 0.62);

    const commaIndex = fullDataUrl.indexOf(",");
    const base64 = commaIndex >= 0 ? fullDataUrl.slice(commaIndex + 1) : fullDataUrl;
    const sizeKb = Math.max(1, Math.round((base64.length * 3) / 4 / 1024));

    return {
      base64,
      mimeType: "image/jpeg",
      previewUrl: fullDataUrl,
      thumbnailDataUrl,
      sizeKb,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
