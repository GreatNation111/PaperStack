/**
 * Shared PDF.js loader and worker configuration.
 *
 * Ensures `GlobalWorkerOptions.workerSrc` is always configured with the matching
 * `pdfjs-dist` worker asset before `getDocument()` is invoked, whether called from
 * the Admin Timetable PDF importer, the Academic Result PDF importer, the Past
 * Questions PDF viewer, or Node.js automated test suites.
 */

let configuredWorkerSrc: string | null = null;

export async function getConfiguredPdfJs(): Promise<typeof import('pdfjs-dist/legacy/build/pdf.mjs')> {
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
