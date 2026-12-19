import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export function buildLinks(env, output) {
  const appId = 'ng.paperstack.app';
  const apple = env.APPLE_APP_ID_PREFIX?.trim();
  const play = env.ANDROID_SIGNING_SHA256?.trim();
  const files = {};
  if (apple) {
    if (!/^[A-Z0-9]{10}$/.test(apple)) throw new Error('APPLE_APP_ID_PREFIX must be the 10-character App ID prefix.');
    files['apple-app-site-association'] = {
      applinks: { details: [{
        appIDs: [apple + '.' + appId],
        components: [{ '/': '/share/*' }, { '/': '/gift/*' }, { '/': '/signup' }],
      }] },
    };
  }
  if (play) {
    const fingerprints = play.split(',').map(value => {
      const fingerprint = value.trim().toUpperCase();
      if (!/^(?:[A-F0-9]{64}|(?:[A-F0-9]{2}:){31}[A-F0-9]{2})$/.test(fingerprint)) {
        throw new Error('ANDROID_SIGNING_SHA256 requires the Play app signing SHA-256 fingerprint.');
      }
      return fingerprint.replaceAll(':', '').match(/../g).join(':');
    });
    files['assetlinks.json'] = [{
      relation: ['delegate_permission/common.handle_all_urls'],
      target: { namespace: 'android_app', package_name: appId, sha256_cert_fingerprints: fingerprints },
    }];
  }
  for (const [name, data] of Object.entries(files)) {
    const dir = join(output, '.well-known');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, name), JSON.stringify(data, null, 2) + '\n');
    console.log('Generated .well-known/' + name);
  }
  if (!apple || !play) console.log('App Links awaiting configuration:', [!apple && 'Apple', !play && 'Android'].filter(Boolean).join(', '));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) buildLinks(process.env, 'dist');
