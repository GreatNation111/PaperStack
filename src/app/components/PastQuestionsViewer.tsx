import { StackyArt } from './StackyArt';
import { campusPath } from '@/lib/currentSchool';
import { PaperToolbar } from './PaperToolbar';
import { Minimize2, Sparkles, X } from 'lucide-react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { Paper, usePaper, useBookmarks, useDownloadedPapers, useUserProfile, recordRecentCourse } from '@/hooks/useData';
import { useState, useEffect, useLayoutEffect, useRef, useMemo } from 'react';
import { useAuth } from '@/app/context/AuthContext';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { getOfflinePaper } from '@/lib/indexedDB';
import { userFacingError } from '@/utils/userFacingError';
import { toast } from '@/lib/toast';
import { getConfiguredPdfJs } from '@/utils/pdfjsConfig';
import { PdfDocumentSkeleton } from './LoadingSkeleton';
import { AskStackyPill } from '@/features/ai/AskStackyPill';
import { markValueMoment } from '@/lib/growth';
import { trackPositiveMoment } from '@/lib/ratePrompt';
import { QuestionCrop, ScanReasonChips, cropCanvasJpeg, type CropBox } from '@/app/components/PaperViewerTools';
import { paperShareText, type ScanReason } from '@/lib/paperShare';
import { sanitizeRichHtml } from '@/lib/sanitizeHtml';
import { recordPaperOpen } from '@/features/study-card/trackStudy';
import { nativeShare } from '@/lib/growthClient';
import { SITE_ORIGIN, SUPPORT_EMAIL } from '@/lib/siteConfig';
import { isNativeApp } from '@/native/platform';
import { clampPaperZoom } from '@/native/experience';

/**
 * Canvas-based PDF viewer using pdf.js.
 * Avoids cross-origin iframe blocking (e.g. Brave, Safari).
 */
const pdfSessionCache = new Map<string, ArrayBuffer>();

type PdfSource = { data: ArrayBuffer };

async function blobToArrayBuffer(data: Blob | ArrayBuffer | string) {
  if (data instanceof Blob) return data.arrayBuffer();
  if (data instanceof ArrayBuffer) return data;
  throw new Error('Saved PDF is not valid binary data.');
}

function validatePdfBytes(buffer: ArrayBuffer) {
  if (buffer.byteLength < 5) throw new Error('PDF file is empty.');
  const header = new TextDecoder().decode(new Uint8Array(buffer.slice(0, 5)));
  if (header !== '%PDF-') throw new Error('Downloaded file is not a valid PDF.');
}

async function fetchPdfBytes(url: string) {
  const response = await fetch(url, { cache: 'force-cache' });
  if (!response.ok) throw new Error(`PDF download failed: ${response.status}`);
  const contentType = response.headers.get('content-type') || 'application/pdf';
  const buffer = await response.arrayBuffer();
  validatePdfBytes(buffer);
  return { buffer, contentType };
}

async function inlineImagesForOffline(html: string) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const images = Array.from(doc.querySelectorAll('img[src]'));

  await Promise.all(images.map(async image => {
    const src = image.getAttribute('src');
    if (!src || src.startsWith('data:') || src.startsWith('blob:')) return;

    try {
      const response = await fetch(src);
      if (!response.ok) return;
      const blob = await response.blob();
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });
      image.setAttribute('src', dataUrl);
    } catch (err) {
      console.warn('Could not cache native document image for offline use:', err);
    }
  }));

  return doc.body.innerHTML;
}

