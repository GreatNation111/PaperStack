/**
 * Vercel compiles each api/*.ts file to Node ESM and keeps relative import
 * specifiers as written. `import ... from './pricingPlans'` becomes a runtime
 * load of `./pricingPlans` with no extension, which throws ERR_MODULE_NOT_FOUND.
 * Files already on this path use a .js suffix (the compiled file). This check
 * walks every module reachable from api/ and fails on a relative import that
 * has no extension, or that still points at a TypeScript source extension.
 */
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CODE_EXTENSIONS = new Set(['.ts', '.tsx', '.mts', '.cts', '.js', '.mjs', '.cjs']);
const ALLOWED_EXTENSIONS = new Set(['.js', '.mjs', '.cjs', '.json', '.css', '.node', '.wasm']);
const SOURCE_SWAP = { '.js': ['.ts', '.tsx', '.mts', '.cts'], '.mjs': ['.mts'], '.cjs': ['.cts'] };

function isIdent(char) {
  return /[A-Za-z0-9_$]/.test(char);
}

function createCursor(source) {
  return {
    source,
    i: 0,
    line: 1,
    get length() {
      return this.source.length;
    },
    peek(offset = 0) {
      return this.source[this.i + offset] ?? '';
    },
    advance() {
      const char = this.source[this.i] ?? '';
      if (char === '\n') this.line += 1;
      this.i += 1;
      return char;
    },
  };
}

function skipLineComment(cursor) {
  while (cursor.i < cursor.length && cursor.peek() !== '\n') cursor.advance();
}

function skipBlockComment(cursor) {
  cursor.advance();
  cursor.advance();
  while (cursor.i < cursor.length) {
    if (cursor.peek() === '*' && cursor.peek(1) === '/') {
      cursor.advance();
      cursor.advance();
      return;
    }
    cursor.advance();
  }
}

function skipTrivia(cursor) {
  while (cursor.i < cursor.length) {
    const char = cursor.peek();
    if (char === ' ' || char === '\t' || char === '\n' || char === '\r' || char === '\f') {
      cursor.advance();
      continue;
    }
    if (char === '/' && cursor.peek(1) === '/') {
      skipLineComment(cursor);
      continue;
    }
    if (char === '/' && cursor.peek(1) === '*') {
      skipBlockComment(cursor);
      continue;
    }
    break;
  }
}

function readIdent(cursor) {
  const start = cursor.i;
  if (!/[A-Za-z_$]/.test(cursor.peek())) return '';
  cursor.advance();
  while (cursor.i < cursor.length && isIdent(cursor.peek())) cursor.advance();
  return cursor.source.slice(start, cursor.i);
}

function skipTemplateExpression(cursor) {
  let depth = 1;
  while (cursor.i < cursor.length && depth > 0) {
    const char = cursor.peek();
    if (char === '/' && cursor.peek(1) === '/') {
      skipLineComment(cursor);
      continue;
    }
    if (char === '/' && cursor.peek(1) === '*') {
      skipBlockComment(cursor);
      continue;
    }
    if (char === "'" || char === '"' || char === '`') {
      readString(cursor);
      continue;
    }
    if (char === '{') depth += 1;
    else if (char === '}') depth -= 1;
    cursor.advance();
  }
}

function readString(cursor) {
  const quote = cursor.peek();
  if (quote !== "'" && quote !== '"' && quote !== '`') return null;
  const line = cursor.line;
  cursor.advance();
  let value = '';
  while (cursor.i < cursor.length) {
    const char = cursor.peek();
    if (char === '\\') {
      cursor.advance();
      if (cursor.i < cursor.length) value += cursor.advance();
      continue;
    }
    if (quote === '`' && char === '$' && cursor.peek(1) === '{') {
      cursor.advance();
      cursor.advance();
      skipTemplateExpression(cursor);
      value = null;
      continue;
    }
    if (char === quote) {
      cursor.advance();
      return value === null ? null : { spec: value, line };
    }
    if (quote !== '`' && char === '\n') return null;
    value = value === null ? null : value + char;
    cursor.advance();
  }
  return null;
}

function findFromSpecifier(cursor) {
  let depth = 0;
  while (cursor.i < cursor.length) {
    const char = cursor.peek();
    if (char === ' ' || char === '\t' || char === '\n' || char === '\r' || char === '\f') {
      cursor.advance();
      continue;
    }
    if (char === '/' && cursor.peek(1) === '/') {
      skipLineComment(cursor);
      continue;
    }
    if (char === '/' && cursor.peek(1) === '*') {
      skipBlockComment(cursor);
      continue;
    }
    if (char === "'" || char === '"' || char === '`') {
      readString(cursor);
      continue;
    }
    if (char === '{' || char === '(' || char === '[') {
      depth += 1;
      cursor.advance();
      continue;
    }
    if (char === '}' || char === ')' || char === ']') {
      depth = Math.max(0, depth - 1);
      cursor.advance();
      continue;
    }
    if (depth === 0 && char === ';') return null;
    if (depth === 0 && /[A-Za-z_$]/.test(char)) {
      const word = readIdent(cursor);
      if (word === 'from') {
        skipTrivia(cursor);
        return readString(cursor);
      }
      continue;
    }
    cursor.advance();
  }
  return null;
}

