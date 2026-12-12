import { ArrowLeft, Download, Bookmark, ZoomIn, ZoomOut, Minimize2, Maximize2, Loader2, Sparkles, X, CheckCircle } from 'lucide-react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { Paper, usePaper, useBookmarks, useDownloadedPapers, useUserProfile, recordRecentCourse } from '@/hooks/useData';
import { useState, useEffect, useRef, useMemo } from 'react';
import { useAuth } from '@/app/context/AuthContext';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { getOfflinePaper } from '@/lib/indexedDB';
import { userFacingError } from '@/utils/userFacingError';
import { toast } from '@/lib/toast';
import { getConfiguredPdfJs } from '@/utils/pdfjsConfig';
import { PaperStackLoader } from '@/app/components/PaperStackMark';
import { AskStackyPill } from '@/features/ai/AskStackyPill';
import { markValueMoment } from '@/lib/growth';
import { trackPositiveMoment } from '@/lib/ratePrompt';
import { PaperToolButtons, QuestionCrop, ScanReasonChips, cropCanvasJpeg, type CropBox } from '@/app/components/PaperViewerTools';
import { paperShareText, type ScanReason } from '@/lib/paperShare';
import { sanitizeRichHtml } from '@/lib/sanitizeHtml';
import { recordPaperOpen } from '@/features/study-card/trackStudy';
import { nativeShare, openWhatsApp } from '@/lib/growthClient';
import { isNativeApp } from '@/native/platform';
import { SITE_ORIGIN, SUPPORT_EMAIL } from '@/lib/siteConfig';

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
      <div className="flex flex-col items-center justify-center py-20 gap-3">
        <PaperStackLoader label="Loading PDF..." />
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
    <div className="flex flex-col items-center w-full max-w-[800px] gap-3">
      {Array.from({ length: pageCount }, (_, index) => (
        <PdfPageCanvas
          key={`${index + 1}-${scale}`}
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
  const [renderError, setRenderError] = useState<string | null>(null);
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
      canvas.style.maxWidth = `${viewport.width}px`;
      setHeight(viewport.height);

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      renderTask = page.render({ canvasContext: ctx, viewport, canvas } as any);
      await renderTask.promise;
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
      className="relative w-full flex justify-center"
      style={{ minHeight: shouldRender ? undefined : `${height}px` }}
      onPointerDown={(event) => {
        if (cropping || (event.target as HTMLElement).closest('button')) return;
        const startX = event.clientX;
        const startY = event.clientY;
        clearHold();
        hold.current = window.setTimeout(() => onLongPress?.(), 480);
        const move = (moveEvent: PointerEvent) => {
          if (Math.abs(moveEvent.clientX - startX) > 10 || Math.abs(moveEvent.clientY - startY) > 10) clearHold();
        };
        const up = () => {
          clearHold();
          window.removeEventListener('pointermove', move);
          window.removeEventListener('pointerup', up);
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
      }}
    >
      {shouldRender ? (
        renderError ? (
          <div className="w-full min-h-[280px] rounded bg-card border border-border p-6 text-center text-sm text-destructive flex items-center justify-center">
            Page {pageNumber} could not render: {renderError}
          </div>
        ) : (
          <div className="relative w-full">
            <canvas
              ref={canvasRef}
              className="block w-full h-auto rounded shadow-[0_2px_12px_rgba(0,0,0,0.15)] bg-white"
            />
            {cropping && <QuestionCrop onConfirm={snapBox} />}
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
  const [cropPage, setCropPage] = useState<number | null>(null);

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

  const toggleFullscreen = () => setIsFullscreen(!isFullscreen);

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
      
      toast.success({ title: 'Saved offline', description: 'You can open it in the Library.' });
    } catch (error) {
      console.error('Download failed:', error);
      toast.error({ title: 'Could not save offline', description: 'Check your connection and try again.' });
    } finally {
      setIsDownloading(false);
    }
  };

  const shareUrl = paper?.id ? `${SITE_ORIGIN}/share/${paper.id}` : '';
  const shareText = paper ? paperShareText(paper.code || '', String(paper.year || ''), shareUrl) : '';

  const shareWhatsApp = () => {
    if (!shareUrl) return;
    openWhatsApp(shareText);
  };

  const shareNative = () => {
    if (!shareUrl) return;
    void nativeShare(paper?.code || 'PaperStack', shareText, shareUrl);
  };

  const sendReport = async (reason: ScanReason, note: string) => {
    if (!user || !paper || reportBusy) return;
    setReportBusy(true);
    try {
      await addDoc(collection(db, 'scan_reports'), {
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

  if (loading && !paper && !hasRenderableOfflinePaper) {
    return (
      <div className="h-screen flex items-center justify-center bg-background text-foreground">
        <div className="flex flex-col items-center gap-4">
        <PaperStackLoader label="Loading paper..." />
        </div>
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
    <div className={`relative h-screen flex flex-col bg-background ${isFullscreen ? 'fixed inset-0 z-50' : ''}`}>
      {/* Toolbar */}
      <div className="h-14 bg-card border-b border-border flex items-center justify-between px-4 shadow-sm z-10">
        <div className="flex items-center gap-3">
          <button
            onClick={handleBack}
            className="p-2 text-secondary hover:text-foreground hover:bg-foreground/10 rounded-full transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="text-foreground font-medium truncate max-w-[200px] md:max-w-xl">
            {paper ? `${paper.code} - ${paper.year} (${paper.semester})` : offlineTitle || 'Saved Paper'}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button onClick={() => setScale(s => Math.max(0.5, s - 0.1))} className="p-2 text-secondary hover:text-foreground hover:bg-foreground/10 rounded-full hidden sm:block">
            <ZoomOut className="w-5 h-5" />
          </button>
          <span className="text-xs text-secondary font-mono w-12 text-center hidden sm:block">
            {Math.round(scale * 100)}%
          </span>
          <button onClick={() => setScale(s => Math.min(2, s + 0.1))} className="p-2 text-secondary hover:text-foreground hover:bg-foreground/10 rounded-full hidden sm:block">
            <ZoomIn className="w-5 h-5" />
          </button>

          <div className="h-6 w-px bg-border mx-1 hidden sm:block" />

          <PaperToolButtons
            onWhatsApp={shareWhatsApp}
            onShare={isNativeApp() || typeof navigator.share === 'function' ? shareNative : null}
            onReport={() => setReportOpen((open) => !open)}
            onCrop={pdfSource ? () => setCropPage((page) => (page ? null : 1)) : undefined}
            cropping={cropPage !== null}
          />
          <button 
            onClick={async () => {
              if (paper?.courseId && user) {
                try {
                  const { toggleBookmark } = await import('@/hooks/useData');
                  await toggleBookmark(user.uid, paper.courseId, isBookmarked);
                } catch (e) {
                  console.error(e);
                  toast.error('Could not update the bookmark.');
                }
              }
            }}
            className={`p-2 rounded-full transition-colors ${isBookmarked ? 'text-[#4F46E5] bg-[#4F46E5]/10 hover:bg-[#4F46E5]/20' : 'text-secondary hover:text-foreground hover:bg-foreground/10'}`}
            title={isBookmarked ? "Remove Bookmark" : "Bookmark Course"}
          >
            <Bookmark className="w-5 h-5" fill={isBookmarked ? "currentColor" : "none"} />
          </button>
          <button
            onClick={handleDownload}
            disabled={isDownloading || (!paper?.pdfUrl && !paper?.richTextContent) || isDownloaded || hasOfflineCopy}
            className={`p-2 rounded-full transition-colors ${isDownloaded || hasOfflineCopy ? 'text-green-500 bg-green-500/10' : 'text-secondary hover:text-foreground hover:bg-foreground/10'} disabled:opacity-100`}
            title={isDownloaded || hasOfflineCopy ? "Saved Offline" : "Save for Offline"}
          >
            {isDownloading ? <Loader2 className="w-5 h-5 animate-spin text-secondary" /> : isDownloaded || hasOfflineCopy ? <CheckCircle className="w-5 h-5" /> : <Download className="w-5 h-5" />}
          </button>
          <button onClick={toggleFullscreen} className="p-2 text-secondary hover:text-foreground hover:bg-foreground/10 rounded-full hidden sm:block">
            {isFullscreen ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
          </button>
        </div>
      </div>
      {reportOpen && (
        <ScanReasonChips busy={reportBusy} onPick={(reason, note) => void sendReport(reason, note)} />
      )}
      <p className="px-4 py-2 text-[11px] leading-relaxed text-secondary border-b border-border bg-card">
        PaperStack isn&apos;t affiliated with any school. Papers are for study only.
        {paper && user && (
          <>
            {' '}
            <button
              type="button"
              disabled={reportBusy || removalSent}
              onClick={() => void sendReport('copyright', 'Removal request from the paper viewer.')}
              className="font-semibold text-primary underline disabled:opacity-60"
            >
              {removalSent ? 'Removal requested' : 'Request removal'}
            </button>
          </>
        )}
      </p>

      {/* Viewer Area */}
      <div className="flex-1 overflow-auto p-4 pb-24 flex justify-center bg-muted/30">
        {(offlineHtml || (paper && paper.richTextContent)) ? (
          <div
            className="bg-card shadow-xl transition-all origin-top rounded-lg mb-8 border border-border"
            style={{
              width: '100%',
              maxWidth: '800px',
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
          <div className="flex flex-col items-center justify-center py-20 gap-3">
            <PaperStackLoader label="Loading PDF..." />
          </div>
        ) : pdfSource ? (
          <PdfCanvasViewer
            source={pdfSource}
            scale={scale}
            retryKey={pdfRetryKey}
            cropPage={cropPage}
            onLongPress={(pageNumber) => setCropPage(pageNumber)}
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
      {paper && (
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
