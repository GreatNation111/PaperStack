/**
 * Script to merge duplicate course offerings created before multi-paper support was utilized.
 * 
 * Usage:
 *   Dry-run (preview only, no database changes):
 *     node scripts/merge-duplicate-courses.mjs
 * 
 *   Execute (apply changes to Firestore):
 *     node scripts/merge-duplicate-courses.mjs --execute
 */

import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, writeBatch, query, where } from 'firebase/firestore';
import { readFileSync } from 'node:fs';

const isExecute = process.argv.includes('--execute');

// Load Firebase configuration from .env.local or .env
let envContent = '';
for (const envFile of ['.env.local', '.env']) {
  try {
    const envPath = new URL(`../${envFile}`, import.meta.url);
    envContent = readFileSync(envPath, 'utf8');
    break;
  } catch {
    // continue to next
  }
}

function getEnv(key) {
  if (process.env[key]) return process.env[key];
  const match = envContent.match(new RegExp(`^${key}=(.*)$`, 'm'));
  return match ? match[1].trim().replace(/^["']|["']$/g, '') : '';
}

const firebaseConfig = {
  apiKey: getEnv('VITE_FIREBASE_API_KEY'),
  authDomain: getEnv('VITE_FIREBASE_AUTH_DOMAIN'),
  projectId: getEnv('VITE_FIREBASE_PROJECT_ID'),
  databaseURL: getEnv('VITE_FIREBASE_DATABASE_URL'),
  storageBucket: getEnv('VITE_FIREBASE_STORAGE_BUCKET'),
  messagingSenderId: getEnv('VITE_FIREBASE_MESSAGING_SENDER_ID'),
  appId: getEnv('VITE_FIREBASE_APP_ID'),
};

if (!firebaseConfig.apiKey || !firebaseConfig.projectId) {
  console.error('Could not load Firebase config from .env.local or environment variables.');
  process.exit(1);
}

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

console.log(`\n==================================================`);
console.log(`PaperStack Course Merge Tool (${isExecute ? 'EXECUTE MODE' : 'DRY-RUN PREVIEW'})`);
console.log(`==================================================\n`);

async function runMerge() {
  const coursesSnapshot = await getDocs(collection(db, 'courses'));
  const allCourses = coursesSnapshot.docs.map(d => ({ id: d.id, ...d.data() }));

  console.log(`Found ${allCourses.length} total course records in Firestore.`);

  // Group courses by normalized code + level + semester + primary department
  const groups = new Map();
  for (const course of allCourses) {
    const normCode = (course.code || '').trim().toUpperCase().replace(/\s+/g, ' ');
    const level = (course.level || '').trim().toUpperCase();
    const semester = (course.semester || 'First').trim();
    const dept = (course.departmentId || course.departmentIds?.[0] || 'general').trim();

    const groupKey = `${normCode}__${level}__${semester}__${dept}`;
    if (!groups.has(groupKey)) {
      groups.set(groupKey, []);
    }
    groups.get(groupKey).push(course);
  }

  const duplicates = Array.from(groups.entries()).filter(([_, list]) => list.length > 1);

  if (duplicates.length === 0) {
    console.log('No duplicate course groups found. Everything is cleanly unified!\n');
    return;
  }

  console.log(`Found ${duplicates.length} course group(s) with multiple offerings:\n`);

  for (const [key, courseList] of duplicates) {
    console.log(`--------------------------------------------------`);
    console.log(`Group: ${key}`);
    courseList.forEach((c, idx) => {
      console.log(`  [${idx + 1}] ID: ${c.id} | Year: ${c.academicYear || c.year || 'N/A'} | Title: ${c.title}`);
    });

    // Pick the primary course: prefer 2024/2025 or currentSession, else the first
    const primary = courseList.find(c => (c.academicYearKey || '').includes('2024') || (c.academicYear || '').includes('2024')) || courseList[0];
    const duplicatesToMerge = courseList.filter(c => c.id !== primary.id);

    console.log(`  -> Selected Primary Course: ${primary.id} (${primary.academicYear || 'Primary'})`);
    console.log(`  -> Duplicate Offerings to Merge & Delete: ${duplicatesToMerge.map(d => d.id).join(', ')}`);

    for (const dup of duplicatesToMerge) {
      // Find all papers under the duplicate course
      const papersSnap = await getDocs(query(collection(db, 'papers'), where('courseId', '==', dup.id)));
      console.log(`     Found ${papersSnap.size} paper(s) linked to duplicate ${dup.id}`);

      if (isExecute) {
        const batch = writeBatch(db);

        // Reassign papers to primary course
        papersSnap.docs.forEach(paperDoc => {
          batch.update(paperDoc.ref, {
            courseId: primary.id,
            courseCode: primary.code,
            code: primary.code,
          });
        });

        // Delete duplicate course doc
        batch.delete(doc(db, 'courses', dup.id));

        await batch.commit();
        console.log(`     ✓ Reassigned papers to ${primary.id} and deleted duplicate ${dup.id}`);
      }
    }
  }

  if (!isExecute) {
    console.log(`\n[DRY RUN COMPLETE] No data was modified.`);
    console.log(`To execute this merge and reassign papers, run:`);
    console.log(`  node scripts/merge-duplicate-courses.mjs --execute\n`);
  } else {
    console.log(`\n[EXECUTION COMPLETE] Duplicate courses merged successfully!\n`);
  }
}

runMerge().catch(err => {
  console.error('Merge script error:', err);
  process.exit(1);
});
