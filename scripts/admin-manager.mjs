#!/usr/bin/env node

/**
 * PaperStack Secure Admin Role Provisioning & Management CLI
 * 
 * Provides an authoritative, server-side mechanism to bootstrap, assign,
 * verify, and revoke administrator privileges using Firebase Admin SDK.
 * 
 * Usage:
 *   node scripts/admin-manager.mjs list
 *   node scripts/admin-manager.mjs check <email-or-uid>
 *   node scripts/admin-manager.mjs add <email-or-uid>
 *   node scripts/admin-manager.mjs remove <email-or-uid>
 */

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

// Load environment variables from .env.local or .env
function loadEnv() {
  for (const envFile of ['.env.local', '.env']) {
    const fullPath = path.join(rootDir, envFile);
    if (existsSync(fullPath)) {
      const content = readFileSync(fullPath, 'utf8');
      for (const line of content.split('\n')) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eqIdx = trimmed.indexOf('=');
        if (eqIdx <= 0) continue;
        const key = trimmed.slice(0, eqIdx).trim();
        let val = trimmed.slice(eqIdx + 1).trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
          val = val.slice(1, -1);
        }
        if (process.env[key] === undefined) {
          process.env[key] = val;
        }
      }
    }
  }
}

loadEnv();

function sanitizePrivateKey(value) {
  let privateKey = value || '';
  if (privateKey.startsWith('"') && privateKey.endsWith('"')) {
    privateKey = privateKey.substring(1, privateKey.length - 1);
  }
  return privateKey.replace(/\\n/g, '\n');
}

function initAdmin() {
  if (getApps().length > 0) return getApps()[0];

  const projectId = process.env.FB_SA_PROJECT_ID;
  const clientEmail = process.env.FB_SA_CLIENT_EMAIL;
  const privateKey = sanitizePrivateKey(process.env.FB_SA_PRIVATE_KEY || '');

  if (!projectId || !clientEmail || !privateKey) {
    console.error('Error: Firebase Admin Service Account credentials not found in environment.');
    console.error('Required: FB_SA_PROJECT_ID, FB_SA_CLIENT_EMAIL, FB_SA_PRIVATE_KEY');
    process.exit(1);
  }

  return initializeApp({
    credential: cert({ projectId, clientEmail, privateKey }),
  });
}

const app = initAdmin();
const auth = getAuth(app);
const db = getFirestore(app);

async function resolveUser(identifier) {
  const clean = String(identifier || '').trim();
  if (!clean) throw new Error('No email or UID provided.');

  if (clean.includes('@')) {
    try {
      return await auth.getUserByEmail(clean);
    } catch (err) {
      if (err.code === 'auth/user-not-found') {
        throw new Error(`No Firebase Auth user found with email: ${clean}`);
      }
      throw err;
    }
  }

  try {
    return await auth.getUser(clean);
  } catch (err) {
    if (err.code === 'auth/user-not-found') {
      throw new Error(`No Firebase Auth user found with UID: ${clean}`);
    }
    throw err;
  }
}

async function listAdmins() {
  console.log('\n--- PaperStack Authoritative Administrators (Firestore: admins) ---');
  const snap = await db.collection('admins').get();
  if (snap.empty) {
    console.log('No administrators currently registered in Firestore.');
    return;
  }

  console.log(`Found ${snap.size} administrator(s):\n`);
  for (const doc of snap.docs) {
    const data = doc.data();
    let userRecord = null;
    try {
      userRecord = await auth.getUser(doc.id);
    } catch {
      // User might be deleted from auth
    }

    const email = userRecord?.email || data.email || '(unknown email)';
    const name = userRecord?.displayName || data.name || '(unnamed)';
    const createdAt = data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : data.createdAt || 'N/A';

    console.log(`  UID:   ${doc.id}`);
    console.log(`  Email: ${email}`);
    console.log(`  Name:  ${name}`);
    console.log(`  Added: ${createdAt}`);
    console.log('  ----------------------------------------');
  }
  console.log('');
}

async function checkAdmin(identifier) {
  const user = await resolveUser(identifier);
  const adminDoc = await db.collection('admins').doc(user.uid).get();

  console.log(`\nUser:  ${user.displayName || '(unnamed)'} (${user.email})`);
  console.log(`UID:   ${user.uid}`);
  if (adminDoc.exists) {
    console.log(`Status: ACTIVE ADMINISTRATOR [YES]`);
    console.log('Metadata:', adminDoc.data());
  } else {
    console.log(`Status: NOT AN ADMINISTRATOR [NO]`);
  }
  console.log('');
}

async function addAdmin(identifier) {
  const user = await resolveUser(identifier);
  const adminRef = db.collection('admins').doc(user.uid);
  const existing = await adminRef.get();

  if (existing.exists) {
    console.log(`\nUser ${user.email} (${user.uid}) is ALREADY an administrator.`);
    return;
  }

  await adminRef.set({
    email: user.email || '',
    name: user.displayName || 'Administrator',
    role: 'admin',
    createdAt: FieldValue.serverTimestamp(),
    provisionedVia: 'admin-manager-cli',
  });

  // Also synchronize role in users collection if profile exists
  const userRef = db.collection('users').doc(user.uid);
  const userSnap = await userRef.get();
  if (userSnap.exists) {
    await userRef.update({ role: 'admin' });
  }

  console.log(`\n[SUCCESS] Successfully provisioned administrator privileges for:`);
  console.log(`  UID:   ${user.uid}`);
  console.log(`  Email: ${user.email}`);
  console.log(`  Name:  ${user.displayName || 'Administrator'}\n`);
}

async function removeAdmin(identifier) {
  const user = await resolveUser(identifier);
  const adminRef = db.collection('admins').doc(user.uid);
  const existing = await adminRef.get();

  if (!existing.exists) {
    console.log(`\nUser ${user.email} (${user.uid}) is NOT an administrator.`);
    return;
  }

  await adminRef.delete();

  // Also downgrade role in users collection
  const userRef = db.collection('users').doc(user.uid);
  const userSnap = await userRef.get();
  if (userSnap.exists) {
    await userRef.update({ role: 'student' });
  }

  console.log(`\n[SUCCESS] Successfully revoked administrator privileges for:`);
  console.log(`  UID:   ${user.uid}`);
  console.log(`  Email: ${user.email}\n`);
}

async function main() {
  const [,, command, target] = process.argv;

  switch (command) {
    case 'list':
      await listAdmins();
      break;
    case 'check':
      if (!target) {
        console.error('Error: Specify an email or UID to check. Example: node scripts/admin-manager.mjs check user@example.com');
        process.exit(1);
      }
      await checkAdmin(target);
      break;
    case 'add':
      if (!target) {
        console.error('Error: Specify an email or UID to add. Example: node scripts/admin-manager.mjs add user@example.com');
        process.exit(1);
      }
      await addAdmin(target);
      break;
    case 'remove':
      if (!target) {
        console.error('Error: Specify an email or UID to remove. Example: node scripts/admin-manager.mjs remove user@example.com');
        process.exit(1);
      }
      await removeAdmin(target);
      break;
    default:
      console.log(`
PaperStack Admin Manager CLI

Usage:
  node scripts/admin-manager.mjs list
  node scripts/admin-manager.mjs check <email-or-uid>
  node scripts/admin-manager.mjs add <email-or-uid>
  node scripts/admin-manager.mjs remove <email-or-uid>
      `);
      break;
  }
}

main().catch(err => {
  console.error('\nFatal error:', err.message);
  process.exit(1);
});
