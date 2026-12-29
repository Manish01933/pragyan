import type { HomeworkAttachment } from '../types/classroom';

export interface ReadAttachmentResult {
  attachment: HomeworkAttachment;
  previewUrl: string | null;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Failed to read the selected file.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image file.'));
    img.src = src;
  });
}

/**
 * Compresses large mobile camera/gallery photos to sharp, lightweight JPEGs (~150-350 KB)
 * so uploads and AI vision extraction finish quickly over mobile networks.
 * PDFs are returned intact without modification.
 */
export async function readFileAsOptimizedAttachment(
  file: File,
  options: { maxDim?: number; quality?: number } = {}
): Promise<ReadAttachmentResult> {
  const lowerName = (file.name || '').toLowerCase();
  const lowerType = (file.type || '').toLowerCase();
  const rawDataUrl = await readFileAsDataUrl(file);
  const rawBase64 = rawDataUrl.includes(',') ? rawDataUrl.split(',')[1] : '';
  if (!rawBase64) {
    throw new Error('Could not read the selected file.');
  }

  const isPdf =
    lowerType === 'application/pdf' ||
    lowerType === 'application/x-pdf' ||
    lowerName.endsWith('.pdf') ||
    rawBase64.startsWith('JVBERi0');
  const isImage =
    !isPdf &&
    (lowerType.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|heic|heif)$/i.test(lowerName));
  const normalizedImgMime =
    lowerType === 'image/jpg'
      ? 'image/jpeg'
      : lowerType.startsWith('image/')
      ? lowerType
      : lowerName.endsWith('.png')
      ? 'image/png'
      : lowerName.endsWith('.webp')
      ? 'image/webp'
      : 'image/jpeg';

  if (isPdf || !isImage) {
    return {
      attachment: {
        fileName: file.name,
        mimeType: isPdf ? 'application/pdf' : normalizedImgMime,
        base64Data: rawBase64,
      },
      previewUrl: null,
    };
  }

  // Skip canvas re-encode if the image is already small (< 320 KB)
  if (file.size < 320 * 1024 && /^(image\/(jpeg|png|webp))$/i.test(normalizedImgMime)) {
    return {
      attachment: {
        fileName: file.name,
        mimeType: normalizedImgMime,
        base64Data: rawBase64,
      },
      previewUrl: rawDataUrl,
    };
  }

  try {
    const img = await loadImage(rawDataUrl);
    const maxDim = options.maxDim ?? 1400;
    const quality = options.quality ?? 0.82;
    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
    const w = Math.max(320, Math.round(srcW * scale));
    const h = Math.max(240, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return {
        attachment: {
          fileName: file.name,
          mimeType: file.type || 'image/jpeg',
          base64Data: rawBase64,
        },
        previewUrl: rawDataUrl,
      };
    }

    ctx.drawImage(img, 0, 0, w, h);
    const compressedUrl = canvas.toDataURL('image/jpeg', quality);
    const compressedBase64 = compressedUrl.split(',')[1] || '';

    if (compressedBase64 && compressedBase64.length < rawBase64.length) {
      const cleanName = file.name.replace(/\.[^.]+$/, '') + '.jpg';
      return {
        attachment: {
          fileName: cleanName,
          mimeType: 'image/jpeg',
          base64Data: compressedBase64,
        },
        previewUrl: compressedUrl,
      };
    }
  } catch {
    // Fall back to original image if decoding fails (e.g., unusual HEIC browser support)
  }

  return {
    attachment: {
      fileName: file.name,
      mimeType: file.type || 'image/jpeg',
      base64Data: rawBase64,
    },
    previewUrl: rawDataUrl,
  };
}
