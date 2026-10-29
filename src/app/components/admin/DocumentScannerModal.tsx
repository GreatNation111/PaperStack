import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Camera,
  Image as ImageIcon,
  FileUp,
  RotateCw,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Check,
  X,
  FileText,
  Loader2,
  Sparkles,
  RefreshCcw,
  AlertTriangle,
  ExternalLink,
  Plus,
} from 'lucide-react';
import {
  ScannedPageItem,
  QuadCorners,
  EnhancementMode,
  detectDocumentQuad,
  renderProcessedPage,
  rasterizePdfToImageFiles,
} from '@/utils/scannerEngine';
import { FULL_IMAGE_QUAD, reorderItems, validateQuad } from '@/utils/scannerMath';
import { createPdfFromImageFiles } from '@/utils/imageToPdf';
import { getPdfPageCount } from '@/utils/pdfThumbnail';

interface DocumentScannerModalProps {
  courseCode: string;
  isOpen: boolean;
  onClose: () => void;
  /** Attach the finished, verified PDF to the current form (closes the scanner). */
  onComplete: (pdfFile: File, pageCount: number) => void;
  /** Optional: queue the finished PDF into the batch-upload queue and keep scanning more papers. */
  onAddToBatch?: (pdfFile: File, pageCount: number) => void;
}

type Step = 'add' | 'adjust' | 'review';
type AdjustTab = 'crop' | 'enhance';

interface ReviewState {
  pdf: File;
  pageCount: number;
  pageUrls: string[];
  pdfUrl: string;
}

const FILTERS: { id: EnhancementMode; label: string; desc: string }[] = [
  { id: 'original', label: 'Original', desc: 'No change' },
  { id: 'color_enhanced', label: 'Colour boost', desc: 'Sharper ink & diagrams' },
  { id: 'grayscale', label: 'Grayscale', desc: 'Softens shadows' },
  { id: 'bw_high_contrast', label: 'Black & white', desc: 'Crisp text, best for typed papers' },
];

const STEP_LABELS: { id: Step; label: string }[] = [
  { id: 'add', label: '1 · Add pages' },
  { id: 'adjust', label: '2 · Adjust' },
  { id: 'review', label: '3 · Review PDF' },
];

