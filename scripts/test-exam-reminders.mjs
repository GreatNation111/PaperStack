import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { SITE_ORIGIN } from './publicSite.mjs';

function loadEnvLocal() {
    const path = resolve(process.cwd(), '.env.local');
    const text = readFileSync(path, 'utf8');
    for (const rawLine of text.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith('#')) continue;
        const eq = line.indexOf('=');
        if (eq === -1) continue;
        const key = line.slice(0, eq).trim();
        let value = line.slice(eq + 1).trim();
        if (
            (value.startsWith('"') && value.endsWith('"')) ||
            (value.startsWith("'") && value.endsWith("'"))
        ) {
            value = value.slice(1, -1);
        }
        process.env[key] = value.replace(/\\n/g, '\n');
    }
}

function mask(value = '') {
    if (!value) return '(missing)';
    if (value.length <= 10) return `${value.slice(0, 4)}…`;
    return `${value.slice(0, 8)}…${value.slice(-4)}`;
}

function todayKey() {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Africa/Lagos',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(new Date());
}

function examMatchesLevel(exam, userLevel) {
    if (!exam.level || exam.level === 'all') return true;
    if (!userLevel) return true;
    return exam.level === userLevel;
}

function isPremiumActive(data) {
    if (!data?.isPremium) return false;
    const expiry = data.premiumExpiresAt?.toDate?.();
    if (!expiry) return true;
    return expiry.getTime() > Date.now();
}

function pass(name, detail) {
    console.log(`PASS  ${name}${detail ? ` — ${detail}` : ''}`);
}

function fail(name, detail) {
    console.log(`FAIL  ${name}${detail ? ` — ${detail}` : ''}`);
}

function info(name, detail) {
    console.log(`INFO  ${name}${detail ? ` — ${detail}` : ''}`);
}

loadEnvLocal();

const results = [];

async function checkPaystack() {
    const publicKey = process.env.VITE_PAYSTACK_PUBLIC_KEY || '';
    const secretKey = process.env.PAYSTACK_SECRET_KEY || '';

    if (!publicKey.startsWith('pk_test_') && !publicKey.startsWith('pk_live_')) {
        fail('Paystack public key', `unexpected format (${mask(publicKey)})`);
        results.push(false);
        return;
    }
    if (!secretKey.startsWith('sk_test_') && !secretKey.startsWith('sk_live_')) {
        fail('Paystack secret key', `unexpected format (${mask(secretKey)})`);
        results.push(false);
        return;
    }

    const response = await fetch('https://api.paystack.co/bank?perPage=1', {
        headers: { Authorization: `Bearer ${secretKey}` },
    });
    const payload = await response.json();
    if (!response.ok || !payload?.status) {
        fail('Paystack API auth', payload?.message || `HTTP ${response.status}`);
        results.push(false);
        return;
    }

    pass('Paystack keys', `${publicKey.startsWith('pk_test_') ? 'test mode' : 'live mode'} (${mask(publicKey)})`);
    results.push(true);
}

async function checkCronSecret() {
    const secret = process.env.CRON_SECRET || '';
    if (secret.length < 16) {
        fail('CRON_SECRET', 'missing or too short');
        results.push(false);
        return;
    }
    pass('CRON_SECRET', `set locally (${mask(secret)})`);
    results.push(true);
}

async function checkRemindersDryRun() {
    const projectId = process.env.FB_SA_PROJECT_ID;
    const clientEmail = process.env.FB_SA_CLIENT_EMAIL;
    const privateKey = process.env.FB_SA_PRIVATE_KEY;
    if (!projectId || !clientEmail || !privateKey) {
        fail('Firebase Admin', 'FB_SA_* credentials missing');
        results.push(false);
        return;
    }

    if (!getApps().length) {
        initializeApp({
            credential: cert({ projectId, clientEmail, privateKey }),
        });
    }

    const db = getFirestore();
    const today = todayKey();
    const timetablesSnap = await db.collection('timetables').get();

    let departmentsWithExams = 0;
    let usersWhoWouldBeNotified = 0;
    const summaries = [];

    for (const docSnap of timetablesSnap.docs) {
        const exams = (docSnap.data()?.exams || []).filter(
            (exam) => (exam.date || '').slice(0, 10) === today
        );
        if (!exams.length) continue;
        departmentsWithExams += 1;

        const usersSnap = await db.collection('users').where('departmentId', '==', docSnap.id).get();
        let deptUsers = 0;
        for (const userDoc of usersSnap.docs) {
            const user = userDoc.data();
            if (!isPremiumActive(user)) continue;
            if (user.notificationSettings?.pushEnabled === false) continue;
            const userExams = exams.filter((exam) => examMatchesLevel(exam, user.level));
            if (!userExams.length) continue;
            deptUsers += 1;
            usersWhoWouldBeNotified += 1;
        }

        summaries.push({
            departmentId: docSnap.id,
            examCount: exams.length,
            courseCodes: exams.map((exam) => exam.courseCode || 'Exam'),
            usersWhoWouldBeNotified: deptUsers,
        });
    }

    pass('Firebase Admin + timetable scan', `${timetablesSnap.size} department timetable(s) readable`);
    info('Nigeria date used', today);
    info('Departments with exams today', String(departmentsWithExams));
    info('Pro users who would get a reminder', String(usersWhoWouldBeNotified));
    if (summaries.length) {
        for (const summary of summaries) {
            info(
                `Today in ${summary.departmentId}`,
                `${summary.courseCodes.join(', ')} → ${summary.usersWhoWouldBeNotified} user(s)`
            );
        }
    } else {
        info('No exams dated today', 'cron would still run, it just would not send anything');
    }
    results.push(true);
}

async function checkDeployedRoute() {
    const appUrl = (process.env.APP_URL || SITE_ORIGIN).replace(/\/$/, '');
    const secret = process.env.CRON_SECRET || '';
    try {
        const response = await fetch(`${appUrl}/api/exam-reminders?dryRun=1`, {
            headers: secret ? { Authorization: `Bearer ${secret}` } : {},
        });
        const text = await response.text();
        let payload = null;
        try {
            payload = JSON.parse(text);
        } catch {
            payload = { raw: text.slice(0, 180) };
        }

        if (response.headers.get('content-type')?.includes('text/html') || payload?.raw) {
            info('Deployed cron route', `${appUrl}/api/exam-reminders still serves the website HTML. Deploy this branch before the Vercel cron can run.`);
            return;
        }
        if (response.status === 404) {
            info('Deployed cron route', `${appUrl}/api/exam-reminders is not live yet (404). Deploy this branch, then rerun.`);
            return;
        }
        if (response.status === 401) {
            info('Deployed cron route', 'route exists, but Vercel does not have this CRON_SECRET yet');
            return;
        }
        if (!response.ok || !payload?.success) {
            info('Deployed cron route', `HTTP ${response.status} ${JSON.stringify(payload)}`);
            return;
        }
        pass('Deployed cron route', `dry-run OK for ${payload.date}`);
    } catch (error) {
        info('Deployed cron route', error.message);
    }
}

const failed = [];
try {
    console.log('PaperStack premium setup check (dry run, no notifications sent)\n');
    await checkPaystack();
    await checkCronSecret();
    await checkRemindersDryRun();
    await checkDeployedRoute();
} catch (error) {
    fail('Unexpected error', error.message);
    results.push(false);
}

const passed = results.every(Boolean) && results.length > 0;
console.log(`\n${passed ? 'PASSED' : 'FAILED'} — local Paystack + cron setup ${passed ? 'is ready' : 'needs a fix'}`);
process.exit(passed ? 0 : 1);
