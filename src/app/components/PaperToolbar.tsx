import { useState } from 'react';
import { StudentBack } from '@/app/components/StudentHeader';
import {
  Bookmark, CheckCircle, Download, Ellipsis, EllipsisVertical,
  Flag, Loader2, Maximize2, Minimize2, Scan, Share2, Trash2, ZoomIn, ZoomOut,
} from 'lucide-react';
import { usesAndroidNavigation } from '@/native/platform';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from './ui/dropdown-menu';

interface Props {
  title: string;
  subtitle?: string;
  saved: boolean;
  busy: boolean;
  available: boolean;
  onDownload: () => void;
  onBack: () => void;
  bookmarked?: boolean;
  onBookmark?: () => void;
  onShare?: () => void;
  onReport?: () => void;
  reportOpen?: boolean;
  onCrop?: () => void;
  cropping?: boolean;
  onRemoval?: () => void;
  removalDisabled?: boolean;
  removalSent?: boolean;
  scale?: number;
  onZoom?: (value: number) => void;
  fullscreen?: boolean;
  onFullscreen?: () => void;
}

export function PaperToolbar(p: Props) {
  const [open, setOpen] = useState(false);
  const android = usesAndroidNavigation();
  const More = android ? EllipsisVertical : Ellipsis;
  const Status = p.busy ? Loader2 : p.saved ? CheckCircle : Download;
  const label = p.busy ? 'Saving…' : p.saved ? 'Saved' : 'Download';
  return (
    <header className="ps-detail-header ps-safe-top flex shrink-0 items-center gap-1 border-b border-border bg-card text-foreground px-1 sm:px-3 py-2">
      <StudentBack onClick={p.onBack} label="Back" />
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-base font-semibold">{p.title}</h1>
        {p.subtitle && <p className="truncate text-xs opacity-75">{p.subtitle}</p>}
      </div>
      {p.onZoom && p.scale !== undefined && (
        <div className="hidden md:flex items-center">
          <button aria-label="Zoom out" className="p-3" onClick={() => p.onZoom?.(-0.1)}><ZoomOut size={19} /></button>
          <span className="text-sm tabular-nums">{Math.round(p.scale * 100)}%</span>
          <button aria-label="Zoom in" className="p-3" onClick={() => p.onZoom?.(0.1)}><ZoomIn size={19} /></button>
        </div>
      )}
      <button type="button" onClick={p.onDownload} disabled={!p.available || p.busy || p.saved}
        title={p.saved ? 'Saved offline' : p.available ? 'Download for offline study' : 'Download unavailable'}
        className={`flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-semibold ${p.saved ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-[#424ed1] text-white disabled:opacity-70'}`}>
        <Status size={17} className={p.busy ? 'animate-spin' : ''} /><span aria-live="polite">{label}</span>
      </button>
      <DropdownMenu open={open} onOpenChange={setOpen} modal={false}>
        <DropdownMenuTrigger asChild>
          <button type="button" aria-label="More paper actions" className="grid size-12 shrink-0 place-items-center rounded-full hover:bg-muted"><More /></button>
        </DropdownMenuTrigger>
        {open && <DropdownMenuContent align="end" collisionPadding={8} className="w-60 rounded-2xl bg-card text-foreground p-1.5 [&_[role=menuitem]]:min-h-11">
          {p.onZoom && p.scale !== undefined && (
            <>
              <DropdownMenuItem className="md:hidden" disabled={p.scale <= 0.5} onSelect={event => { event.preventDefault(); p.onZoom?.(-0.1); }}>
                <ZoomOut />Zoom out ({Math.round(p.scale * 100)}%)
              </DropdownMenuItem>
              <DropdownMenuItem className="md:hidden" disabled={p.scale >= 2} onSelect={event => { event.preventDefault(); p.onZoom?.(0.1); }}>
                <ZoomIn />Zoom in ({Math.round(p.scale * 100)}%)
              </DropdownMenuItem>
              <DropdownMenuSeparator className="md:hidden" />
            </>
          )}
          {p.onBookmark && <DropdownMenuItem onSelect={p.onBookmark}><Bookmark fill={p.bookmarked ? 'currentColor' : 'none'} />{p.bookmarked ? 'Remove bookmark' : 'Bookmark course'}</DropdownMenuItem>}
          {p.onCrop && <DropdownMenuItem onSelect={p.onCrop}><Scan />{p.cropping ? 'Cancel selection' : 'Select a question for Stacky'}</DropdownMenuItem>}
          {p.onShare && <DropdownMenuItem onSelect={p.onShare}><Share2 />Share</DropdownMenuItem>}
          {p.onFullscreen && <DropdownMenuItem onSelect={p.onFullscreen}>{p.fullscreen ? <Minimize2 /> : <Maximize2 />}{p.fullscreen ? 'Exit full screen' : 'Full screen'}</DropdownMenuItem>}
          {p.onReport && <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={p.onReport}><Flag />{p.reportOpen ? 'Close report' : 'Report bad scan'}</DropdownMenuItem>
          </>}
          {p.onRemoval && <DropdownMenuItem disabled={p.removalDisabled} onSelect={p.onRemoval}><Trash2 />{p.removalSent ? 'Concern reported' : 'Report content concern'}</DropdownMenuItem>}
        </DropdownMenuContent>}
      </DropdownMenu>
    </header>
  );
}
