import assert from 'node:assert/strict';
import { adminAccessSentence, canChangeAdmin, decideAdminAccess, isOwnerEmail, normalizeAdminEmail, OWNER_ADMIN_EMAIL } from '../lib/adminAllowlist.ts';
import { lagosMondayKey } from '../lib/activityStats.ts';

assert.equal(OWNER_ADMIN_EMAIL, 'babalolagreatnation@gmail.com');
assert.equal(normalizeAdminEmail('  BabalolaGreatNation@Gmail.com '), OWNER_ADMIN_EMAIL);
assert.equal(normalizeAdminEmail('not-an-email'), '');
assert.equal(isOwnerEmail('babalolagreatnation@gmail.com'), true);
assert.equal(isOwnerEmail('other@school.edu'), false);

assert.equal(decideAdminAccess({
  emailVerified: true,
  email: OWNER_ADMIN_EMAIL,
  allowlisted: false,
  adminDoc: false,
}), 'owner');
assert.equal(decideAdminAccess({
  emailVerified: false,
  email: OWNER_ADMIN_EMAIL,
  allowlisted: true,
  adminDoc: true,
}), null);
assert.equal(decideAdminAccess({
  emailVerified: true,
  email: 'ada@school.edu',
  allowlisted: true,
  adminDoc: false,
}), 'admin');
assert.equal(decideAdminAccess({
  emailVerified: true,
  email: 'ada@school.edu',
  allowlisted: false,
  adminDoc: true,
}), 'admin');
assert.equal(decideAdminAccess({
  emailVerified: true,
  email: 'ada@school.edu',
  allowlisted: false,
  adminDoc: false,
}), null);
assert.equal(decideAdminAccess({
  emailVerified: true,
  email: OWNER_ADMIN_EMAIL,
  allowlisted: true,
  adminDoc: true,
  deleted: true,
}), null);

assert.equal(canChangeAdmin('owner', 'new.admin@school.edu', false), true);
assert.equal(canChangeAdmin('admin', 'new.admin@school.edu', false), false);
assert.equal(canChangeAdmin('owner', OWNER_ADMIN_EMAIL, true), false);
assert.equal(canChangeAdmin('owner', OWNER_ADMIN_EMAIL, false), false);
assert.equal(canChangeAdmin(null, 'new.admin@school.edu', false), false);
assert.equal(canChangeAdmin('owner', 'not-an-email', false), false);

assert.equal(
  adminAccessSentence({
    action: 'add',
    actorName: 'Babalola Great Nation',
    actorEmail: OWNER_ADMIN_EMAIL,
    targetEmail: 'tunde@school.edu',
  }),
  'Babalola Great Nation added tunde@school.edu as admin',
);
assert.equal(
  adminAccessSentence({
    action: 'remove',
    actorName: 'Babalola Great Nation',
    actorEmail: OWNER_ADMIN_EMAIL,
    targetEmail: 'tunde@school.edu',
  }),
  'Babalola Great Nation removed tunde@school.edu from admins',
);

const monday = lagosMondayKey(new Date('2026-12-12T12:00:00+01:00'));
assert.equal(monday, '2026-12-07');
assert.equal(lagosMondayKey(new Date('2026-12-07T00:30:00+01:00')), '2026-12-07');

console.log('admin allowlist checks passed');