function PdfCanvasViewer({ source, scale, retryKey, onRetry, cropPage, onLongPress, onSnap }: {
  source: PdfSource;
  scale: number;
  retryKey: number;
  onRetry?: () => void;
  cropPage?: number | null;
  onLongPress?: (pageNumber: number) => void;
  onSnap?: (pageNumber: number, image: { mimeType: 'image/jpeg'; data: string }) => void;
}) {
  const [pageCount, setPageCount] = useState(0);
  const [pdfLoading, setPdfLoading] = useState(true);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const pdfDocRef = useRef<any>(null);

  // Load the PDF document once
  useEffect(() => {
    let cancelled = false;
    setPdfLoading(true);
    setPdfError(null);

    const loadPdf = async () => {
      try {
        const pdfjs = await getConfiguredPdfJs();
        const loadingTask = pdfjs.getDocument({
          data: new Uint8Array(source.data.slice(0)),
          disableAutoFetch: false,
          disableStream: false,
        });
        const pdf = await loadingTask.promise;
        if (cancelled) { await pdf.destroy(); return; }
        pdfDocRef.current = pdf;
        setPageCount(pdf.numPages);
        setPdfLoading(false);
      } catch (err: any) {
        console.error('PDF load error:', err);
        if (!cancelled) {
          setPdfError(userFacingError(err, 'This paper could not be opened. Try again or pick another paper.'));
          setPdfLoading(false);
        }
      }
    };
    loadPdf();

    return () => {
      cancelled = true;
      if (pdfDocRef.current) {
        pdfDocRef.current.destroy();
        pdfDocRef.current = null;
      }
    };
  }, [source, retryKey]);

  if (pdfLoading) {
    return (
      <div role="status" aria-busy="true" className="w-full py-4">
        <span className="sr-only">Loading PDF</span>
        <PdfDocumentSkeleton />
      </div>
    );
  }

  if (pdfError) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-4 text-center">
        <p className="text-destructive text-sm">{pdfError}</p>
        <button
          onClick={onRetry}
          className="flex items-center gap-2 px-5 py-2.5 bg-primary text-primary-foreground rounded-full text-sm font-medium hover:bg-primary/90 transition-colors"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center shrink-0 mx-auto gap-3" style={{ width: scale * 100 + '%', maxWidth: 800 * scale }}>
      {Array.from({ length: pageCount }, (_, index) => (
        <PdfPageCanvas
          key={index + 1}
          pdf={pdfDocRef.current}
          pageNumber={index + 1}
          scale={scale}
          cropping={cropPage === index + 1}
          onLongPress={() => onLongPress?.(index + 1)}
          onSnap={(image) => onSnap?.(index + 1, image)}
        />
      ))}
    </div>
  );
}