function parseImport(cursor) {
  if (cursor.peek() === '.') return null;
  skipTrivia(cursor);
  if (cursor.peek() === '(') {
    cursor.advance();
    skipTrivia(cursor);
    return readString(cursor);
  }
  if (cursor.peek() === "'" || cursor.peek() === '"' || cursor.peek() === '`') return readString(cursor);
  return findFromSpecifier(cursor);
}

function parseExportFrom(cursor) {
  const mark = cursor.i;
  const markLine = cursor.line;
  skipTrivia(cursor);
  let word = '';
  if (/[A-Za-z_$]/.test(cursor.peek())) word = readIdent(cursor);
  if (word === 'type') {
    skipTrivia(cursor);
  } else {
    cursor.i = mark;
    cursor.line = markLine;
  }
  skipTrivia(cursor);
  if (cursor.peek() !== '{' && cursor.peek() !== '*') return null;
  return findFromSpecifier(cursor);
}

export function relativeImports(source) {
  const cursor = createCursor(source);
  const found = [];
  while (cursor.i < cursor.length) {
    const char = cursor.peek();
    if (char === '/' && cursor.peek(1) === '/') {
      skipLineComment(cursor);
      continue;
    }
    if (char === '/' && cursor.peek(1) === '*') {
      skipBlockComment(cursor);
      continue;
    }
    if (char === "'" || char === '"' || char === '`') {
      readString(cursor);
      continue;
    }
    if (/[A-Za-z_$]/.test(char)) {
      const start = cursor.i;
      const word = readIdent(cursor);
      const previous = cursor.source[start - 1] ?? '';
      if (!isIdent(previous)) {
        if (word === 'import' && cursor.peek() !== '.') {
          const spec = parseImport(cursor);
          if (spec?.spec.startsWith('.')) found.push(spec);
          continue;
        }
        if (word === 'export') {
          const spec = parseExportFrom(cursor);
          if (spec?.spec.startsWith('.')) found.push(spec);
          continue;
        }
      }
      continue;
    }
    cursor.advance();
  }
  return found;
}

function extensionProblem(spec) {
  const clean = spec.split('?')[0].split('#')[0];
  const extension = path.posix.extname(clean);
  if (extension === '') return 'has no file extension';
  if (extension === '.ts' || extension === '.tsx' || extension === '.mts' || extension === '.cts') {
    return `uses the TypeScript extension ${extension}`;
  }
  if (!ALLOWED_EXTENSIONS.has(extension)) return `uses ${extension}, which Node ESM will not load from the compiled function`;
  return null;
}

function resolveRelative(fromFile, spec) {
  const clean = spec.split('?')[0].split('#')[0];
  if (!clean.startsWith('.')) return null;
  const absolute = path.resolve(path.dirname(fromFile), clean);
  const extension = path.extname(absolute);
  const candidates = [];
  if (SOURCE_SWAP[extension]) {
    const stem = absolute.slice(0, -extension.length);
    for (const sourceExtension of SOURCE_SWAP[extension]) candidates.push(stem + sourceExtension);
    candidates.push(absolute);
    for (const sourceExtension of SOURCE_SWAP[extension]) candidates.push(path.join(stem, `index${sourceExtension}`));
    candidates.push(path.join(stem, 'index.js'));
  } else if (extension) {
    candidates.push(absolute);
  } else {
    for (const sourceExtension of ['.ts', '.tsx', '.mts', '.cts', '.js', '.mjs', '.cjs', '.json']) {
      candidates.push(absolute + sourceExtension);
      candidates.push(path.join(absolute, `index${sourceExtension}`));
    }
  }
  for (const candidate of candidates) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return null;
}

function apiEntries(root) {
  const apiDir = path.join(root, 'api');
  if (!existsSync(apiDir)) return [];
  return readdirSync(apiDir)
    .filter((name) => CODE_EXTENSIONS.has(path.extname(name)) && !name.endsWith('.d.ts'))
    .map((name) => path.join(apiDir, name))
    .filter((file) => statSync(file).isFile())
    .sort();
}

export function checkApiEsmImports(root) {
  const entries = apiEntries(root);
  const errors = [];
  const seen = new Set();
  const queue = [...entries];
  while (queue.length) {
    const file = queue.shift();
    if (seen.has(file)) continue;
    seen.add(file);
    let source = '';
    try {
      source = readFileSync(file, 'utf8');
    } catch {
      errors.push({ file, line: 1, spec: '', message: 'could not read file' });
      continue;
    }
    for (const item of relativeImports(source)) {
      const problem = extensionProblem(item.spec);
      if (problem) {
        errors.push({
          file,
          line: item.line,
          spec: item.spec,
          message: `relative import ${JSON.stringify(item.spec)} ${problem}. Use a .js extension so Node ESM can load the compiled file.`,
        });
      }
      const resolved = resolveRelative(file, item.spec);
      if (!resolved) {
        errors.push({
          file,
          line: item.line,
          spec: item.spec,
          message: `relative import ${JSON.stringify(item.spec)} does not resolve to a file.`,
        });
        continue;
      }
      if (CODE_EXTENSIONS.has(path.extname(resolved)) && !seen.has(resolved)) queue.push(resolved);
    }
  }
  return { errors, files: seen.size, functions: entries.length };
}

