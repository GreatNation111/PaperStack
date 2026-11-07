import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { prepareFirebaseAdminEnv, adminCredentialsConfigured } from '../lib/repeatedQuestionAdminEnv.js';
import type { CatalogPaper, SeedCatalog } from '../lib/repeatedQuestionCatalog.js';
import {
  downloadPaperPdf,
  loadCatalogFromPublicRead,
  loadCatalogWithAdmin,
  loadExistingSeedGroups,
  writeSeedGroups,
} from '../lib/repeatedQuestionFirebase.js';
import {
  extractRepeatedQuestionSeed,
  parseSeedFile,
  planIncomingSeed,
  writeSeedReports,
  type RepeatedQuestionsSeedFile,
} from '../lib/repeatedQuestionSeed.js';

const SAMPLE_DIR = resolve(process.cwd(), 'scripts/fixtures/repeated-questions');

function printHelp() {
  console.log(`Extract repeated questions and seed the admin review queue.

Usage:
  npm run seed:repeated-questions -- --sample --dry-run
  npm run seed:repeated-questions -- --dry-run
  npm run seed:repeated-questions -- --public-read --dry-run
  npm run seed:repeated-questions -- --input data/repeated-questions/seed.json --dry-run
  npm run seed:repeated-questions -- --input data/repeated-questions/seed.json --write

Reads past-question PDFs from Firebase Storage (papers/<coursecode>/<timestamp>_<name>.pdf)
when admin credentials are configured. --dry-run is the default and writes seed.json,
summary.json, and report.csv. --write upserts pending repeated_question_groups.
It never publishes to students.

Credentials (same as lib/firebaseAdmin.ts), from the environment or .env.local:
  FB_SA_PROJECT_ID, FB_SA_CLIENT_EMAIL, FB_SA_PRIVATE_KEY
  FIREBASE_STORAGE_BUCKET or VITE_FIREBASE_STORAGE_BUCKET
  FIREBASE_SERVICE_ACCOUNT_JSON   full service-account JSON, or a path to that file

--public-read lists Firestore and Storage with the client API key instead of a
service account. It can build the seed file. Only --write needs the service account.
--no-ocr skips Tesseract when a PDF has no text layer.
`);
}

async function loadLocalCatalog(catalogPath: string, pdfDir: string): Promise<{ catalog: SeedCatalog; loadPdf: (paper: CatalogPaper) => Promise<Buffer | null> }> {
  const catalog = JSON.parse(readFileSync(catalogPath, 'utf8')) as SeedCatalog;
  const loadPdf = async (paper: CatalogPaper) => {
    const relative = paper.pdfFile || paper.storagePath;
    if (!relative) return null;
    return readFile(resolve(pdfDir, relative));
  };
  return { catalog, loadPdf };
}

async function main() {
  const { values } = parseArgs({
    options: {
      help: { type: 'boolean', default: false },
      sample: { type: 'boolean', default: false },
      'dry-run': { type: 'boolean', default: false },
      write: { type: 'boolean', default: false },
      'public-read': { type: 'boolean', default: false },
      'no-ocr': { type: 'boolean', default: false },
      input: { type: 'string' },
      catalog: { type: 'string' },
      'pdf-dir': { type: 'string' },
      out: { type: 'string' },
      limit: { type: 'string' },
    },
  });

  if (values.help) {
    printHelp();
    return;
  }

  const env = prepareFirebaseAdminEnv();
  const write = Boolean(values.write);
  const outDir = resolve(process.cwd(), values.out || 'data/repeated-questions');
  let file: RepeatedQuestionsSeedFile;

  if (values.input) {
    file = parseSeedFile(JSON.parse(readFileSync(resolve(process.cwd(), values.input), 'utf8')));
  } else if (values.sample || values.catalog) {
    const catalogPath = values.catalog
      ? resolve(process.cwd(), values.catalog)
      : resolve(SAMPLE_DIR, 'catalog.json');
    const pdfDir = resolve(process.cwd(), values['pdf-dir'] || (values.sample ? resolve(SAMPLE_DIR, 'pdfs') : process.cwd()));
    const { catalog, loadPdf } = await loadLocalCatalog(catalogPath, pdfDir);
    file = await extractRepeatedQuestionSeed({
      catalog,
      loadPdf,
      ocr: !values['no-ocr'],
      limit: values.limit ? Number(values.limit) : undefined,
      onPaper: (message) => console.error(`extract ${message}`),
    });
  } else if (!env.configured && !values['public-read']) {
    console.error('No Firebase Admin credentials found. Use --sample, --catalog, --input, or --public-read.');
    console.error('To write Firestore later, set FB_SA_PROJECT_ID, FB_SA_CLIENT_EMAIL, FB_SA_PRIVATE_KEY, or FIREBASE_SERVICE_ACCOUNT_JSON.');
    printHelp();
    process.exitCode = 1;
    return;
  } else {
    const usePublicRead = Boolean(values['public-read'] || !env.configured);
    console.error(usePublicRead
      ? 'Reading papers, courses, and Storage with the public client config.'
      : 'Reading papers, courses, and Storage with Firebase Admin.');
    const catalog = usePublicRead ? await loadCatalogFromPublicRead() : await loadCatalogWithAdmin();
    file = await extractRepeatedQuestionSeed({
      catalog,
      loadPdf: downloadPaperPdf,
      ocr: !values['no-ocr'],
      limit: values.limit ? Number(values.limit) : undefined,
      onPaper: (message) => console.error(`extract ${message}`),
    });
  }

  const reports = await writeSeedReports(file, outDir);
  console.log(JSON.stringify({
    dryRun: !write,
    groups: file.groups.length,
    failures: file.failures.length,
    exactGroups: file.summary.exactGroups,
    nearGroups: file.summary.nearGroups,
    questionsExtracted: file.summary.questionsExtracted,
    reports,
  }, null, 2));

  if (!write) return;
  if (!adminCredentialsConfigured()) {
    throw new Error('Refusing to write. Set FB_SA_PROJECT_ID, FB_SA_CLIENT_EMAIL, and FB_SA_PRIVATE_KEY, or FIREBASE_SERVICE_ACCOUNT_JSON. The JSON report was still written.');
  }
  const existing = await loadExistingSeedGroups();
  const plans = planIncomingSeed(existing, file);
  const result = await writeSeedGroups(plans);
  console.log(JSON.stringify({ wrote: true, ...result }, null, 2));
}

main().catch((error) => {
  console.error(error?.message || error);
  process.exit(1);
});