function PdfPageCanvas({ pdf, pageNumber, scale, cropping = false, onLongPress, onSnap }: {
  pdf: any;
  pageNumber: number;
  scale: number;
  cropping?: boolean;
  onLongPress?: () => void;
  onSnap?: (image: { mimeType: 'image/jpeg'; data: string }) => void;
}) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [shouldRender, setShouldRender] = useState(pageNumber === 1);
  const [height, setHeight] = useState(520);
  const [pageWidth, setPageWidth] = useState<number>();
  const [ready, setReady] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [pressPoint, setPressPoint] = useState<{ x: number; y: number }>();
  useEffect(() => { if (!cropping) setPressPoint(undefined); }, [cropping]);
  const origin = useRef({ x: 0, y: 0 });
  const hold = useRef<number | null>(null);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper || shouldRender) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShouldRender(true);
          observer.disconnect();
        }
      },
      { rootMargin: '900px 0px' }
    );

    observer.observe(wrapper);
    return () => observer.disconnect();
  }, [shouldRender]);

  useEffect(() => {
    if (!pdf || !shouldRender || !canvasRef.current) return;

    let cancelled = false;
    let renderTask: any;

    const renderPage = async () => {
      setRenderError(null);
      const page = await pdf.getPage(pageNumber);
      if (cancelled) return;

      const viewport = page.getViewport({ scale: scale * 1.5 });
      const canvas = canvasRef.current;
      if (!canvas) return;

      canvas.width = viewport.width;
      canvas.height = viewport.height;
      setPageWidth(viewport.width);
      setHeight(viewport.height);

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      renderTask = page.render({ canvasContext: ctx, viewport, canvas } as any);
      await renderTask.promise;
      if (!cancelled) setReady(true);
    };

    renderPage().catch(err => {
      if (!cancelled && err?.name !== 'RenderingCancelledException') {
        console.error(`PDF page ${pageNumber} render error:`, err);
        setRenderError(userFacingError(err, 'This page could not render.'));
      }
    });

    return () => {
      cancelled = true;
      renderTask?.cancel?.();
    };
  }, [pdf, pageNumber, scale, shouldRender]);

  const clearHold = () => {
    if (hold.current) window.clearTimeout(hold.current);
    hold.current = null;
  };

  useEffect(() => () => clearHold(), []);

  const snapBox = (box: CropBox) => {
    const canvas = canvasRef.current;
    if (!canvas || !onSnap) return;
    const image = cropCanvasJpeg(canvas, box);
    if (!image) {
      toast.error('Draw a smaller box around the question.');
      return;
    }
    onSnap(image);
  };

  return (
    <div
      ref={wrapperRef}
      className="relative w-full shrink-0 flex justify-center"
      style={{ minHeight: shouldRender ? undefined : `${height}px` }}
      onPointerDown={(event) => {
        if (!event.isPrimary) { clearHold(); return; } // A second finger belongs to a pinch.
        if (!ready || cropping || (event.target as HTMLElement).closest('button')) return;
        const startX = event.clientX;
        const startY = event.clientY;
        clearHold();
        const bounds = canvasRef.current?.getBoundingClientRect();
        if (!bounds || !onLongPress) return;
        hold.current = window.setTimeout(() => {
          hold.current = null;
          setPressPoint({ x: (startX - bounds.left) / bounds.width, y: (startY - bounds.top) / bounds.height });
          onLongPress();
        }, 480);
        origin.current = { x: startX, y: startY };
      }}
      onPointerMove={event => {
        if (Math.hypot(event.clientX - origin.current.x, event.clientY - origin.current.y) > 10) clearHold();
      }}
      onPointerCancel={clearHold}
      onPointerLeave={clearHold}
      onPointerUp={clearHold}
      onContextMenu={event => {
        if (ready) event.preventDefault();
      }}
    >
      {shouldRender ? (
        renderError ? (
          <div className="w-full min-h-[280px] rounded bg-card border border-border p-6 text-center text-sm text-destructive flex items-center justify-center">
            Page {pageNumber} could not render: {renderError}
          </div>
        ) : (
          <div className="relative w-full" style={{ maxWidth: pageWidth }}>
            <canvas
              data-page={ready ? pageNumber : undefined}
              ref={canvasRef}
              className="block w-full h-auto rounded shadow-[0_2px_12px_rgba(0,0,0,0.15)] bg-white"
            />
            {cropping && <QuestionCrop initialPoint={pressPoint} onConfirm={snapBox} />}
          </div>
        )
      ) : (
        <div className="w-full h-full min-h-[520px] rounded bg-card/60 border border-border animate-pulse" />
      )}
    </div>
  );
}

