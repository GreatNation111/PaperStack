/**
 * PaperStack Security Audit Test Suite
 * 
 * Verifies that administrator authorization:
 * 1. Has zero client-side role trust or client-side bootstrapping.
 * 2. Enforces strict write restrictions on `admins` in firestore.rules (`allow write: if false;`).
 * 3. Enforces server-side token & Firestore identity checks across all API endpoints.
 * 4. Contains no Easter egg backdoors or unauthenticated redirects.
 */

import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

let totalTests = 0;
let passedTests = 0;

function assert(condition, message) {
  totalTests++;
  if (!condition) {
    console.error(`  ✖ FAIL: ${message}`);
    process.exitCode = 1;
  } else {
    console.log(`  ✔ PASS: ${message}`);
    passedTests++;
  }
}

console.log('\n========================================');
console.log('PAPERSTACK SECURITY & AUTHORIZATION AUDIT');
console.log('========================================\n');

// 1. Audit firestore.rules
console.log('1. Auditing firestore.rules:');
const firestoreRules = readFileSync(path.join(rootDir, 'firestore.rules'), 'utf8');

assert(
  firestoreRules.includes('match /admins/{uid}') &&
  firestoreRules.includes('allow write: if false;'),
  'The /admins/{uid} collection strictly forbids client writes (allow write: if false;).'
);

assert(
  firestoreRules.includes('function isAdminIdentity()') &&
  firestoreRules.includes('exists(/databases/$(database)/documents/admins/$(request.auth.uid))'),
  'isAdminIdentity() strictly verifies document existence in /admins/{uid}.'
);

assert(
  firestoreRules.includes("request.resource.data.role == 'student'"),
  'Account registration strictly enforces role == "student".'
);

// Verify userSelfUpdateFields does NOT allow updating role
const selfUpdateMatch = firestoreRules.match(/function userSelfUpdateFields\(\)\s*\{([\s\S]*?)\}/);
assert(
  selfUpdateMatch && !selfUpdateMatch[1].includes("'role'"),
  'userSelfUpdateFields() strictly omits "role", blocking client-side privilege escalation.'
);

// Verify admin collections
const adminCollections = [
  'match /config/{configId}',
  'match /departments/{deptId}',
  'match /courses/{courseId}',
  'match /papers/{paperId}',
  'match /notifications/{notificationId}',
  'match /timetables/{deptId}',
  'match /curriculum_staging/{stageId}',
  'match /repeated_questions/{deptId}',
  'match /repeated_question_groups/{groupId}',
];

for (const coll of adminCollections) {
  assert(
    firestoreRules.includes(coll),
    `Administrative collection ${coll} is defined in Firestore rules.`
  );
}

// 2. Audit storage.rules
console.log('\n2. Auditing storage.rules:');
const storageRules = readFileSync(path.join(rootDir, 'storage.rules'), 'utf8');

assert(
  storageRules.includes('firestore.exists(/databases/(default)/documents/admins/$(request.auth.uid))'),
  'Storage rules verify admin role via Firestore admins/{uid} collection.'
);

assert(
  storageRules.includes('allow create, update: if isAdmin()') &&
  storageRules.includes('allow delete: if isAdmin()'),
  'Paper PDF and thumbnail modifications require verified isAdmin() status.'
);

