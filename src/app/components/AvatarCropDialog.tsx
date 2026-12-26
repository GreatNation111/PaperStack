import { useState } from 'react';
import Cropper, { type Area } from 'react-easy-crop';
import { Loader2 } from 'lucide-react';
import { renderAvatarBlob } from '@/lib/avatarImage';

interface AvatarCropDialogProps {
  imageSrc: string;
  onCancel: () => void;
  onConfirm: (blob: Blob) => Promise<void> | void;
}

export default function AvatarCropDialog({ imageSrc, onCancel, onConfirm }: AvatarCropDialogProps) {
  const pinchHint = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<Area | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');

  const confirm = async () => {
    if (!area || working) return;
    setWorking(true);
    setError('');
    try {
      const blob = await renderAvatarBlob(imageSrc, area);
      await onConfirm(blob);
    } catch (cause) {
      console.error(cause);
      setError(cause instanceof Error && /too large/i.test(cause.message)
        ? cause.message
        : "Couldn't use that photo. Try again.");
      setWorking(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/75 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="avatar-crop-title">
      <div className="flex max-h-[100dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-card text-foreground shadow-2xl sm:rounded-3xl">
        <div className="px-5 pb-3 pt-5">
          <h2 id="avatar-crop-title" className="text-lg font-bold">Adjust your photo</h2>
          <p className="mt-1 text-sm text-secondary">
            Drag to frame your face.{pinchHint ? ' Pinch to zoom.' : ''}
          </p>
        </div>
        <div className="relative h-[min(72vw,320px)] w-full bg-black">
          <Cropper
            image={imageSrc}
            crop={crop}
            zoom={zoom}
            aspect={1}
            cropShape="round"
            showGrid={false}
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropComplete={(_cropped, pixels) => setArea(pixels)}
          />
        </div>
        <div className="space-y-4 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4">
          <label className="block">
            <span className="mb-2 block text-xs font-semibold text-secondary">Zoom</span>
            <input
              type="range"
              min={1}
              max={3}
              step={0.01}
              value={zoom}
              onChange={(event) => setZoom(Number(event.target.value))}
              className="w-full accent-primary"
              aria-label="Zoom"
            />
          </label>
          {error && <p className="text-xs font-medium text-red-500">{error}</p>}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onCancel}
              data-ps-back-dismiss
              disabled={working}
              className="h-12 rounded-xl border border-border text-sm font-semibold disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void confirm()}
              disabled={working || !area}
              className="flex h-12 items-center justify-center gap-2 rounded-xl bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-60"
            >
              {working && <Loader2 className="h-4 w-4 animate-spin" />}
              {working ? 'Saving…' : 'Save'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