function newPageId() {
  return `page_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function sanitizeBaseName(value: string) {
  return value.replace(/\.pdf$/i, '').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
}

export function DocumentScannerModal({
  courseCode,
  isOpen,
  onClose,
  onComplete,
  onAddToBatch,
}: DocumentScannerModalProps) {
  const [pages, setPages] = useState<ScannedPageItem[]>([]);
  const [activePageIndex, setActivePageIndex] = useState(0);
  const [step, setStep] = useState<Step>('add');
  const [adjustTab, setAdjustTab] = useState<AdjustTab>('crop');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyLabel, setBusyLabel] = useState('');
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [retakePageId, setRetakePageId] = useState<string | null>(null);
  const [review, setReview] = useState<ReviewState | null>(null);
  const [fileName, setFileName] = useState(() => sanitizeBaseName(courseCode) || 'Scanned paper');

  const [enhancePreviewUrl, setEnhancePreviewUrl] = useState('');
  const [enhancePreviewBusy, setEnhancePreviewBusy] = useState(false);
  const [enhancePreviewError, setEnhancePreviewError] = useState('');

  const videoRef = useRef<HTMLVideoElement>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const pagesRef = useRef<ScannedPageItem[]>([]);
  const reviewRef = useRef<ReviewState | null>(null);
  const draggingRef = useRef<keyof QuadCorners | null>(null);

  pagesRef.current = pages;
  reviewRef.current = review;

  const activePage = pages[activePageIndex] || null;
  const detecting = pages.some(p => p.status === 'detecting');

  // Lock background scroll while the modal is open (iOS Safari needs position-fixed on the body).
  useEffect(() => {
    if (!isOpen) return;
    const body = document.body;
    const scrollY = window.scrollY;
    const previous = {
      overflow: body.style.overflow,
      position: body.style.position,
      top: body.style.top,
      width: body.style.width,
    };
    body.style.overflow = 'hidden';
    body.style.position = 'fixed';
    body.style.top = `-${scrollY}px`;
    body.style.width = '100%';
    return () => {
      body.style.overflow = previous.overflow;
      body.style.position = previous.position;
      body.style.top = previous.top;
      body.style.width = previous.width;
      window.scrollTo(0, scrollY);
    };
  }, [isOpen]);

  const stopCamera = useCallback(() => {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach(track => track.stop());
      cameraStreamRef.current = null;
    }
    setIsCameraActive(false);
  }, []);

  const clearReview = useCallback(() => {
    const current = reviewRef.current;
    if (current) {
      current.pageUrls.forEach(url => URL.revokeObjectURL(url));
      URL.revokeObjectURL(current.pdfUrl);
    }
    setReview(null);
  }, []);

  // Release object URLs and camera on unmount only.
  useEffect(
    () => () => {
      stopCamera();
      pagesRef.current.forEach(p => URL.revokeObjectURL(p.previewUrl));
      const current = reviewRef.current;
      if (current) {
        current.pageUrls.forEach(url => URL.revokeObjectURL(url));
        URL.revokeObjectURL(current.pdfUrl);
      }
    },
    [stopCamera]
  );

  // Attach the stream once the <video> element exists.
  useEffect(() => {
    if (isCameraActive && videoRef.current && cameraStreamRef.current) {
      const video = videoRef.current;
      video.srcObject = cameraStreamRef.current;
      void video.play().catch(() => {});
    }
  }, [isCameraActive]);

  const updatePage = useCallback((id: string, patch: Partial<ScannedPageItem>) => {
    setPages(prev => prev.map(p => (p.id === id ? { ...p, ...patch } : p)));
  }, []);

  const addImageFiles = useCallback(
    async (files: File[], replaceId?: string | null) => {
      setError('');
      setNotice('');
      const added: ScannedPageItem[] = [];
      for (const file of files) {
        if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
          setBusyLabel(`Reading ${file.name}…`);
          try {
            const rasterised = await rasterizePdfToImageFiles(file);
            rasterised.forEach(img => added.push(makePage(img)));
          } catch (err: any) {
            setError(`Could not import ${file.name}: ${err?.message || 'unreadable PDF'}`);
          }
          continue;
        }
        if (!file.type.startsWith('image/') && !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)) {
          setError(`"${file.name}" is not an image or PDF and was skipped.`);
          continue;
        }
        added.push(makePage(file));
      }
      setBusyLabel('');
      if (!added.length) return;

      if (replaceId) {
        const replacement = added[0];
        setPages(prev => {
          const index = prev.findIndex(p => p.id === replaceId);
          if (index === -1) return [...prev, ...added];
          URL.revokeObjectURL(prev[index].previewUrl);
          const copy = prev.slice();
          copy.splice(index, 1, replacement, ...added.slice(1));
          return copy;
        });
        setRetakePageId(null);
        setNotice('Page replaced. The original photo was kept until now; re-adjust the corners if needed.');
      } else {
        setPages(prev => {
          setActivePageIndex(prev.length);
          return [...prev, ...added];
        });
      }
      clearReview();

      added.forEach(page => {
        detectDocumentQuad(page.sourceFile).then(result => {
          updatePage(page.id, { corners: result.corners, detection: result.confidence, status: 'ready' });
        });
      });
    },
    [clearReview, updatePage]
  );

  function makePage(file: File): ScannedPageItem {
    return {
      id: newPageId(),
      sourceFile: file,
      previewUrl: URL.createObjectURL(file),
      rotation: 0,
      corners: { ...FULL_IMAGE_QUAD },
      enhancement: 'grayscale',
      status: 'detecting',
      detection: undefined,
    };
  }

  const handleInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    await addImageFiles(files, retakePageId);
  };

  const startCamera = async () => {
    setError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      cameraInputRef.current?.click(); // native camera capture fallback
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      });
      cameraStreamRef.current = stream;
      setIsCameraActive(true);
    } catch (err) {
      console.warn('Live camera unavailable, using native capture:', err);
      setNotice('Live camera is unavailable (permission or browser). Opening the native camera instead.');
      cameraInputRef.current?.click();
    }
  };

  const captureCameraPhoto = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) {
      setError('The camera is not ready yet. Wait a moment and try again.');
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setError('Could not capture the camera frame.');
      return;
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.95));
    if (!blob) {
      setError('Could not encode the captured photo.');
      return;
    }
    stopCamera();
    await addImageFiles([new File([blob], `scan_${Date.now()}.jpg`, { type: 'image/jpeg' })], retakePageId);
  };

  // --- Corner dragging (pointer capture keeps working on touch and outside the handle) ---
  const onHandleDown = (key: keyof QuadCorners, e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = key;
  };

  const onHandleMove = (key: keyof QuadCorners, e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingRef.current !== key || !activePage || !imageRef.current) return;
    const rect = imageRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const id = activePage.id;
    setPages(prev =>
      prev.map(p =>
        p.id === id ? { ...p, corners: { ...p.corners, [key]: { x, y } }, detection: 'manual' } : p
      )
    );
    clearReviewIfAny();
  };

  const onHandleUp = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // already released
    }
  };

  function clearReviewIfAny() {
    if (reviewRef.current) clearReview();
  }

  const rotateActivePage = () => {
    if (!activePage) return;
    const next = ((activePage.rotation + 90) % 360) as 0 | 90 | 180 | 270;
    updatePage(activePage.id, { rotation: next });
    clearReviewIfAny();
  };

  const setEnhancement = (mode: EnhancementMode) => {
    if (!activePage) return;
    updatePage(activePage.id, { enhancement: mode });
    clearReviewIfAny();
  };

  const removePage = (index: number) => {
    const target = pages[index];
    if (!target) return;
    URL.revokeObjectURL(target.previewUrl);
    const next = pages.filter((_, i) => i !== index);
    setPages(next);
    setActivePageIndex(Math.max(0, Math.min(index, next.length - 1)));
    if (!next.length) setStep('add');
    clearReviewIfAny();
  };

  const movePage = (from: number, to: number) => {
    setPages(prev => reorderItems(prev, from, to));
    setActivePageIndex(to);
    clearReviewIfAny();
  };

  const redetect = async () => {
    if (!activePage) return;
    updatePage(activePage.id, { status: 'detecting' });
    const result = await detectDocumentQuad(activePage.sourceFile);
    updatePage(activePage.id, { corners: result.corners, detection: result.confidence, status: 'ready' });
    if (result.confidence === 'low') {
      setNotice('Automatic detection was not confident. Drag the four corners onto the paper edges.');
    }
  };

  const useFullImage = () => {
    if (!activePage) return;
    updatePage(activePage.id, { corners: { ...FULL_IMAGE_QUAD }, detection: 'manual' });
  };

  // Live processed preview in the Enhance tab (debounced).
  useEffect(() => {
    if (step !== 'adjust' || adjustTab !== 'enhance' || !activePage) return;
    let cancelled = false;
    setEnhancePreviewBusy(true);
    setEnhancePreviewError('');
    const timer = window.setTimeout(async () => {
      try {
        const { blob } = await renderProcessedPage(activePage, { maxDimension: 900, quality: 0.8 });
        if (cancelled) return;
        const url = URL.createObjectURL(blob);
        setEnhancePreviewUrl(prev => {
          if (prev) URL.revokeObjectURL(prev);
          return url;
        });
      } catch (err: any) {
        if (!cancelled) {
          setEnhancePreviewError(err?.message || 'Could not preview this page.');
          setEnhancePreviewUrl(prev => {
            if (prev) URL.revokeObjectURL(prev);
            return '';
          });
        }
      } finally {
        if (!cancelled) setEnhancePreviewBusy(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, adjustTab, activePage?.id, activePage?.corners, activePage?.rotation, activePage?.enhancement]);

  useEffect(
    () => () => {
      setEnhancePreviewUrl(prev => {
        if (prev) URL.revokeObjectURL(prev);
        return '';
      });
    },
    []
  );

  const buildReview = async () => {
    setError('');
    setNotice('');
    clearReview();
    for (let i = 0; i < pages.length; i += 1) {
      const check = validateQuad(pages[i].corners);
      if (!check.valid) {
        setActivePageIndex(i);
        setAdjustTab('crop');
        setError(`Page ${i + 1}: ${check.reason}`);
        return;
      }
    }
    try {
      const rendered: File[] = [];
      const pageUrls: string[] = [];
      for (let i = 0; i < pages.length; i += 1) {
        setBusyLabel(`Processing page ${i + 1} of ${pages.length}…`);
        try {
          const { blob } = await renderProcessedPage(pages[i]);
          rendered.push(new File([blob], `page_${i + 1}.jpg`, { type: 'image/jpeg' }));
          pageUrls.push(URL.createObjectURL(blob));
        } catch (err: any) {
          pageUrls.forEach(url => URL.revokeObjectURL(url));
          setActivePageIndex(i);
          throw new Error(`Page ${i + 1} could not be processed: ${err?.message || 'unknown error'}`);
        }
      }
      setBusyLabel('Building PDF…');
      const base = sanitizeBaseName(fileName) || 'Scanned paper';
      const pdf = await createPdfFromImageFiles(rendered, `${base}.pdf`);

      setBusyLabel('Verifying PDF…');
      let verifiedPages = 0;
      try {
        verifiedPages = await getPdfPageCount(pdf);
      } catch (err: any) {
        pageUrls.forEach(url => URL.revokeObjectURL(url));
        throw new Error(`The generated PDF could not be opened for verification (${err?.message || 'invalid file'}). It was not saved.`);
      }
      if (verifiedPages !== pages.length) {
        pageUrls.forEach(url => URL.revokeObjectURL(url));
        throw new Error(`PDF verification failed: expected ${pages.length} pages but found ${verifiedPages}. Nothing was saved.`);
      }
      setReview({ pdf, pageCount: verifiedPages, pageUrls, pdfUrl: URL.createObjectURL(pdf) });
      setStep('review');
    } catch (err: any) {
      console.error('Scan export failed:', err);
      setError(err?.message || 'Could not create the PDF.');
      setStep('adjust');
    } finally {
      setBusyLabel('');
    }
  };

  const resetScanner = () => {
    stopCamera();
    pages.forEach(p => URL.revokeObjectURL(p.previewUrl));
    clearReview();
    setPages([]);
    setActivePageIndex(0);
    setStep('add');
    setAdjustTab('crop');
    setError('');
    setNotice('');
    setRetakePageId(null);
    setFileName('Scanned paper');
  };

  const finish = () => {
    if (!review) return;
    onComplete(review.pdf, review.pageCount);
    resetScanner();
    onClose();
  };

  const addToBatchAndContinue = () => {
    if (!review || !onAddToBatch) return;
    onAddToBatch(review.pdf, review.pageCount);
    resetScanner();
    setNotice('Added to the batch queue. Scan the next paper.');
  };

  const closeScanner = () => {
    if (pages.length > 0 && !review && !window.confirm('Discard the pages you scanned?')) return;
    resetScanner();
    onClose();
  };

  if (!isOpen) return null;

  const canGoAdjust = pages.length > 0 && !detecting;

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/85 backdrop-blur-md sm:items-center sm:p-4"
      style={{ height: '100dvh' }}
      role="dialog"
      aria-modal="true"
      aria-label="Academic document scanner"
    >
      <div
        className="flex h-full w-full max-w-3xl flex-col overflow-hidden bg-[#12141A] text-white shadow-2xl sm:h-auto sm:max-h-[92dvh] sm:rounded-3xl sm:border sm:border-white/10"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        {/* Header (always visible) */}
        <div className="shrink-0 border-b border-white/10 px-4 py-3 sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary/20 text-primary">
                <Sparkles className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h2 className="truncate text-sm font-black tracking-tight sm:text-base">Document Scanner</h2>
                <p className="truncate text-[11px] text-white/60">
                  {courseCode || 'Past paper'} · {pages.length} {pages.length === 1 ? 'page' : 'pages'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={closeScanner}
              className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/10 text-white/80 hover:bg-white/20"
              aria-label="Close scanner"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <ol className="mt-3 grid grid-cols-3 gap-1 text-[11px] font-bold">
            {STEP_LABELS.map(item => (
              <li
                key={item.id}
                className={`rounded-lg px-2 py-1.5 text-center ${
                  step === item.id ? 'bg-primary text-white' : 'bg-white/5 text-white/50'
                }`}
              >
                {item.label}
              </li>
            ))}
          </ol>
        </div>

        {/* Scrollable content */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6">
          {error && (
            <div className="mb-3 flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2.5 text-xs font-semibold text-rose-200" role="alert">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {notice && !error && (
            <div className="mb-3 rounded-xl border border-teal-500/30 bg-teal-500/10 px-3 py-2.5 text-xs font-semibold text-teal-100">
              {notice}
            </div>
          )}
          {busyLabel && (
            <div className="mb-3 flex items-center gap-2 rounded-xl bg-white/5 px-3 py-2.5 text-xs font-semibold text-white/80">
              <Loader2 className="h-4 w-4 animate-spin" /> {busyLabel}
            </div>
          )}

          {/* ---------- STEP 1: ADD PAGES ---------- */}
          {step === 'add' && !isCameraActive && (
            <div className="space-y-4">
              {retakePageId && (
                <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-200">
                  Retaking page {pages.findIndex(p => p.id === retakePageId) + 1}: the next photo replaces it.
                </p>
              )}
              <div className="grid gap-2.5 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={startCamera}
                  className="flex flex-col items-center gap-1.5 rounded-2xl border border-teal-500/30 bg-teal-500/15 p-4 text-teal-200 hover:bg-teal-500/25"
                >
                  <Camera className="h-6 w-6" />
                  <span className="text-sm font-black">Camera Snap</span>
                  <span className="text-[11px] font-medium text-teal-100/70">Take a photo of a page</span>
                </button>
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="flex flex-col items-center gap-1.5 rounded-2xl border border-white/10 bg-white/5 p-4 hover:bg-white/10"
                >
                  <ImageIcon className="h-6 w-6" />
                  <span className="text-sm font-black">Photo Library</span>
                  <span className="text-[11px] font-medium text-white/60">Pick photos from your gallery</span>
                </button>
                <button
                  type="button"
                  onClick={() => pdfInputRef.current?.click()}
                  className="flex flex-col items-center gap-1.5 rounded-2xl border border-white/10 bg-white/5 p-4 hover:bg-white/10"
                >
                  <FileUp className="h-6 w-6" />
                  <span className="text-sm font-black">Import PDF</span>
                  <span className="text-[11px] font-medium text-white/60">Re-crop an existing PDF</span>
                </button>
              </div>

              {/* Three separate inputs: camera capture, gallery (NO capture attribute), PDF files */}
              <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" onChange={handleInputChange} className="sr-only" tabIndex={-1} />
              <input ref={galleryInputRef} type="file" accept="image/*" multiple onChange={handleInputChange} className="sr-only" tabIndex={-1} />
              <input ref={pdfInputRef} type="file" accept="application/pdf,.pdf" onChange={handleInputChange} className="sr-only" tabIndex={-1} />

              {pages.length === 0 ? (
                <div className="flex flex-col items-center rounded-2xl border border-dashed border-white/15 p-8 text-center">
                  <FileText className="mb-2 h-8 w-8 text-white/30" />
                  <p className="text-sm font-bold text-white/80">No pages yet</p>
                  <p className="mt-1 max-w-xs text-xs text-white/50">
                    One scan session builds <strong>one PDF</strong> (one paper). Add every page of the paper, then continue.
                  </p>
                </div>
              ) : (
                <PageStrip
                  pages={pages}
                  activeIndex={activePageIndex}
                  onSelect={setActivePageIndex}
                  onMove={movePage}
                />
              )}
            </div>
          )}

          {/* Live camera */}
          {step === 'add' && isCameraActive && (
            <div className="flex flex-col items-center gap-3">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="max-h-[55dvh] w-full rounded-2xl bg-black object-contain"
              />
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={captureCameraPhoto}
                  className="flex items-center gap-2 rounded-full bg-teal-500 px-6 py-3 text-sm font-black text-black hover:bg-teal-400"
                >
                  <Camera className="h-5 w-5" /> Capture page
                </button>
                <button type="button" onClick={stopCamera} className="rounded-full bg-white/10 px-5 py-3 text-sm font-semibold hover:bg-white/20">
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* ---------- STEP 2: ADJUST ---------- */}
          {step === 'adjust' && activePage && (
            <div className="space-y-4">
              <div className="flex rounded-xl bg-white/5 p-1 text-xs font-bold">
                {(['crop', 'enhance'] as const).map(tab => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setAdjustTab(tab)}
                    className={`flex-1 rounded-lg py-2 transition-all ${
                      adjustTab === tab ? 'bg-primary text-white shadow-sm' : 'text-white/60 hover:text-white'
                    }`}
                  >
                    {tab === 'crop' ? 'Crop corners' : 'Rotate & filter'}
                  </button>
                ))}
              </div>

              {adjustTab === 'crop' && (
                <div className="space-y-3">
                  <p className="text-xs text-white/60">
                    Drag the four dots onto the corners of the paper. Perspective is straightened when the PDF is built.
                  </p>
                  {activePage.detection === 'low' && (
                    <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-200">
                      Automatic edge detection wasn&apos;t confident on this page. Please check the corners manually.
                    </p>
                  )}
                  <div className="flex justify-center rounded-2xl bg-black/40 p-3">
                    <div className="relative inline-block touch-none select-none">
                      <img
                        ref={imageRef}
                        src={activePage.previewUrl}
                        alt={`Page ${activePageIndex + 1}`}
                        className="block max-h-[48dvh] max-w-full rounded-md object-contain"
                        draggable={false}
                      />
                      <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none">
                        <polygon
                          points={`${activePage.corners.topLeft.x * 100},${activePage.corners.topLeft.y * 100} ${activePage.corners.topRight.x * 100},${activePage.corners.topRight.y * 100} ${activePage.corners.bottomRight.x * 100},${activePage.corners.bottomRight.y * 100} ${activePage.corners.bottomLeft.x * 100},${activePage.corners.bottomLeft.y * 100}`}
                          fill="rgba(79,70,229,0.18)"
                          stroke="#818CF8"
                          strokeWidth="0.6"
                          vectorEffect="non-scaling-stroke"
                          style={{ strokeWidth: 2 }}
                        />
                      </svg>
                      {(['topLeft', 'topRight', 'bottomRight', 'bottomLeft'] as const).map(key => (
                        <div
                          key={key}
                          onPointerDown={e => onHandleDown(key, e)}
                          onPointerMove={e => onHandleMove(key, e)}
                          onPointerUp={onHandleUp}
                          onPointerCancel={onHandleUp}
                          role="slider"
                          aria-label={`${key} corner`}
                          style={{
                            left: `${activePage.corners[key].x * 100}%`,
                            top: `${activePage.corners[key].y * 100}%`,
                            touchAction: 'none',
                          }}
                          className="absolute z-20 grid h-11 w-11 -translate-x-1/2 -translate-y-1/2 cursor-grab place-items-center"
                        >
                          <span className="h-5 w-5 rounded-full border-2 border-white bg-indigo-600 shadow-md" />
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs font-bold">
                    <button type="button" onClick={redetect} className="rounded-lg bg-white/10 px-3 py-2 hover:bg-white/20">
                      Auto-detect again
                    </button>
                    <button type="button" onClick={useFullImage} className="rounded-lg bg-white/10 px-3 py-2 hover:bg-white/20">
                      Use whole photo
                    </button>
                  </div>
                </div>
              )}

              {adjustTab === 'enhance' && (
                <div className="space-y-3">
                  <div className="flex min-h-[200px] items-center justify-center rounded-2xl bg-black/40 p-3">
                    {enhancePreviewError ? (
                      <p className="text-xs font-semibold text-rose-300">{enhancePreviewError}</p>
                    ) : enhancePreviewUrl ? (
                      <img src={enhancePreviewUrl} alt="Processed preview" className="max-h-[42dvh] max-w-full rounded-md object-contain" />
                    ) : (
                      <Loader2 className="h-6 w-6 animate-spin text-white/50" />
                    )}
                    {enhancePreviewBusy && enhancePreviewUrl && <Loader2 className="absolute h-5 w-5 animate-spin text-white/70" />}
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {FILTERS.map(filter => (
                      <button
                        key={filter.id}
                        type="button"
                        onClick={() => setEnhancement(filter.id)}
                        className={`rounded-xl border p-2.5 text-left ${
                          activePage.enhancement === filter.id
                            ? 'border-primary bg-primary/20'
                            : 'border-white/10 bg-white/5 text-white/70 hover:bg-white/10'
                        }`}
                      >
                        <p className="text-xs font-bold">{filter.label}</p>
                        <p className="text-[10px] text-white/50">{filter.desc}</p>
                      </button>
                    ))}
                  </div>
                  <button type="button" onClick={rotateActivePage} className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-2 text-xs font-bold hover:bg-white/20">
                    <RotateCw className="h-4 w-4" /> Rotate 90° ({activePage.rotation}°)
                  </button>
                </div>
              )}

              <PageStrip pages={pages} activeIndex={activePageIndex} onSelect={setActivePageIndex} onMove={movePage} />

              <div className="flex flex-wrap gap-2 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => {
                    setRetakePageId(activePage.id);
                    setStep('add');
                    setNotice('');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-2 hover:bg-white/20"
                >
                  <RefreshCcw className="h-4 w-4" /> Retake this page
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRetakePageId(null);
                    setStep('add');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-2 hover:bg-white/20"
                >
                  <Plus className="h-4 w-4" /> Add more pages
                </button>
                <button
                  type="button"
                  onClick={() => removePage(activePageIndex)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/15 px-3 py-2 text-rose-200 hover:bg-rose-500/25"
                >
                  <Trash2 className="h-4 w-4" /> Delete page
                </button>
              </div>
            </div>
          )}

          {/* ---------- STEP 3: REVIEW ---------- */}
          {step === 'review' && review && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-100">
                <p className="font-black">PDF built and verified: {review.pageCount} {review.pageCount === 1 ? 'page' : 'pages'}, {(review.pdf.size / 1024 / 1024).toFixed(2)} MB</p>
                <p className="mt-0.5 text-emerald-100/70">These are the exact processed pages, in order, that are inside the PDF.</p>
              </div>
              <label className="block text-xs font-bold text-white/70">
                File name
                <input
                  value={fileName}
                  onChange={e => setFileName(e.target.value)}
                  onBlur={() => {
                    const base = sanitizeBaseName(fileName) || 'Scanned paper';
                    if (review && review.pdf.name !== `${base}.pdf`) {
                      setReview({ ...review, pdf: new File([review.pdf], `${base}.pdf`, { type: 'application/pdf' }) });
                    }
                  }}
                  className="mt-1 h-10 w-full rounded-xl border border-white/10 bg-white/5 px-3 text-sm font-semibold text-white outline-none focus:border-primary"
                />
              </label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {review.pageUrls.map((url, index) => (
                  <figure key={url} className="overflow-hidden rounded-xl border border-white/10 bg-black/40">
                    <img src={url} alt={`Processed page ${index + 1}`} className="w-full object-contain" />
                    <figcaption className="px-2 py-1 text-center text-[11px] font-bold text-white/60">Page {index + 1}</figcaption>
                  </figure>
                ))}
              </div>
              <a
                href={review.pdfUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-300 underline"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Open PDF in your viewer
              </a>
            </div>
          )}
        </div>

        {/* Footer actions (always visible, safe-area aware) */}
        <div
          className="shrink-0 space-y-2 border-t border-white/10 bg-[#161820] px-4 pt-3 sm:px-6"
          style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 0.75rem)' }}
        >
          {step === 'add' && !isCameraActive && (
            <button
              type="button"
              onClick={() => {
                setStep('adjust');
                setAdjustTab('crop');
                setNotice('');
              }}
              disabled={!canGoAdjust}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary text-xs font-black uppercase tracking-wider text-white disabled:opacity-40"
            >
              {detecting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Detecting edges…
                </>
              ) : pages.length === 0 ? (
                'Add a page to continue'
              ) : (
                `Next: adjust ${pages.length} ${pages.length === 1 ? 'page' : 'pages'}`
              )}
            </button>
          )}
          {step === 'adjust' && (
            <div className="flex gap-2">
              <button type="button" onClick={() => setStep('add')} className="h-11 rounded-xl bg-white/10 px-4 text-xs font-bold hover:bg-white/20">
                Back
              </button>
              <button
                type="button"
                onClick={buildReview}
                disabled={!!busyLabel || pages.length === 0}
                className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-primary text-xs font-black uppercase tracking-wider text-white disabled:opacity-40"
              >
                {busyLabel ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> {busyLabel}
                  </>
                ) : (
                  'Review PDF'
                )}
              </button>
            </div>
          )}
          {step === 'review' && review && (
            <div className="space-y-2">
              <div className="flex gap-2">
                <button type="button" onClick={() => setStep('adjust')} className="h-11 rounded-xl bg-white/10 px-4 text-xs font-bold hover:bg-white/20">
                  Back to edit
                </button>
                <button
                  type="button"
                  onClick={finish}
                  className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-primary text-xs font-black uppercase tracking-wider text-white"
                >
                  <Check className="h-4 w-4" /> Use this PDF
                </button>
              </div>
              {onAddToBatch && (
                <button
                  type="button"
                  onClick={addToBatchAndContinue}
                  className="h-10 w-full rounded-xl border border-teal-500/30 bg-teal-500/15 text-xs font-bold text-teal-100 hover:bg-teal-500/25"
                >
                  Add to batch queue &amp; scan another paper
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function PageStrip({
  pages,
  activeIndex,
  onSelect,
  onMove,
}: {
  pages: ScannedPageItem[];
  activeIndex: number;
  onSelect: (index: number) => void;
  onMove: (from: number, to: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs font-bold text-white/70">
        <span>Pages in this PDF ({pages.length})</span>
        {pages.length > 1 && <span className="text-[10px] font-medium text-white/40">Use arrows to reorder</span>}
      </div>
      <div className="flex gap-2 overflow-x-auto pb-2">
        {pages.map((p, idx) => (
          <div key={p.id} className="w-20 shrink-0">
            <button
              type="button"
              onClick={() => onSelect(idx)}
              className={`relative block aspect-[3/4] w-full overflow-hidden rounded-lg border ${
                idx === activeIndex ? 'border-primary ring-2 ring-primary/40' : 'border-white/10 opacity-80'
              }`}
              aria-label={`Select page ${idx + 1}`}
            >
              <img src={p.previewUrl} alt="" className="h-full w-full object-cover" style={{ transform: `rotate(${p.rotation}deg)` }} />
              <span className="absolute bottom-1 left-1 rounded bg-black/70 px-1 text-[10px] font-bold">{idx + 1}</span>
              {p.status === 'detecting' && (
                <span className="absolute inset-0 grid place-items-center bg-black/50">
                  <Loader2 className="h-4 w-4 animate-spin" />
                </span>
              )}
              {p.status !== 'detecting' && p.detection === 'low' && (
                <span className="absolute right-1 top-1 rounded bg-amber-500 px-1 text-[9px] font-black text-black">CHECK</span>
              )}
            </button>
            {pages.length > 1 && (
              <div className="mt-1 flex justify-between">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => onMove(idx, idx - 1)}
                  className="grid h-7 w-9 place-items-center rounded bg-white/10 disabled:opacity-30"
                  aria-label={`Move page ${idx + 1} earlier`}
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  disabled={idx === pages.length - 1}
                  onClick={() => onMove(idx, idx + 1)}
                  className="grid h-7 w-9 place-items-center rounded bg-white/10 disabled:opacity-30"
                  aria-label={`Move page ${idx + 1} later`}
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
