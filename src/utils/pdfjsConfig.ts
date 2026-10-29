/**
 * Shared PDF.js loader and worker configuration.
 *
 * Ensures `GlobalWorkerOptions.workerSrc` is always configured with the matching
 * `pdfjs-dist` worker asset before `getDocument()` is invoked, whether called from
 * the Admin Timetable PDF importer, the Academic Result PDF importer, the Past
 * Questions PDF viewer, or Node.js automated test suites.
 */

let configuredWorkerSrc: string | null = null;

/**
 * ROOT CAUSE of "undefined is not a function (near '...i of t...')" on Safari / iOS PWA:
 * pdfjs-dist 5.x `PDFPageProxy.getTextContent()` runs `for await (const value of readableStream)`.
 * Safari (and older iOS WebKit) does not implement `ReadableStream.prototype[Symbol.asyncIterator]`,
 * so the minified loop throws. Chrome/Firefox/Node implement it, so tests never saw the failure.
 * We install a spec-shaped polyfill before pdf.js is used, and also avoid relying on it by
 * reading `streamTextContent()` through `getReader()` in `getPageTextContent()`.
 */
export function ensureReadableStreamAsyncIterator(): void {
  if (typeof ReadableStream === 'undefined') return;
  const proto = ReadableStream.prototype as any;
  if (typeof proto[Symbol.asyncIterator] === 'function') return;
  const iterate = async function* (this: ReadableStream<unknown>) {
    const reader = this.getReader();
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) return;
        yield value;
      }
    } finally {
      reader.releaseLock();
    }
  };
  try {
    proto[Symbol.asyncIterator] = iterate;
    if (typeof proto.values !== 'function') proto.values = iterate;
  } catch {
    // Non-extensible prototype: getPageTextContent() still works without the polyfill.
  }
}

export interface SafeTextContent {
  items: any[];
  styles: Record<string, unknown>;
}

/** Browser-agnostic replacement for `page.getTextContent()`. Never iterates a stream with for-await. */
export async function getPageTextContent(page: any): Promise<SafeTextContent> {
  ensureReadableStreamAsyncIterator();
  if (typeof page?.streamTextContent !== 'function') {
    const content = await page.getTextContent();
    return { items: Array.isArray(content?.items) ? content.items : [], styles: content?.styles || {} };
  }
  const reader = page.streamTextContent().getReader();
  const result: SafeTextContent = { items: [], styles: {} };
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value && Array.isArray(value.items)) {
        for (let i = 0; i < value.items.length; i += 1) result.items.push(value.items[i]);
      }
      if (value?.styles) Object.assign(result.styles, value.styles);
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // ignore
    }
  }
  return result;
}

export async function getConfiguredPdfJs(): Promise<typeof import('pdfjs-dist/legacy/build/pdf.mjs')> {
  ensureReadableStreamAsyncIterator();
  // @ts-ignore - pdfjs-dist ships the legacy ESM build without bundled .d.ts in some setups
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');

  if (!pdfjs.GlobalWorkerOptions.workerSrc) {
    if (configuredWorkerSrc) {
      pdfjs.GlobalWorkerOptions.workerSrc = configuredWorkerSrc;
    } else {
      try {
        // In Vite (dev and production build), static `?url` import bundles the exact matching worker asset
        // @ts-ignore - Vite ?url query import
        const workerAssetModule = await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url');
        const resolvedUrl =
          typeof workerAssetModule?.default === 'string' ? workerAssetModule.default : '';
        if (resolvedUrl) {
          configuredWorkerSrc = resolvedUrl;
          pdfjs.GlobalWorkerOptions.workerSrc = resolvedUrl;
        }
      } catch {
        // Fallback handled below when workerSrc remains unset
      }

      if (!pdfjs.GlobalWorkerOptions.workerSrc) {
        try {
          if (typeof import.meta.resolve === 'function') {
            const nodeWorkerUrl = import.meta.resolve(
              'pdfjs-dist/legacy/build/pdf.worker.min.mjs'
            );
            if (nodeWorkerUrl) {
              configuredWorkerSrc = nodeWorkerUrl;
              pdfjs.GlobalWorkerOptions.workerSrc = nodeWorkerUrl;
            }
          }
        } catch {
          // Ignore and use root precached worker path below
        }
      }

      if (!pdfjs.GlobalWorkerOptions.workerSrc) {
        configuredWorkerSrc = '/pdf.worker.min.mjs';
        pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
      }
    }
  }

  return pdfjs;
}