function assertEqual(actual, expected, label) {
  const left = JSON.stringify(actual);
  const right = JSON.stringify(expected);
  if (left !== right) throw new Error(`${label}\n  actual: ${left}\n  expected: ${right}`);
}

function selfTestExtractor() {
  const source = `
import { addDays, computePlanExpiry, type ProPlan } from './pricingPlans';
import { examAppliesToStudent, type ExamDateHint } from './pricingPlans.js';
import {
  runStackyChat,
  type StackyChatEvent,
} from '../lib/stacky/runChat.js';
export { LEGACY_PREMIUM_DAYS as PREMIUM_DURATION_DAYS } from '../src/lib/pricingPlans.js';
export type { ProPlan } from './types-only';
const loaded = await import('./dynamic');
import './side-effect';
import siteConfig from '../../site.config.json';
// import { hidden } from './commented';
/* import { hidden } from './block'; */
export const text = "from './not-an-import'";
const meta = import.meta.url;
import { from } from './from.js';
import * as fromAlias from './star.js';
import("./quoted.js");
`;
  assertEqual(
    relativeImports(source).map((item) => item.spec),
    [
      './pricingPlans',
      './pricingPlans.js',
      '../lib/stacky/runChat.js',
      '../src/lib/pricingPlans.js',
      './types-only',
      './dynamic',
      './side-effect',
      '../../site.config.json',
      './from.js',
      './star.js',
      './quoted.js',
    ],
    'extractor specifiers',
  );
}

function writeTree(root, files) {
  for (const [name, contents] of Object.entries(files)) {
    const file = path.join(root, name);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, contents);
  }
}

function selfTestGraph() {
  const root = mkdtempSync(path.join(tmpdir(), 'api-esm-'));
  try {
    writeTree(root, {
      'api/pay.ts': "import { a } from '../src/lib/bad.js';\nimport { b } from '../lib/server.js';\n",
      'api/other.ts': "import { c } from '../src/lib/clean.js';\n",
      'src/lib/bad.ts': "import { addDays, type ProPlan } from './pricingPlans';\nexport const a = 1;\n",
      'src/lib/pricingPlans.ts': 'export const addDays = () => 1;\nexport type ProPlan = string;\n',
      'src/lib/clean.ts': "import { d } from './pricingPlans.js';\nexport const c = d;\n",
      'src/lib/clientOnly.ts': "import { z } from './no-extension';\nexport const z = 1;\n",
      'lib/server.ts': "import { pick } from '../src/lib/next.js';\nexport const b = pick;\n",
      'src/lib/next.ts': "import { d } from './pricingPlans.js';\nexport const pick = d;\n",
    });
    const broken = checkApiEsmImports(root);
    const relativeErrors = broken.errors.map((error) => ({
      file: path.relative(root, error.file).split(path.sep).join('/'),
      spec: error.spec,
    }));
    assertEqual(
      relativeErrors,
      [{ file: 'src/lib/bad.ts', spec: './pricingPlans' }],
      'graph finds the extensionless import and ignores client-only files',
    );
    if (broken.functions !== 2) throw new Error(`expected 2 api functions, got ${broken.functions}`);

    writeTree(root, {
      'src/lib/bad.ts': "import { addDays, type ProPlan } from './pricingPlans.js';\nexport const a = 1;\n",
    });
    const clean = checkApiEsmImports(root);
    if (clean.errors.length) throw new Error(`clean graph reported ${JSON.stringify(clean.errors)}`);

    writeTree(root, {
      'api/pay.ts': "import { a } from '../src/lib/bad';\n",
    });
    const entry = checkApiEsmImports(root);
    if (!entry.errors.some((error) => error.spec === '../src/lib/bad')) {
      throw new Error('extensionless import in api/ was not reported');
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

function selfTest() {
  selfTestExtractor();
  selfTestGraph();
}

function main() {
  try {
    selfTest();
  } catch (error) {
    console.error('api ESM import checker failed its own test');
    console.error(error instanceof Error ? error.stack : error);
    process.exit(1);
  }
  const result = checkApiEsmImports(projectRoot);
  if (result.errors.length) {
    console.error('Relative imports reachable from api/ must include a .js extension for Node ESM.');
    for (const error of result.errors) {
      const file = path.relative(projectRoot, error.file).split(path.sep).join('/');
      console.error(`${file}:${error.line} ${error.message}`);
    }
    process.exit(1);
  }
  console.log(`api ESM import graph ok (${result.functions} functions, ${result.files} files)`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
