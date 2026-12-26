// No Firebase credentials, no payment API, no real customer records.
// Bundles the actual production functions while replacing Firebase Admin with a
// narrowly scoped memory fixture. esbuild is already supplied by Vite.
import { build } from 'esbuild';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
const temp = await mkdtemp(join(tmpdir(), 'paperstack-billing-qa-'));
const outfile = join(temp, 'fixture.cjs');
try {
    await build({
        entryPoints: [join(here, 'fixtures', 'billing-qa.ts')],
        bundle: true, platform: 'node', format: 'cjs', outfile,
        plugins: [{
            name: 'fake-admin-only',
            setup(b) {
                b.onResolve({ filter: /firebaseAdmin(?:\.js|\.ts)?$/ }, () => ({
                    path: join(here, 'fixtures', 'billing-qa-admin.ts'),
                }));
                b.onResolve({ filter: /^firebase-admin\/firestore$/ }, () => ({
                    path: 'fieldvalue', namespace: 'mock',
                }));
                b.onResolve({ filter: /^firebase-admin(?:\/.*)?$/ }, args => {
                    throw new Error('Unexpected Firebase Admin dependency in QA isolation: ' + args.path);
                });
                b.onLoad({ filter: /.*/, namespace: 'mock' }, () => ({
                    contents: 'export const FieldValue={delete:()=>undefined};', loader: 'js',
                }));
            },
        }],
    });
    // Pass only a minimal environment; no real service credentials or API keys.
    const child = spawnSync(process.execPath, [outfile], {
        stdio: 'inherit',
        env: { PATH: process.env.PATH ?? '', NODE_ENV: 'test', TZ: 'UTC' },
    });
    if (child.error) throw child.error;
    process.exitCode = child.status ?? 1;
} finally {
    await rm(temp, { recursive: true, force: true });
}
