import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import type { StudyCardModel } from '@/lib/studyCard';
import { drawFold } from './fold';

export async function renderCardPng(model: StudyCardModel): Promise<Blob> {
  await Promise.all(['900 100px Inter', '800 100px Inter', '700 100px Inter', '600 100px Inter', '500 100px Inter', '500 32px "DM Mono"'].map(font => document.fonts.load(font)));
  const canvas = document.createElement('canvas');
  drawFold(canvas, model);
  return new Promise((resolve,reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not export the card image.')), 'image/png'));
}

function downloadBlob(blob: Blob, fileName: string) {
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(href), 30_000);
}

async function blobBase64(blob: Blob): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the image.'));
    reader.readAsDataURL(blob);
  });
  return dataUrl.slice(dataUrl.indexOf(',') + 1);
}

export type ShareResult = 'shared' | 'downloaded' | 'cancelled' | 'unconfirmed';

export async function shareCardPng(blob: Blob, text: string): Promise<ShareResult> {
  const file = new File([blob], 'paperstack-wrapped.png', { type: 'image/png' });
  if (Capacitor.isNativePlatform()) {
    try {
      const path = `paperstack-wrapped-${Date.now()}.png`;
      const written = await Filesystem.writeFile({ path, data: await blobBase64(blob), directory: Directory.Cache });
      const result = await Share.share({ title: 'PaperStack Wrapped', text, dialogTitle: 'Share your Wrapped', files: [written.uri] });
      // Delayed cleanup avoids breaking apps that consume the granted URI after the picker closes.
      window.setTimeout(() => { void Filesystem.deleteFile({ directory: Directory.Cache, path }).catch(() => {}); }, 60_000);
      return result.activityType ? 'shared' : 'unconfirmed';
    } catch (error) {
      if (String((error as {message?: string})?.message || '').toLowerCase().includes('cancel')) return 'cancelled';
      console.warn('[study-card] native file share failed', error);
      // Older installed shells may not have the new Filesystem plugin yet.
      // Fall through to Web Share or a download request without claiming a saved gallery image.
    }
  }
  if (typeof navigator.share === 'function' && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
    try {
      await navigator.share({ files: [file], title: 'PaperStack Wrapped', text });
      return 'shared';
    } catch (error) {
      if ((error as {name?: string})?.name === 'AbortError') return 'cancelled';
    }
  }
  downloadBlob(blob, file.name);
  return 'downloaded';
}
