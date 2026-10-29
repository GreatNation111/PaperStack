import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Camera,
  Upload,
  Crop,
  Sliders,
  RotateCw,
  Trash2,
  Plus,
  ArrowLeft,
  ArrowRight,
  Check,
  X,
  FileText,
  Loader2,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  Eye,
} from 'lucide-react';
import {
  ScannedPageItem,
  QuadCorners,
  Point2D,
  EnhancementMode,
  detectDocumentCorners,
  renderProcessedPage,
} from '@/utils/scannerEngine';
import { createPdfFromImageFiles } from '@/utils/imageToPdf';

interface DocumentScannerModalProps {
  courseCode: string;
  isOpen: boolean;
  onClose: () => void;
  onComplete: (pdfFile: File, pageCount: number) => void;
}

export function DocumentScannerModal({
  courseCode,
  isOpen,
  onClose,
  onComplete,
}: DocumentScannerModalProps) {
  const [pages, setPages] = useState<ScannedPageItem[]>([]);
  const [activePageIndex, setActivePageIndex] = useState<number>(0);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'crop' | 'filter' | 'review'>('crop');
  const [isCameraActive, setIsCameraActive] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string>('');

  const videoRef = useRef<HTMLVideoElement>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageContainerRef = useRef<HTMLDivElement>(null);

  // Dragging state for manual corner adjustment
  const [draggingCorner, setDraggingCorner] = useState<keyof QuadCorners | null>(null);

  const activePage = pages[activePageIndex] || null;

  // Cleanup camera stream
  const stopCamera = useCallback(() => {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach(track => track.stop());
      cameraStreamRef.current = null;
    }
    setIsCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
      pages.forEach(p => URL.revokeObjectURL(p.previewUrl));
    };
  }, [stopCamera, pages]);

  // Start native web camera
  const startCamera = async () => {
    setCameraError('');
    setIsCameraActive(true);
    try {
      const constraints: MediaStreamConstraints = {
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      cameraStreamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
      }
    } catch (err: any) {
      console.warn('Direct camera stream failed:', err);
      setIsCameraActive(false);
      setCameraError('Direct camera stream unavailable. Please use photo capture / upload.');
      // Trigger file picker fallback with capture attribute
      fileInputRef.current?.click();
    }
  };

  const captureCameraPhoto = async () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob | null>(res => canvas.toBlob(res, 'image/jpeg', 0.95));
    if (blob) {
      const file = new File([blob], `scan_page_${Date.now()}.jpg`, { type: 'image/jpeg' });
      await addImageFile(file);
    }
    stopCamera();
  };

  const addImageFile = async (file: File) => {
    setIsProcessing(true);
    try {
      const previewUrl = URL.createObjectURL(file);
      const corners = await detectDocumentCorners(file);
      const newPage: ScannedPageItem = {
        id: `page_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        sourceFile: file,
        previewUrl,
        rotation: 0,
        corners,
        enhancement: 'original',
      };
      setPages(prev => [...prev, newPage]);
      setActivePageIndex(pages.length);
    } catch (err) {
      console.error('Failed to import page image:', err);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    for (const f of files) {
      await addImageFile(f);
    }
    e.target.value = '';
  };

  // Corner movement via pointer / touch
  const handlePointerDownCorner = (cornerKey: keyof QuadCorners, e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDraggingCorner(cornerKey);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!draggingCorner || !activePage || !imageContainerRef.current) return;
    const rect = imageContainerRef.current.getBoundingClientRect();
    const clientX = Math.max(rect.left, Math.min(rect.right, e.clientX));
    const clientY = Math.max(rect.top, Math.min(rect.bottom, e.clientY));

    const x = Math.max(0.01, Math.min(0.99, (clientX - rect.left) / rect.width));
    const y = Math.max(0.01, Math.min(0.99, (clientY - rect.top) / rect.height));

    setPages(prev =>
      prev.map((p, idx) =>
        idx === activePageIndex
          ? {
              ...p,
              corners: {
                ...p.corners,
                [draggingCorner]: { x, y },
              },
            }
          : p
      )
    );
  };

  const handlePointerUp = () => {
    setDraggingCorner(null);
  };

  const rotateActivePage = () => {
    if (!activePage) return;
    const rotations: (0 | 90 | 180 | 270)[] = [0, 90, 180, 270];
    const nextRot = rotations[(rotations.indexOf(activePage.rotation) + 1) % rotations.length];
    setPages(prev =>
      prev.map((p, idx) => (idx === activePageIndex ? { ...p, rotation: nextRot } : p))
    );
  };

  const setPageEnhancement = (mode: EnhancementMode) => {
    setPages(prev =>
      prev.map((p, idx) => (idx === activePageIndex ? { ...p, enhancement: mode } : p))
    );
  };

  const removePage = (indexToRemove: number) => {
    setPages(prev => {
      const next = prev.filter((_, idx) => idx !== indexToRemove);
      if (activePageIndex >= next.length) {
        setActivePageIndex(Math.max(0, next.length - 1));
      }
      return next;
    });
  };

  const movePage = (from: number, to: number) => {
    if (to < 0 || to >= pages.length) return;
    setPages(prev => {
      const copy = [...prev];
      const [item] = copy.splice(from, 1);
      copy.splice(to, 0, item);
      return copy;
    });
    setActivePageIndex(to);
  };

  const handleExportPdf = async () => {
    if (!pages.length) return;
    setIsGeneratingPdf(true);
    try {
      // Process every page according to corners, rotation, and enhancement
      const renderedFiles: File[] = [];
      for (let i = 0; i < pages.length; i++) {
        const page = pages[i];
        const { blob } = await renderProcessedPage(page);
        const processedFile = new File([blob], `scanned_page_${i + 1}.jpg`, { type: 'image/jpeg' });
        renderedFiles.push(processedFile);
      }

      const safeFilename = `${courseCode.toLowerCase().replace(/[^a-z0-9]/g, '') || 'scanned-paper'}.pdf`;
      const pdf = await createPdfFromImageFiles(renderedFiles, safeFilename);
      onComplete(pdf, pages.length);
      onClose();
    } catch (err) {
      console.error('Failed to generate PDF:', err);
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-2 sm:p-4"
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
    >
      <div className="flex h-full w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-white/10 bg-[#12141A] text-white shadow-2xl">
        {/* Top Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-primary/20 text-primary">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-black tracking-tight">Academic Document Scanner</h2>
              <p className="text-[11px] text-white/60">
                {courseCode || 'Course Paper'} · {pages.length} {pages.length === 1 ? 'page' : 'pages'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="grid h-9 w-9 place-items-center rounded-xl bg-white/10 text-white/80 hover:bg-white/20 hover:text-white"
              title="Close scanner"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Live Camera View Overlay */}
        {isCameraActive ? (
          <div className="relative flex-1 bg-black flex flex-col items-center justify-center p-4">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="max-h-[70vh] w-full rounded-2xl object-contain shadow-md"
            />
            {/* Guide overlay */}
            <div className="pointer-events-none absolute inset-8 border-2 border-dashed border-teal-400/60 rounded-2xl" />
            <div className="mt-4 flex items-center gap-4">
              <button
                type="button"
                onClick={captureCameraPhoto}
                className="flex items-center gap-2 rounded-full bg-teal-500 px-6 py-3 font-bold text-black shadow-lg hover:bg-teal-400"
              >
                <Camera className="h-5 w-5" /> Snap Page
              </button>
              <button
                type="button"
                onClick={stopCamera}
                className="rounded-full bg-white/10 px-5 py-3 font-semibold text-white hover:bg-white/20"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-1 flex-col overflow-hidden md:flex-row">
            {/* Main Stage */}
            <div className="relative flex flex-1 flex-col items-center justify-center overflow-hidden bg-black/40 p-4">
              {activePage ? (
                <div
                  ref={imageContainerRef}
                  className="relative max-h-[55vh] sm:max-h-[65vh] max-w-full select-none"
                  style={{
                    transform: `rotate(${activePage.rotation}deg)`,
                    transition: 'transform 0.2s ease',
                  }}
                >
                  <img
                    src={activePage.previewUrl}
                    alt={`Page ${activePageIndex + 1}`}
                    className="max-h-[55vh] sm:max-h-[65vh] w-auto rounded-lg object-contain pointer-events-none"
                    draggable={false}
                  />

                  {/* Corner handles overlay (only in crop tab) */}
                  {activeTab === 'crop' && (
                    <svg className="absolute inset-0 h-full w-full pointer-events-none overflow-visible">
                      <polygon
                        points={`
                          ${activePage.corners.topLeft.x * 100}%,${activePage.corners.topLeft.y * 100}% 
                          ${activePage.corners.topRight.x * 100}%,${activePage.corners.topRight.y * 100}% 
                          ${activePage.corners.bottomRight.x * 100}%,${activePage.corners.bottomRight.y * 100}% 
                          ${activePage.corners.bottomLeft.x * 100}%,${activePage.corners.bottomLeft.y * 100}%
                        `}
                        fill="rgba(79, 70, 229, 0.2)"
                        stroke="#4F46E5"
                        strokeWidth="2.5"
                        strokeDasharray="4 4"
                      />
                    </svg>
                  )}

                  {activeTab === 'crop' && (
                    <>
                      {(['topLeft', 'topRight', 'bottomRight', 'bottomLeft'] as const).map(k => (
                        <div
                          key={k}
                          onPointerDown={e => handlePointerDownCorner(k, e)}
                          style={{
                            left: `${activePage.corners[k].x * 100}%`,
                            top: `${activePage.corners[k].y * 100}%`,
                          }}
                          className="absolute -translate-x-1/2 -translate-y-1/2 z-20 h-6 w-6 rounded-full border-2 border-white bg-indigo-600 shadow-md cursor-grab active:cursor-grabbing hover:scale-125 transition-transform"
                        />
                      ))}
                    </>
                  )}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center p-8 text-center text-white/50">
                  <div className="grid h-16 w-16 place-items-center rounded-2xl bg-white/5 mb-3">
                    <FileText className="h-8 w-8 text-white/40" />
                  </div>
                  <p className="text-sm font-bold text-white/80">No scanned pages yet</p>
                  <p className="text-xs text-white/50 max-w-xs mt-1">
                    Take photos of exam question sheets or select existing paper photos to compile into a PDF.
                  </p>
                  {cameraError && <p className="text-xs text-amber-400 mt-2 font-medium">{cameraError}</p>}
                </div>
              )}

              {/* Action Toolbar on Bottom of Stage */}
              <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={startCamera}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-teal-500/20 text-teal-300 border border-teal-500/30 px-3.5 text-xs font-bold hover:bg-teal-500/30"
                >
                  <Camera className="h-4 w-4" /> Camera Snap
                </button>
                <label className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-white/10 px-3.5 text-xs font-bold hover:bg-white/20 cursor-pointer">
                  <Upload className="h-4 w-4" /> Pick Photo(s)
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    capture="environment"
                    onChange={handleFileInputChange}
                    className="sr-only"
                  />
                </label>
                {activePage && (
                  <>
                    <button
                      type="button"
                      onClick={rotateActivePage}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-white/10 px-3 text-xs font-bold hover:bg-white/20"
                      title="Rotate 90 degrees"
                    >
                      <RotateCw className="h-4 w-4" /> Rotate
                    </button>
                    <button
                      type="button"
                      onClick={() => removePage(activePageIndex)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-rose-500/20 text-rose-300 border border-rose-500/30 px-3 text-xs font-bold hover:bg-rose-500/30"
                      title="Remove current page"
                    >
                      <Trash2 className="h-4 w-4" /> Delete Page
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Side Controls & Page Thumbnails */}
            <div className="w-full md:w-80 border-t md:border-t-0 md:border-l border-white/10 bg-[#161820] flex flex-col p-4 overflow-y-auto">
              {/* Tab Selector */}
              <div className="flex rounded-xl bg-white/5 p-1 mb-4 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setActiveTab('crop')}
                  className={`flex-1 py-1.5 rounded-lg transition-all ${
                    activeTab === 'crop' ? 'bg-primary text-white shadow-sm' : 'text-white/60 hover:text-white'
                  }`}
                >
                  Corner Crop
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('filter')}
                  className={`flex-1 py-1.5 rounded-lg transition-all ${
                    activeTab === 'filter' ? 'bg-primary text-white shadow-sm' : 'text-white/60 hover:text-white'
                  }`}
                >
                  Enhance
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('review')}
                  className={`flex-1 py-1.5 rounded-lg transition-all ${
                    activeTab === 'review' ? 'bg-primary text-white shadow-sm' : 'text-white/60 hover:text-white'
                  }`}
                >
                  Pages ({pages.length})
                </button>
              </div>

              {/* Controls Body */}
              <div className="flex-1 space-y-4">
                {activeTab === 'crop' && (
                  <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5 text-xs space-y-2">
                    <p className="font-bold text-white">Adjust Document Corners</p>
                    <p className="text-white/60 leading-relaxed">
                      Drag the corner points to match the edges of the printed paper. The scanner will automatically straighten perspective and crop out the table/background.
                    </p>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!activePage) return;
                        const detected = await detectDocumentCorners(activePage.sourceFile);
                        setPages(prev =>
                          prev.map((p, idx) => (idx === activePageIndex ? { ...p, corners: detected } : p))
                        );
                      }}
                      className="mt-2 w-full h-8 rounded-lg bg-white/10 font-bold hover:bg-white/20 text-white"
                    >
                      Auto-Detect Corners
                    </button>
                  </div>
                )}

                {activeTab === 'filter' && activePage && (
                  <div className="space-y-3">
                    <p className="text-xs font-black uppercase tracking-wider text-white/70">Readability Filters</p>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {(
                        [
                          { id: 'original', label: 'Original', desc: 'No alteration' },
                          { id: 'color_enhanced', label: 'Color Boost', desc: 'Sharpen ink & diagrams' },
                          { id: 'grayscale', label: 'Clean Grayscale', desc: 'Smooth shadows' },
                          { id: 'bw_high_contrast', label: 'High Contrast', desc: 'Crisp black text' },
                        ] as const
                      ).map(filter => {
                        const active = activePage.enhancement === filter.id;
                        return (
                          <button
                            key={filter.id}
                            type="button"
                            onClick={() => setPageEnhancement(filter.id)}
                            className={`p-2.5 rounded-xl border text-left transition-all ${
                              active
                                ? 'bg-primary/20 border-primary text-white shadow-sm'
                                : 'bg-white/5 border-white/10 text-white/70 hover:bg-white/10 hover:text-white'
                            }`}
                          >
                            <p className="font-bold text-xs">{filter.label}</p>
                            <p className="text-[10px] text-white/50">{filter.desc}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Thumbnails strip */}
                <div className="space-y-2 pt-2">
                  <div className="flex items-center justify-between text-xs font-bold text-white/70">
                    <span>Scanned Pages ({pages.length})</span>
                    {pages.length > 1 && (
                      <span className="text-[10px] text-white/50">Reorder with arrows</span>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2 max-h-48 overflow-y-auto pr-1">
                    {pages.map((p, idx) => (
                      <div
                        key={p.id}
                        onClick={() => setActivePageIndex(idx)}
                        className={`group relative aspect-[3/4] rounded-lg border overflow-hidden cursor-pointer ${
                          idx === activePageIndex
                            ? 'border-primary ring-2 ring-primary/40'
                            : 'border-white/10 opacity-70 hover:opacity-100'
                        }`}
                      >
                        <img src={p.previewUrl} alt="" className="h-full w-full object-cover" />
                        <span className="absolute bottom-1 left-1 rounded bg-black/70 px-1 text-[10px] font-bold">
                          {idx + 1}
                        </span>
                        {pages.length > 1 && idx === activePageIndex && (
                          <div className="absolute top-1 right-1 flex gap-0.5">
                            {idx > 0 && (
                              <button
                                type="button"
                                onClick={e => {
                                  e.stopPropagation();
                                  movePage(idx, idx - 1);
                                }}
                                className="h-5 w-5 rounded bg-black/80 grid place-items-center text-white"
                                title="Move left"
                              >
                                <ChevronLeft className="h-3 w-3" />
                              </button>
                            )}
                            {idx < pages.length - 1 && (
                              <button
                                type="button"
                                onClick={e => {
                                  e.stopPropagation();
                                  movePage(idx, idx + 1);
                                }}
                                className="h-5 w-5 rounded bg-black/80 grid place-items-center text-white"
                                title="Move right"
                              >
                                <ChevronRight className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Bottom Actions */}
              <div className="mt-4 pt-4 border-t border-white/10 space-y-2">
                <button
                  type="button"
                  onClick={handleExportPdf}
                  disabled={!pages.length || isGeneratingPdf}
                  className="w-full h-11 rounded-xl bg-primary hover:bg-indigo-600 font-bold text-xs uppercase tracking-wider text-white flex items-center justify-center gap-2 shadow-lg disabled:opacity-50 transition-all"
                >
                  {isGeneratingPdf ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Compiling PDF…
                    </>
                  ) : (
                    <>
                      <Check className="h-4 w-4" /> Save as Document PDF ({pages.length})
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full h-9 rounded-xl bg-white/5 font-semibold text-xs text-white/70 hover:bg-white/10"
                >
                  Discard Scan
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