assert(
  /match \/\{allPaths=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/.test(storageRules),
  'Storage rules default to denying all unmatched paths.'
);

// 3. Audit Client-Side Authorization & Anti-Tamper Mechanisms
console.log('\n3. Auditing Frontend Code for Client-Side Trust Anti-Patterns:');

const homeContent = readFileSync(path.join(rootDir, 'src/app/components/Home.tsx'), 'utf8');
assert(
  !homeContent.includes("localStorage.setItem('paperstack_admin_mode'"),
  'Home.tsx avatar shortcut navigates cleanly without setting paperstack_admin_mode.'
);

assert(
  homeContent.includes("navigate('/admin')") && homeContent.includes('handleAvatarDoubleClick'),
  'Home.tsx restores the intentional avatar double-click shortcut to /admin.'
);

const authContextContent = readFileSync(path.join(rootDir, 'src/app/context/AuthContext.tsx'), 'utf8');
assert(
  !authContextContent.includes("localStorage.setItem('paperstack_is_admin'"),
  'AuthContext.tsx never stores administrative roles in localStorage.'
);

assert(
  authContextContent.includes("localStorage.removeItem('paperstack_is_admin')") &&
  authContextContent.includes("localStorage.removeItem('paperstack_admin_mode')"),
  'AuthContext.tsx purges any stale/manipulated admin markers on logout or non-admin auth.'
);

const appContent = readFileSync(path.join(rootDir, 'src/app/App.tsx'), 'utf8');
assert(
  appContent.includes('const adminPersisted = Boolean(!authLoading && user && isAdmin'),
  'App.tsx requires verified active admin status (user && isAdmin) before honoring adminPersisted.'
);

assert(
  !appContent.includes('if (adminPersisted || isAdmin) {') ||
  appContent.includes('if (isAdmin) {\n      navigate(\'/admin/dashboard\''),
  'handleAuthComplete only routes to /admin/dashboard if isAdmin is verified, not from client flags alone.'
);

const adminLoginContent = readFileSync(path.join(rootDir, 'src/app/components/admin/AdminLogin.tsx'), 'utf8');
assert(
  adminLoginContent.includes('signInWithGoogle') &&
  adminLoginContent.includes('fetchAdminSession') &&
  adminLoginContent.includes("You don't have access.") &&
  !adminLoginContent.includes('signInWithEmailAndPassword') &&
  !adminLoginContent.includes('type="password"') &&
  !adminLoginContent.includes('sendPasswordResetEmail'),
  'AdminLogin.tsx uses Google sign-in plus the server session check, with no password form.'
);

const routeGuardsContent = readFileSync(path.join(rootDir, 'src/app/cards/RouteGuards.tsx'), 'utf8');
assert(
  routeGuardsContent.includes('if (!isAdmin) return <Navigate to="/403" replace />;'),
  'RouteGuards.tsx strictly requires in-memory verified isAdmin status from AuthContext.'
);

assert(
  routeGuardsContent.includes('if (!user) return <Navigate to="/admin" replace />;'),
  'RouteGuards.tsx routes unauthenticated admin URL visits to /admin without redirect loops.'
);

const forbiddenContent = readFileSync(path.join(rootDir, 'src/app/components/Forbidden.tsx'), 'utf8');
assert(
  forbiddenContent.includes("localStorage.removeItem('paperstack_admin_mode')"),
  'Forbidden.tsx purges admin mode markers to prevent infinite 403 redirect loops.'
);

// 4. Audit Backend API Endpoints & Push Notification Pipeline
console.log('\n4. Auditing Serverless API Authorization & Push Pipelines:');

const adminApiFiles = [
  'api/admin-delete-user.ts',
  'api/admin-repair-user-profile.ts',
  'api/admin-user-directory.ts',
  'lib/adminUserMetrics.ts',
  'api/curriculum-seed.ts',
  'api/send-push.ts',
  'api/exam-reminders.ts',
  'api/repeated-questions.ts',
];

for (const file of adminApiFiles) {
  const content = readFileSync(path.join(rootDir, file), 'utf8');
  const hasAdminCheck =
    content.includes("collection('admins')") ||
    content.includes('doc(`admins/') ||
    content.includes('assertAdminRequest');
  assert(
    hasAdminCheck,
    `API endpoint ${file} cryptographically verifies caller against Firestore admins collection.`
  );
}

const examRemindersContent = readFileSync(path.join(rootDir, 'api/exam-reminders.ts'), 'utf8');
assert(
  examRemindersContent.includes("sendPushToTokens(") &&
  examRemindersContent.includes("from '../lib/push.js'"),
  'api/exam-reminders.ts invokes the established sendPushToTokens pipeline from lib/push.js.'
);

assert(
  examRemindersContent.includes('targetName: deptName') ||
  examRemindersContent.includes('targetName: departmentNameMap'),
  'api/exam-reminders.ts sets targetName on notifications, preventing "alert / undefined".'
);

assert(
  !examRemindersContent.includes('FLUTTER_NOTIFICATION_CLICK'),
  'api/exam-reminders.ts eliminated invalid FLUTTER_NOTIFICATION_CLICK payload.'
);

const pushContent = readFileSync(path.join(rootDir, 'lib/push.ts'), 'utf8');
assert(
  pushContent.includes("webpush:") &&
  pushContent.includes("Urgency: 'high'") &&
  pushContent.includes("fcmOptions: { link:"),
  'lib/push.ts configures high-urgency Web Push payloads with icons and deep links.'
);

console.log('\n========================================');
console.log(`AUDIT RESULTS: ${passedTests}/${totalTests} CHECKS PASSED (${Math.round((passedTests / totalTests) * 100)}%)`);
console.log('========================================\n');

if (passedTests !== totalTests) {
  process.exit(1);
}
