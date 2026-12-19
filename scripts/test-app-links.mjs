import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { buildLinks } from './build-app-links.mjs';

const apple = { APPLE_APP_ID_PREFIX: 'TEST123456' };
const play = { ANDROID_SIGNING_SHA256: 'af'.repeat(32) };
for (const env of [{}, apple, play, { ...apple, ...play }]) {
  const dir = mkdtempSync(join(tmpdir(), 'ps-links-'));
  try {
    buildLinks(env, dir);
    const read = name => {
      const file = join(dir, '.well-known', name);
      return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
    };
    const ios = read('apple-app-site-association');
    const android = read('assetlinks.json');
    if (env.APPLE_APP_ID_PREFIX) {
      const [entry] = ios.applinks.details;
      assert.deepEqual(entry.appIDs, ['TEST123456.ng.paperstack.app']);
      assert.deepEqual(entry.components.map(item => item['/']), ['/share/*', '/gift/*', '/signup']);
    } else assert.equal(ios, null);
    if (env.ANDROID_SIGNING_SHA256) {
      assert.equal(android[0].target.package_name, 'ng.paperstack.app');
      assert.deepEqual(android[0].target.sha256_cert_fingerprints, [Array(32).fill('AF').join(':')]);
    } else assert.equal(android, null);
    assert.throws(() => buildLinks({ APPLE_APP_ID_PREFIX: 'invalid' }, dir));
    assert.throws(() => buildLinks({ ANDROID_SIGNING_SHA256: '1234' }, dir));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
console.log('App association checks passed');
