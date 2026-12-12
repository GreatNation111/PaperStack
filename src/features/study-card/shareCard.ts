import { toPng } from 'html-to-image';

export async function renderCardPng(node: HTMLElement): Promise<Blob> {
  if (document.fonts?.ready) await document.fonts.ready;
  const dataUrl = await toPng(node, {
    width: 1080,
    height: 1920,
    pixelRatio: 1,
    canvasWidth: 1080,
    canvasHeight: 1920,
    cacheBust: false,
    skipAutoScale: true,
    style: {
      transform: 'none',
      margin: '0',
    },
  });
  const response = await fetch(dataUrl);
  return response.blob();
}

function downloadBlob(blob: Blob, fileName: string) {
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(href);
}

async function blobBase64(blob: Blob): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the image.'));
    reader.readAsDataURL(blob);
  });
  const comma = dataUrl.indexOf(',');
  return comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
}

interface CapacitorBridge {
  isNativePlatform?: () => boolean;
  Plugins?: {
    Share?: { share: (options: Record<string, unknown>) => Promise<void> };
    Filesystem?: { writeFile: (options: Record<string, unknown>) => Promise<{ uri?: string }> };
  };
}

/** Uses the native Share plugin only when the Capacitor shell already registered it. */
async function shareWithCapacitor(blob: Blob, text: string): Promise<boolean> {
  const cap = (window as unknown as { Capacitor?: CapacitorBridge }).Capacitor;
  if (!cap?.isNativePlatform?.()) return false;
  const filesystem = cap.Plugins?.Filesystem;
  const share = cap.Plugins?.Share;
  if (!filesystem?.writeFile || !share?.share) return false;
  const written = await filesystem.writeFile({
    path: 'paperstack-study-card.png',
    data: await blobBase64(blob),
    directory: 'CACHE',
  });
  if (!written?.uri) return false;
  await share.share({
    title: 'Study Card',
    text,
    dialogTitle: 'Share your Study Card',
    files: [written.uri],
  });
  return true;
}

export type ShareResult = 'shared' | 'downloaded' | 'cancelled';

export async function shareCardPng(blob: Blob, text: string): Promise<ShareResult> {
  const file = new File([blob], 'paperstack-study-card.png', { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
  if (typeof nav.share === 'function' && (!nav.canShare || nav.canShare({ files: [file] }))) {
    try {
      await nav.share({ files: [file], title: 'Study Card', text });
      return 'shared';
    } catch (error) {
      if ((error as { name?: string })?.name === 'AbortError') return 'cancelled';
    }
  }
  try {
    if (await shareWithCapacitor(blob, text)) return 'shared';
  } catch (error) {
    if ((error as { message?: string })?.message?.toLowerCase().includes('cancel')) return 'cancelled';
  }
  downloadBlob(blob, file.name);
  return 'downloaded';
}
