import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export function loadLocalEnvFile(filePath = resolve(process.cwd(), '.env.local')) {
  if (!existsSync(filePath)) return;
  const text = readFileSync(filePath, 'utf8');
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    if (!key || process.env[key]) continue;
    let value = line.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    process.env[key] = value.replace(/\\n/g, '\n');
  }
}

export function applyServiceAccountEnv() {
  const raw = String(process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
  if (!raw) return;
  let parsed: { project_id?: string; client_email?: string; private_key?: string };
  if (raw.startsWith('{')) {
    parsed = JSON.parse(raw);
  } else if (existsSync(raw)) {
    parsed = JSON.parse(readFileSync(raw, 'utf8'));
  } else {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON must be the service-account JSON object, or a path to that file.');
  }
  if (!process.env.FB_SA_PROJECT_ID && parsed.project_id) process.env.FB_SA_PROJECT_ID = parsed.project_id;
  if (!process.env.FB_SA_CLIENT_EMAIL && parsed.client_email) process.env.FB_SA_CLIENT_EMAIL = parsed.client_email;
  if (!process.env.FB_SA_PRIVATE_KEY && parsed.private_key) process.env.FB_SA_PRIVATE_KEY = parsed.private_key;
}

export function adminCredentialsConfigured() {
  return Boolean(process.env.FB_SA_PROJECT_ID && process.env.FB_SA_CLIENT_EMAIL && process.env.FB_SA_PRIVATE_KEY);
}

export function storageBucketName() {
  const configured = process.env.FIREBASE_STORAGE_BUCKET?.trim() || process.env.VITE_FIREBASE_STORAGE_BUCKET?.trim();
  if (configured) return configured;
  const projectId = process.env.FB_SA_PROJECT_ID?.trim() || process.env.VITE_FIREBASE_PROJECT_ID?.trim();
  return projectId ? `${projectId}.firebasestorage.app` : '';
}

export function prepareFirebaseAdminEnv() {
  loadLocalEnvFile();
  applyServiceAccountEnv();
  return {
    configured: adminCredentialsConfigured(),
    projectId: process.env.FB_SA_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || '',
    bucket: storageBucketName(),
  };
}