export function PastQuestionsViewer(_props: { onBack: () => void; courseCode?: string }) {
  const { paperId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, userProfile } = useAuth();
  const [showUpsellModal, setShowUpsellModal] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportBusy, setReportBusy] = useState(false);
  const [removalSent, setRemovalSent] = useState(false);
  const viewer = useRef<HTMLDivElement>(null);
  const [cropPage, setCropPage] = useState<number | null>(null);
  // Keep the pressed part of the page in place as the selection instructions appear.
  const anchor = useRef<{ canvas: HTMLCanvasElement; top: number } | null>(null);
  const selectPage = (page: number) => {
    const canvas = viewer.current?.querySelector<HTMLCanvasElement>(`canvas[data-page="${page}"]`);
    if (canvas) anchor.current = { canvas, top: canvas.getBoundingClientRect().top };
    setReportOpen(false);
    setCropPage(page);
  };
  useLayoutEffect(() => {
    if (anchor.current && viewer.current) {
      const { canvas, top } = anchor.current;
      viewer.current.scrollTop += canvas.getBoundingClientRect().top - top;
      anchor.current = null;
    }
  }, [cropPage]);

  const { paper: fetchedPaper, loading } = usePaper(paperId);
  const devSample: Paper | null = import.meta.env.DEV && paperId === 'sample'
    ? {
      id: 'sample',
      title: 'The Use of English',
      code: 'GSP 101',
      year: '2023',
      semester: 'Second',
      type: 'Exam',
      downloads: 0,
      richTextContent: '<h2>Question 1</h2><p>With one example each, distinguish between denotation and connotation. (10 marks)</p><h2>Question 2</h2><p>What is a topic sentence, and what job does it do in a paragraph? (10 marks)</p>',
    }
    : null;
  const { papers: downloadedPapers } = useDownloadedPapers(user?.uid);
  const { profile: liveProfile } = useUserProfile(user?.uid);
  
  const downloadedPaper = downloadedPapers.find(p => p.id === paperId);
  const paper = (location.state?.paper as Paper | undefined) || fetchedPaper || downloadedPaper || (!loading ? devSample : null);

  // Record this course in Recently Viewed whenever a paper is opened
  useEffect(() => {
    if (paper) {
      markValueMoment();
      if (paper.id) trackPositiveMoment('paper', paper.id);
    }
  }, [paper?.id]);

  useEffect(() => {
    if (user?.uid && paper) {
      const targetCourseId = paper.courseId || paperId;
      if (targetCourseId) {
        recordRecentCourse(user.uid, targetCourseId, paper).catch(err => {
          console.warn('[PastQuestionsViewer] Could not record recent course:', err);
        });
      }
    }
  }, [user?.uid, paper?.id, paper?.courseId, paperId]);

  useEffect(() => {
    if (!user?.uid || !paper?.id || paper.id === 'sample') return;
    recordPaperOpen(user.uid, {
      paperId: paper.id,
      courseId: paper.courseId,
      departmentId: paper.departmentId,
    }).catch(() => {});
  }, [user?.uid, paper?.id, paper?.courseId, paper?.departmentId]);

  const { bookmarkIds } = useBookmarks(user?.uid);
  const isBookmarked = paper?.courseId ? bookmarkIds.includes(paper.courseId) : false;

  const isDownloaded = downloadedPapers.some(p => p.id === paper?.id);

  const [offlinePdfData, setOfflinePdfData] = useState<ArrayBuffer | null>(null);
  const [pdfLoadError, setPdfLoadError] = useState<string | null>(null);
  const [pdfLoadingBytes, setPdfLoadingBytes] = useState(false);
  const [offlineHtml, setOfflineHtml] = useState<string | null>(null);
  const [offlineTitle, setOfflineTitle] = useState('');
  const [hasOfflineCopy, setHasOfflineCopy] = useState(false);
  const [pdfRetryKey, setPdfRetryKey] = useState(0);

  const loadPdfForViewing = async () => {
    if (!paperId) return;
    setPdfLoadError(null);
    try {
      const cached = pdfSessionCache.get(paperId);
      if (cached) {
        setOfflinePdfData(cached);
        return;
      }

      const data = await getOfflinePaper(paperId);
      if (data?.type === 'pdf') {
        const buffer = await blobToArrayBuffer(data.data);
        validatePdfBytes(buffer);
        pdfSessionCache.set(paperId, buffer);
        setOfflinePdfData(buffer);
        setOfflineHtml(null);
        setOfflineTitle(data.title || '');
        setHasOfflineCopy(true);
        return;
      }

      if (!paper?.pdfUrl) return;
      if (!navigator.onLine) {
        setPdfLoadError('You are offline and this paper has not been downloaded yet. Connect to the internet or download it first.');
        return;
      }
      setPdfLoadingBytes(true);
      const { buffer } = await fetchPdfBytes(paper.pdfUrl);
      pdfSessionCache.set(paperId, buffer);
      setOfflinePdfData(buffer);
    } catch (err) {
      console.error('Error loading PDF for viewing:', err);
      setPdfLoadError(userFacingError(err, 'This paper could not be opened. Try again or pick another paper.'));
    } finally {
      setPdfLoadingBytes(false);
    }
  };

  const loadOfflineNativeDoc = async () => {
    if (!paperId) return;
    try {
      const data = await getOfflinePaper(paperId);
      if (data?.type === 'html') {
        setOfflineHtml(data.data as string);
        setOfflineTitle(data.title || '');
        setHasOfflineCopy(true);
      }
    } catch (err) {
      console.error('Error loading offline native document:', err);
    }
  };

  useEffect(() => {
    void loadOfflineNativeDoc();
    void loadPdfForViewing();
  }, [paperId, paper?.pdfUrl, paper?.richTextContent]);

  const [scale, setScale] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const pdfSource = useMemo<PdfSource | null>(() => (
    offlinePdfData ? { data: offlinePdfData } : null
  ), [offlinePdfData]);

  const reader = useRef<HTMLDivElement>(null);
  const toggleFullscreen = () => {
    if (isFullscreen) {
      setIsFullscreen(false);
      if (document.fullscreenElement === reader.current && document.fullscreenElement) {
        void document.exitFullscreen().catch(() => {});
      }
      return;
    }
    setReportOpen(false);
    setIsFullscreen(true);
    // iPhone Safari may not offer element fullscreen. Keep immersive reading available there.
    if (document.fullscreenEnabled && reader.current?.requestFullscreen) {
      void reader.current.requestFullscreen().catch(() => {});
    }
  };

  useEffect(() => {
    if (!isFullscreen) return;
    const changed = () => { if (!document.fullscreenElement) setIsFullscreen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setIsFullscreen(false); };
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('fullscreenchange', changed);
    document.addEventListener('keydown', escape);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener('fullscreenchange', changed);
      document.removeEventListener('keydown', escape);
    };
  }, [isFullscreen]);

  const handleDownload = async () => {
    if (!paper?.pdfUrl && !paper?.richTextContent) return;
    
    const profile = liveProfile || userProfile;
    // Premium limit check: max 3 downloads for free users
    if (!profile?.isPremium && (profile?.downloadsCount || 0) >= 3) {
      setShowUpsellModal(true);
      return;
    }

    try {
      setIsDownloading(true);
      
      const { savePaperOffline } = await import('@/lib/indexedDB');
      const { recordPaperDownload } = await import('@/hooks/useData');

      if (paper.pdfUrl) {
        const cached = pdfSessionCache.get(paper.id);
        const result = cached
          ? { buffer: cached, contentType: 'application/pdf' }
          : await fetchPdfBytes(paper.pdfUrl);
        pdfSessionCache.set(paper.id, result.buffer);
        await savePaperOffline(
          paper.id,
          'pdf',
          new Blob([result.buffer], { type: result.contentType || 'application/pdf' }),
          { title: paper.title || `${paper.code} ${paper.year}`, contentType: result.contentType || 'application/pdf' }
        );
        
        // Update local viewer to use offline copy immediately
        setOfflinePdfData(result.buffer);
        setHasOfflineCopy(true);
      } else if (paper.richTextContent) {
        // Native Doc Offline Download
        const offlineHtmlContent = await inlineImagesForOffline(sanitizeRichHtml(paper.richTextContent));
        await savePaperOffline(paper.id, 'html', offlineHtmlContent, { title: paper.title || `${paper.code} ${paper.year}` });
        setOfflineHtml(offlineHtmlContent);
        setHasOfflineCopy(true);
      }

      if (user) {
        await recordPaperDownload(user.uid, paper);
        // Increment download count if not premium
        if (!profile?.isPremium) {
          const nextDownloadCount = (profile?.downloadsCount || 0) + 1;
          await updateDoc(doc(db, 'users', user.uid), { downloadsCount: nextDownloadCount });
        }
      }
      
      toast.success({ title: 'Saved offline', description: <span className="flex items-center gap-3"><StackyArt scene="saved" pro={!!profile?.isPremium} size={56}/>You can open it in the Library.</span> });
    } catch (error) {
      console.error('Download failed:', error);
      toast.error({ title: 'Could not save offline', description: 'Check your connection and try again.' });
    } finally {
      setIsDownloading(false);
    }
  };

  const shareUrl = paper?.id ? `${SITE_ORIGIN}/share/${paper.id}` : '';
  const shareText = paper ? paperShareText(paper.code || '', String(paper.year || ''), shareUrl) : '';

  const sharePaper = async () => {
    if (!shareUrl) return;
    if (await nativeShare(paper?.code || 'PaperStack', shareText.replace(shareUrl, '').trim(), shareUrl)) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast.success('Paper link copied');
    } catch {
      window.prompt('Copy the paper link', shareUrl);
    }
  };

  const toggleSelection = () => {
    if (cropPage !== null) return setCropPage(null);
    const area = viewer.current;
    if (!area) return;
    const bounds = area.getBoundingClientRect();
    let page = 0;
    let largest = 0;
    area.querySelectorAll<HTMLCanvasElement>('canvas[data-page]').forEach(canvas => {
      const rect = canvas.getBoundingClientRect();
      const visible = Math.min(bounds.bottom, rect.bottom) - Math.max(bounds.top, rect.top);
      if (visible > largest) {
        largest = visible;
        page = Number(canvas.dataset.page);
      }
    });
    if (!page) return toast.info('Wait for the page to load, then try again.');
    selectPage(page);
  };

  const sendReport = async (reason: ScanReason, note: string) => {
    if (!user || !paper || reportBusy) return;
    setReportBusy(true);
    try {
      await addDoc(collection(db, campusPath('scan_reports')), {
        uid: user.uid,
        paperId: paper.id.slice(0, 200),
        courseCode: (paper.code || '').slice(0, 40),
        year: String(paper.year || '').slice(0, 20),
        reason,
        note: note.slice(0, 280),
        resolved: false,
        createdAt: serverTimestamp(),
      });
      setReportOpen(false);
      if (reason === 'copyright') setRemovalSent(true);
      toast.success(reason === 'copyright'
        ? { title: 'Removal request received', description: `We will review it within 72 hours. You can also email ${SUPPORT_EMAIL}.` }
        : 'Thanks. We will look at that scan.');
    } catch (error) {
      toast.error(userFacingError(error, 'Could not send that report.'));
    } finally {
      setReportBusy(false);
    }
  };

  const sendSnap = (image: { mimeType: 'image/jpeg'; data: string }) => {
    if (!paper) return;
    setCropPage(null);
    navigate('/stacky', {
      state: {
        paper: {
          id: paper.id,
          code: paper.code,
          title: paper.title,
          year: paper.year,
          semester: paper.semester,
          courseId: paper.courseId,
          departmentId: paper.departmentId,
        },
        snap: image,
        ask: 'Explain this question.',
      },
    });
  };

  const handleBack = () => {
    if (window.history.length > 2) {
      navigate(-1);
    } else {
      navigate('/past-questions');
    }
  };

  const hasRenderableOfflinePaper = !!offlineHtml || !!offlinePdfData;
  // Confine two-finger zoom to the store reader. Let one-finger scrolling and
  // the crop tool keep their gestures; no document-wide pinch/zoom restriction.
  useEffect(() => {
    const element = viewer.current;
    if (!isNativeApp() || !element || cropPage !== null) return;
    let pinch: { distance: number; start: number; target: number } | null = null;
    const distance = (touches: TouchList) => Math.hypot(
      touches[0].clientX - touches[1].clientX,
      touches[0].clientY - touches[1].clientY,
    );
    const start = (event: TouchEvent) => {
      if (event.touches.length !== 2) return;
      const width = distance(event.touches);
      if (width > 0) pinch = { distance: width, start: scale, target: scale };
    };
    const move = (event: TouchEvent) => {
      if (!pinch || event.touches.length !== 2) return;
      if (event.cancelable) event.preventDefault();
      pinch.target = clampPaperZoom(pinch.start * distance(event.touches) / pinch.distance);
    };
    const finish = (event: TouchEvent) => {
      if (!pinch || event.touches.length >= 2) return;
      const target = pinch.target;
      pinch = null;
      // Render PDF canvases once on release, rather than rerender every frame.
      setScale(target);
    };
    const cancel = () => { pinch = null; };
    element.addEventListener('touchstart', start, { passive: true });
    element.addEventListener('touchmove', move, { passive: false });
    element.addEventListener('touchend', finish, { passive: true });
    element.addEventListener('touchcancel', cancel, { passive: true });
    return () => {
      element.removeEventListener('touchstart', start);
      element.removeEventListener('touchmove', move);
      element.removeEventListener('touchend', finish);
      element.removeEventListener('touchcancel', cancel);
    };
  }, [paperId, loading, paper, hasRenderableOfflinePaper, cropPage, scale, isFullscreen]);

  if (loading && !paper && !hasRenderableOfflinePaper) {
    return (
      <div role="status" aria-busy="true" className="min-h-screen bg-background text-foreground pt-16">
        <span className="sr-only">Loading paper</span>
        <PdfDocumentSkeleton />
      </div>
    );
  }

  if (!paper && !hasRenderableOfflinePaper) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center text-foreground bg-background">
        <div className="text-xl font-bold mb-2">Paper Not Found</div>
        <p className="text-secondary mb-6">The requested paper could not be found.</p>
        <button onClick={handleBack} className="px-6 py-2 bg-primary text-primary-foreground rounded-full font-medium hover:bg-primary/90">
          Go Back
        </button>
      </div>
    );
  }

  return (
    <div ref={reader} className={`h-dvh flex flex-col bg-background ${isFullscreen ? 'fixed inset-0 z-[80] pt-safe' : 'relative'}`}>
      {isFullscreen ? (
        <button type="button" onClick={toggleFullscreen} aria-label="Exit full screen"
          data-exit-reader className="absolute right-2 z-30 grid size-11 place-items-center rounded-full bg-black/70 text-white shadow"
          style={{ top: 'calc(var(--ps-inset-top) + max(8px, var(--ps-top-gap)))', right: 'max(8px, env(safe-area-inset-right))' }}>
          <Minimize2 size={20} />
        </button>
      ) : <PaperToolbar
        title={paper?.code || offlineTitle || 'Saved paper'}
        subtitle={paper ? [paper.year, paper.semester].filter(Boolean).join(' · ') : undefined}
        onBack={handleBack}
        onDownload={handleDownload}
        available={Boolean(paper?.pdfUrl || paper?.richTextContent)}
        busy={isDownloading}
        saved={isDownloaded || hasOfflineCopy}
        scale={scale}
        onZoom={delta => setScale(s => clampPaperZoom(s + delta))}
        onShare={shareUrl ? sharePaper : undefined}
        onReport={paper && user ? () => { setCropPage(null); setReportOpen(open => !open); } : undefined}
        reportOpen={reportOpen}
        onCrop={paper && pdfSource && !offlineHtml && !paper.richTextContent ? toggleSelection : undefined}
        cropping={cropPage !== null}
        bookmarked={isBookmarked}
        onBookmark={paper?.courseId && user ? async () => {
          if (!paper.courseId) return;
          try {
            const { toggleBookmark } = await import('@/hooks/useData');
            await toggleBookmark(user.uid, paper.courseId, isBookmarked);
          } catch (error) {
            console.error(error);
            toast.error('Could not update the bookmark.');
          }
        } : undefined}
        fullscreen={isFullscreen}
        onFullscreen={toggleFullscreen}
        onRemoval={paper && user ? () => void sendReport('copyright', 'Removal request from the paper viewer.') : undefined}
        removalDisabled={reportBusy || removalSent}
        removalSent={removalSent}
      />}
      {reportOpen && (
        <ScanReasonChips busy={reportBusy} onPick={(reason, note) => void sendReport(reason, note)} />
      )}

      {cropPage !== null && (
        <div className={`flex shrink-0 items-center gap-2 bg-indigo-600 text-white px-4 py-2 text-sm ${isFullscreen ? "pr-16" : ""}`}>
          <span role="status" className="flex-1">Page {cropPage} · Tap or drag to select. Drag corners to resize or move the box from the middle.</span>
          <button className="min-h-11 px-2 font-semibold" onClick={() => setCropPage(null)}>Cancel</button>
        </div>
      )}
      {/* Viewer Area */}
      <div ref={viewer} data-paper-reader className={`flex-1 min-h-0 overflow-auto flex justify-start bg-muted/30 ${isNativeApp() && cropPage === null ? 'touch-pan-x touch-pan-y' : ''} ${isFullscreen && cropPage === null ? 'pb-safe' : 'p-4 pb-24'}`}>
        {(offlineHtml || (paper && paper.richTextContent)) ? (
          <div
            className="ps-paper-document shrink-0 mx-auto bg-card shadow-xl origin-top rounded-lg mb-8 border border-border"
            style={{
              width: scale * 100 + '%',
              maxWidth: 800 * scale,
              height: 'max-content',
              fontSize: `${scale}rem`
            }}
          >
            <div
              className="native-doc-page native-doc-readonly"
              dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(offlineHtml || paper?.richTextContent || '') }}
            />
          </div>
        ) : pdfLoadingBytes ? (
          <div role="status" aria-busy="true" className="w-full py-4">
            <span className="sr-only">Loading PDF</span>
            <PdfDocumentSkeleton />
          </div>
        ) : pdfSource ? (
          <PdfCanvasViewer
            source={pdfSource}
            scale={scale}
            retryKey={pdfRetryKey}
            cropPage={cropPage}
            onLongPress={paper ? selectPage : undefined}
            onSnap={(_page, image) => sendSnap(image)}
            onRetry={() => {
              void loadPdfForViewing();
              setPdfRetryKey(key => key + 1);
            }}
          />
        ) : pdfLoadError ? (
          <div className="flex flex-col items-center justify-center py-20 gap-4 text-center text-secondary">
            <p className="text-destructive text-sm">{pdfLoadError}</p>
            <div className="flex gap-2">
              <button onClick={() => void loadPdfForViewing()} className="px-5 py-2 bg-primary text-primary-foreground rounded-full text-sm font-medium">
                Retry
              </button>
              <button onClick={() => window.location.reload()} className="px-5 py-2 bg-muted text-foreground rounded-full text-sm font-medium">
                Reload app
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-20 gap-4 text-center text-secondary">
            <p>No content available for this paper.</p>
            <button onClick={handleBack} className="px-5 py-2 bg-primary text-primary-foreground rounded-full text-sm font-medium">
              Go Back
            </button>
          </div>
        )}
      </div>
      {paper && cropPage === null && !isFullscreen && (
        <AskStackyPill
          pro={Boolean((liveProfile || userProfile)?.isPremium)}
          onClick={() => navigate('/stacky', {
            state: {
              paper: {
                id: paper.id,
                code: paper.code,
                title: paper.title,
                year: paper.year,
                semester: paper.semester,
                courseId: paper.courseId,
                departmentId: paper.departmentId,
              },
            },
          })}
        />
      )}

      {/* Premium Upsell Modal */}
      {showUpsellModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
          <div className="bg-card w-full max-w-xl rounded-2xl overflow-hidden shadow-2xl border border-border animate-in fade-in zoom-in-95 duration-200">
            <div className="p-6 text-center relative">
              <button
                onClick={() => setShowUpsellModal(false)}
                className="absolute right-4 top-4 text-secondary hover:text-foreground p-1"
              >
                <X className="w-5 h-5" />
              </button>
              <div className="w-16 h-16 bg-primary/10 text-primary rounded-full flex items-center justify-center mx-auto mb-4">
                <Sparkles className="w-8 h-8" />
              </div>
              <h3 className="text-xl font-bold text-foreground mb-2">
                You've saved 3 papers offline
              </h3>
              <p className="text-secondary text-sm mb-6">
                That's the free limit. Pro lets you save as many papers as you need, so they are there even when data is slow or expensive.
              </p>
              <div className="space-y-3">
                <button
                  onClick={() => navigate('/premium?reason=downloads')}
                  className="w-full py-3 bg-primary text-primary-foreground rounded-full font-medium hover:bg-primary/90 transition-colors"
                >
                  Get Pro
                </button>
                <button
                  onClick={() => setShowUpsellModal(false)}
                  className="w-full py-3 text-secondary hover:text-foreground font-medium transition-colors"
                >
                  Maybe Later
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
