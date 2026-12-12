import assert from 'node:assert/strict';
import { FIREBASE_DEFAULT_AUTH_DOMAIN, resolveAuthDomain } from '../src/lib/firebaseAuthDomain.ts';

assert.equal(
  resolveAuthDomain({
    hostname: 'paperstack.ng',
    host: 'paperstack.ng',
    configuredAuthDomain: FIREBASE_DEFAULT_AUTH_DOMAIN,
  }),
  'paperstack.ng'
);
assert.equal(
  resolveAuthDomain({
    hostname: 'www.paperstack.ng',
    host: 'www.paperstack.ng',
    configuredAuthDomain: 'paperstack.ng',
  }),
  'www.paperstack.ng'
);
assert.equal(
  resolveAuthDomain({
    hostname: 'localhost',
    host: 'localhost:5173',
    configuredAuthDomain: 'paperstack.ng',
  }),
  FIREBASE_DEFAULT_AUTH_DOMAIN
);
assert.equal(
  resolveAuthDomain({
    hostname: 'paperstack-git-preview.vercel.app',
    configuredAuthDomain: 'paperstack.ng',
  }),
  FIREBASE_DEFAULT_AUTH_DOMAIN
);
assert.equal(resolveAuthDomain({ hostname: 'localhost', configuredAuthDomain: '' }), FIREBASE_DEFAULT_AUTH_DOMAIN);
assert.equal(
  resolveAuthDomain({
    hostname: 'staging.example.com',
    configuredAuthDomain: 'staging.example.com',
  }),
  'staging.example.com'
);
assert.equal(resolveAuthDomain({ hostname: 'PaperStack.NG', host: 'paperstack.ng' }), 'paperstack.ng');
assert.equal(
  resolveAuthDomain({
    hostname: 'admin.paperstack.ng',
    host: 'admin.paperstack.ng',
    configuredAuthDomain: FIREBASE_DEFAULT_AUTH_DOMAIN,
  }),
  'admin.paperstack.ng'
);

console.log('auth domain checks passed');
