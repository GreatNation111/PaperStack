import { FieldPath, FieldValue } from 'firebase-admin/firestore';
import { adminDb } from './firebaseAdmin.js';
import { visibleSocialProof, type SocialCounts, type VisibleSocialProof } from '../src/lib/growth.js';

const FRESH_MS = 20 * 60 * 60 * 1000;
const PAGE = 300;

function asDate(value: unknown): Date | null {
    if (!value || typeof value !== 'object') return null;
    const stamped = value as { toDate?: () => Date };
    if (typeof stamped.toDate !== 'function') return null;
    const date = stamped.toDate();
    return date instanceof Date && !Number.isNaN(date.getTime()) ? date : null;
}

export interface SocialProofSnapshot extends SocialCounts {
    usageDone: boolean;
    updatedAt: Date | null;
}

export async function refreshSocialProof(): Promise<SocialProofSnapshot> {
    const db = adminDb();
    const ref = db.doc('config/social_proof');
    const snap = await ref.get();
    const data = snap.data() || {};
    const [studentsSnap, papersSnap] = await Promise.all([
        db.collection('users').count().get(),
        db.collection('papers').count().get(),
    ]);

    let answered = Math.max(0, Math.round(Number(data.questionsAnswered) || 0));
    let cursor = typeof data.usageCursor === 'string' ? data.usageCursor : '';
    let usageDone = data.usageDone === true;
    if (!usageDone) {
        let query = db.collection('ai_usage').orderBy(FieldPath.documentId()).select('used').limit(PAGE);
        if (cursor) {
            const cursorSnap = await db.doc(`ai_usage/${cursor}`).get();
            if (cursorSnap.exists) query = query.startAfter(cursorSnap);
        }
        const page = await query.get();
        for (const doc of page.docs) {
            answered += Math.max(0, Math.round(Number(doc.data().used) || 0));
        }
        cursor = page.docs.length ? page.docs[page.docs.length - 1].id : cursor;
        usageDone = page.size < PAGE;
    }

    const updatedAt = new Date();
    await ref.set({
        students: studentsSnap.data().count,
        papers: papersSnap.data().count,
        questionsAnswered: answered,
        usageCursor: usageDone ? null : cursor || null,
        usageDone,
        source: 'aggregate',
        updatedAt,
    }, { merge: true });

    return {
        students: studentsSnap.data().count,
        papers: papersSnap.data().count,
        questionsAnswered: answered,
        usageDone,
        updatedAt,
    };
}

export async function noteQuestionAnswered(delta: 1 | -1): Promise<void> {
    const ref = adminDb().doc('config/social_proof');
    const snap = await ref.get();
    if (snap.data()?.usageDone !== true || snap.data()?.source !== 'aggregate') return;
    await ref.set({
        questionsAnswered: FieldValue.increment(delta),
        source: 'aggregate',
        updatedAt: new Date(),
    }, { merge: true });
}

export async function readSocialProof(): Promise<{ counts: SocialCounts; visible: VisibleSocialProof }> {
    const ref = adminDb().doc('config/social_proof');
    const snap = await ref.get();
    const data = snap.data() || {};
    const updatedAt = asDate(data.updatedAt);
    const stale = data.source !== 'aggregate' || !updatedAt || Date.now() - updatedAt.getTime() > FRESH_MS;
    const counts: SocialCounts = stale
        ? await refreshSocialProof()
        : {
            students: Math.max(0, Math.round(Number(data.students) || 0)),
            papers: Math.max(0, Math.round(Number(data.papers) || 0)),
            questionsAnswered: Math.max(0, Math.round(Number(data.questionsAnswered) || 0)),
        };
    return { counts, visible: visibleSocialProof(counts) };
}
