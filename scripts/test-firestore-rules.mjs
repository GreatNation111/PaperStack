/**
 * Firestore and Storage rules tests. Run with the emulators:
 * npm run test:rules
 */
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { ref, uploadBytes } from 'firebase/storage';

const projectId = 'paperstack-rules';
const testEnv = await initializeTestEnvironment({
    projectId,
    firestore: {
        rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'),
    },
    storage: {
        rules: readFileSync(new URL('../storage.rules', import.meta.url), 'utf8'),
    },
});

function student(email, verified) {
    return {
        email,
        email_verified: verified,
    };
}

function profile(email, extra = {}) {
    return {
        name: 'Ada',
        email,
        departmentId: 'General',
        level: '100L',
        role: 'student',
        isPremium: false,
        bookmarks: [],
        readNotifications: [],
        recentCourses: [],
        downloadsCount: 0,
        notificationSettings: {
            pushEnabled: true,
            swipeRightAction: 'markRead',
            swipeLeftAction: 'delete',
        },
        createdAt: new Date(),
        ...extra,
    };
}

try {
    await testEnv.clearFirestore();
    await testEnv.clearStorage();

    const verified = testEnv.authenticatedContext('alice', student('alice@uni.edu', true));
    const other = testEnv.authenticatedContext('bob', student('bob@uni.edu', true));
    const unverified = testEnv.authenticatedContext('cara', student('cara@uni.edu', false));
    const anon = testEnv.unauthenticatedContext();
    const ageUnknown = testEnv.authenticatedContext('ageUnknown', student('unknown@uni.edu', true));
    const ageDenied = testEnv.authenticatedContext('ageDenied', student('denied@uni.edu', true));
    await testEnv.withSecurityRulesDisabled(async context => {
        for (const uid of ['alice', 'bob']) await setDoc(doc(context.firestore(), 'adult_eligibility/' + uid), { status: 'adult', policyVersion: 1 });
        await setDoc(doc(context.firestore(), 'adult_eligibility/ageDenied'), { status: 'not-eligible', policyVersion: 1 });
        await setDoc(doc(context.firestore(), 'papers/age-test'), { title: 'Adult study content' });
        await setDoc(doc(context.firestore(), 'users/ageUnknown'), profile('unknown@uni.edu'));
        await setDoc(doc(context.firestore(), 'users/ageDenied'), profile('denied@uni.edu'));
        await setDoc(doc(context.firestore(), 'payments/age-denied-receipt'), { userId: 'ageDenied', amount: 100 });
    });
    await assertSucceeds(getDoc(doc(ageUnknown.firestore(), 'adult_eligibility/ageUnknown')));
    await assertSucceeds(getDoc(doc(ageDenied.firestore(), 'adult_eligibility/ageDenied')));
    await assertFails(getDoc(doc(ageUnknown.firestore(), 'adult_eligibility/ageDenied')));
    await assertFails(setDoc(doc(ageUnknown.firestore(), 'adult_eligibility/ageUnknown'), { status: 'adult', policyVersion: 1 }));
    await assertFails(updateDoc(doc(ageDenied.firestore(), 'adult_eligibility/ageDenied'), { status: 'adult' }));
    await assertFails(getDoc(doc(ageUnknown.firestore(), 'papers/age-test')));
    await assertFails(getDoc(doc(ageDenied.firestore(), 'papers/age-test')));
    await assertFails(getDoc(doc(anon.firestore(), 'papers/age-test')));
    await assertSucceeds(getDoc(doc(verified.firestore(), 'papers/age-test')));
    await assertFails(setDoc(doc(ageUnknown.firestore(), 'users/ageUnknown/bookmarks/age-test'), { paperId: 'age-test' }));
    await assertFails(updateDoc(doc(ageDenied.firestore(), 'users/ageDenied'), { name: 'Another name' }));
    await assertSucceeds(getDoc(doc(ageDenied.firestore(), 'payments/age-denied-receipt')));
    await assertSucceeds(getDoc(doc(ageDenied.firestore(), 'users/ageDenied')));
    await assertFails(updateDoc(doc(ageDenied.firestore(), 'users/ageDenied'), {
        accountDeletionRequested: true, accountDeletionRequestedAt: serverTimestamp(),
    }));

    await assertSucceeds(setDoc(
        doc(verified.firestore(), 'users/alice'),
        profile('alice@uni.edu', { requiresEmailVerification: false }),
    ));
    await assertSucceeds(updateDoc(doc(verified.firestore(), 'users/alice'), { name: 'Ada L.' }));
    await assertSucceeds(updateDoc(doc(verified.firestore(), 'users/alice'), { lastActiveAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(verified.firestore(), 'users/alice'), { lastActiveAt: new Date() }));
    await assertFails(updateDoc(doc(verified.firestore(), 'users/alice'), { lastActiveAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(other.firestore(), 'users/alice'), { lastActiveAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(verified.firestore(), 'users/alice'), { isPremium: true }));
    await assertFails(updateDoc(doc(verified.firestore(), 'users/alice'), { role: 'admin' }));
    await assertFails(updateDoc(doc(verified.firestore(), 'users/alice'), { premiumExpiresAt: new Date(Date.now() + 86400000) }));
    await assertFails(updateDoc(doc(verified.firestore(), 'users/alice'), { referralCode: 'abcd2345' }));
    await assertFails(getDoc(doc(other.firestore(), 'users/alice')));
    await assertFails(getDoc(doc(anon.firestore(), 'users/alice')));

    await assertFails(setDoc(
        doc(unverified.firestore(), 'users/cara'),
        profile('cara@uni.edu'),
    ));
    await assertFails(setDoc(
        doc(unverified.firestore(), 'users/cara'),
        profile('cara@uni.edu', { requiresEmailVerification: false }),
    ));
    await assertSucceeds(setDoc(
        doc(unverified.firestore(), 'users/cara'),
        profile('cara@uni.edu', { requiresEmailVerification: true }),
    ));
    const dave = testEnv.authenticatedContext('dave', student('dave@uni.edu', true));
    await assertFails(setDoc(
        doc(dave.firestore(), 'users/dave'),
        profile('attacker@uni.edu', { requiresEmailVerification: false }),
    ));

    await assertFails(setDoc(doc(verified.firestore(), 'admins/alice'), { role: 'admin' }));
    await assertFails(setDoc(doc(verified.firestore(), 'payments/ref1'), { userId: 'alice', amount: 1 }));
    await assertFails(setDoc(doc(verified.firestore(), 'gifts/abcdefghij'), { status: 'unredeemed' }));
    await assertFails(setDoc(doc(verified.firestore(), 'referral_codes/abcd2345'), { userId: 'alice' }));

    await assertSucceeds(setDoc(doc(verified.firestore(), 'scan_reports/r1'), {
        uid: 'alice',
        paperId: 'paper1',
        courseCode: 'MTH 101',
        year: '2024',
        reason: 'blurry',
        note: 'page 2',
        resolved: false,
        createdAt: serverTimestamp(),
    }));
    await assertSucceeds(setDoc(doc(verified.firestore(), 'scan_reports/copyright1'), {
        uid: 'alice',
        paperId: 'paper1',
        courseCode: 'MTH 101',
        year: '2024',
        reason: 'copyright',
        note: 'Removal request from the paper viewer.',
        resolved: false,
        createdAt: serverTimestamp(),
    }));
    await assertFails(setDoc(doc(verified.firestore(), 'scan_reports/r2'), {
        uid: 'bob',
        paperId: 'paper1',
        courseCode: 'MTH 101',
        year: '2024',
        reason: 'blurry',
        note: '',
        resolved: false,
        createdAt: serverTimestamp(),
    }));
    await assertFails(setDoc(doc(verified.firestore(), 'scan_reports/r3'), {
        uid: 'alice',
        paperId: 'paper1',
        courseCode: 'MTH 101',
        year: '2024',
        reason: 'stolen',
        note: '',
        resolved: false,
        createdAt: serverTimestamp(),
    }));

    await testEnv.withSecurityRulesDisabled(async (context) => {
        await setDoc(doc(context.firestore(), 'admins/admin1'), { role: 'admin' });
        await setDoc(doc(context.firestore(), 'deleted_accounts/gone'), { deletedAt: new Date() });
    });
    const admin = testEnv.authenticatedContext('admin1', student('admin@paperstack.ng', true));
    await assertSucceeds(getDoc(doc(admin.firestore(), 'users/alice')));
    await assertSucceeds(updateDoc(doc(admin.firestore(), 'users/alice'), { name: 'Ada from admin' }));
    await assertFails(updateDoc(doc(admin.firestore(), 'users/alice'), { lastActiveAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(admin.firestore(), 'users/alice'), { isPremium: true }));
    await assertFails(updateDoc(doc(admin.firestore(), 'users/alice'), { renewalAmount: 9999 }));
    await assertFails(updateDoc(doc(verified.firestore(), 'users/alice'), { renewalAmount: 9999 }));
    await assertFails(setDoc(doc(admin.firestore(), 'config/school_unn'), { semester: 1 }));
    await assertFails(setDoc(doc(admin.firestore(), 'admins/bob'), { role: 'admin' }));
    await assertFails(setDoc(doc(admin.firestore(), 'adminAllowlist/ada@school.edu'), { email: 'ada@school.edu', role: 'admin' }));
    await assertFails(setDoc(doc(verified.firestore(), 'adminAllowlist/ada@school.edu'), { email: 'ada@school.edu' }));
    await assertFails(setDoc(doc(admin.firestore(), 'adminAuditLog/e1'), { action: 'settings', email: 'admin@paperstack.ng' }));
    await assertFails(setDoc(doc(verified.firestore(), 'adminAuditLog/e1'), { action: 'delete-user' }));
    await assertFails(setDoc(doc(admin.firestore(), 'config/global'), { maintenanceMode: true }));

    await testEnv.withSecurityRulesDisabled(async (context) => {
        await setDoc(doc(context.firestore(), 'adminAllowlist/ada@school.edu'), { email: 'ada@school.edu', role: 'admin' });
        await setDoc(doc(context.firestore(), 'adminAuditLog/e1'), {
            uid: 'admin1',
            email: 'admin@paperstack.ng',
            action: 'settings',
            target: 'config/global',
            createdAt: new Date(),
        });
        await setDoc(doc(context.firestore(), 'admins/unverifiedAdmin'), { role: 'admin', email: 'cara@uni.edu' });
    });
    await assertSucceeds(getDoc(doc(admin.firestore(), 'adminAllowlist/ada@school.edu')));
    await assertFails(getDoc(doc(verified.firestore(), 'adminAllowlist/ada@school.edu')));
    await assertSucceeds(getDoc(doc(admin.firestore(), 'adminAuditLog/e1')));
    await assertFails(getDoc(doc(verified.firestore(), 'adminAuditLog/e1')));
    await assertFails(deleteDoc(doc(admin.firestore(), 'adminAuditLog/e1')));
    await assertFails(updateDoc(doc(admin.firestore(), 'adminAuditLog/e1'), { action: 'delete-user' }));

    const unverifiedAdmin = testEnv.authenticatedContext('unverifiedAdmin', student('cara@uni.edu', false));
    await assertFails(getDoc(doc(unverifiedAdmin.firestore(), 'users/alice')));
    await assertFails(getDoc(doc(unverifiedAdmin.firestore(), 'adminAuditLog/e1')));

    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    await assertSucceeds(uploadBytes(
        ref(verified.storage(), 'avatars/alice/photo.jpg'),
        jpeg,
        { contentType: 'image/jpeg' },
    ));
    await assertFails(uploadBytes(
        ref(other.storage(), 'avatars/alice/photo.jpg'),
        jpeg,
        { contentType: 'image/jpeg' },
    ));
    await assertFails(uploadBytes(
        ref(verified.storage(), 'avatars/alice/notes.pdf'),
        jpeg,
        { contentType: 'application/pdf' },
    ));
    const gone = testEnv.authenticatedContext('gone', student('gone@uni.edu', true));
    await assertFails(uploadBytes(
        ref(gone.storage(), 'avatars/gone/photo.jpg'),
        jpeg,
        { contentType: 'image/jpeg' },
    ));

    await testEnv.withSecurityRulesDisabled(async (context) => {
        await setDoc(doc(context.firestore(), 'papers/paper1'), { title: 'GSP 101' });
    });
    const lagosDay = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Africa/Lagos',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(new Date());
    await assertSucceeds(setDoc(doc(verified.firestore(), `users/alice/study_days/${lagosDay}`), {
        day: lagosDay,
        at: serverTimestamp(),
    }));
    await assertSucceeds(updateDoc(doc(verified.firestore(), `users/alice/study_days/${lagosDay}`), {
        at: serverTimestamp(),
    }));
    await assertFails(setDoc(doc(verified.firestore(), 'users/alice/study_days/2099-01-01'), {
        day: '2099-01-01',
        at: serverTimestamp(),
    }));
    await assertFails(getDoc(doc(other.firestore(), `users/alice/study_days/${lagosDay}`)));
    const [lagosYear, lagosMonth] = lagosDay.split('-').map(Number);
    const semesterKey = lagosMonth >= 9
        ? `${lagosYear}-${lagosYear + 1}-1`
        : `${lagosYear - 1}-${lagosYear}-${lagosMonth === 1 ? 1 : 2}`;
    await assertSucceeds(setDoc(doc(verified.firestore(), 'users/alice/opened_papers/paper1'), {
        paperId: 'paper1',
        semesterKey,
        openedAt: serverTimestamp(),
    }));
    await assertSucceeds(updateDoc(doc(verified.firestore(), 'users/alice/opened_papers/paper1'), {
        semesterKey, lastOpenedAt: serverTimestamp(),
    }));
    await assertFails(updateDoc(doc(verified.firestore(), 'users/alice/opened_papers/paper1'), {
        semesterKey: '2099-2100-1', lastOpenedAt: serverTimestamp(),
    }));
    await assertFails(setDoc(doc(verified.firestore(), 'users/alice/opened_papers/missing'), {
        paperId: 'missing',
        semesterKey,
        openedAt: serverTimestamp(),
    }));
    await assertFails(setDoc(doc(other.firestore(), 'users/alice/opened_papers/paper1'), {
        paperId: 'paper1',
        semesterKey,
        openedAt: serverTimestamp(),
    }));

    const eventId = lagosDay + '_unn_paper1';
    const openEvent = { day: lagosDay, campus: 'unn', paperId: 'paper1', at: serverTimestamp() };
    const eventRef = doc(verified.firestore(), 'users/alice/wrapped_paper_days/' + eventId);
    await assertSucceeds(setDoc(eventRef, openEvent));
    await assertSucceeds(getDoc(eventRef));
    await assertFails(setDoc(eventRef, openEvent)); // no replacement
    await assertFails(deleteDoc(eventRef));
    await assertFails(getDoc(doc(other.firestore(), 'users/alice/wrapped_paper_days/' + eventId)));
    await assertFails(setDoc(doc(other.firestore(), 'users/alice/wrapped_paper_days/' + eventId), openEvent));
    await assertFails(setDoc(doc(ageDenied.firestore(), 'users/ageDenied/wrapped_paper_days/' + eventId), openEvent));
    await assertFails(setDoc(doc(verified.firestore(), 'users/alice/wrapped_paper_days/2099-01-01_unn_paper1'), { ...openEvent, day: '2099-01-01' }));
    await assertFails(setDoc(doc(verified.firestore(), 'users/alice/wrapped_paper_days/' + lagosDay + '_unn_missing'), { ...openEvent, paperId: 'missing' }));
    await assertFails(setDoc(doc(verified.firestore(), 'users/alice/wrapped_paper_days/' + lagosDay + '_wrong-campus_paper1'), { ...openEvent, campus: 'wrong-campus' }));
    await assertFails(setDoc(doc(verified.firestore(), 'users/alice/wrapped_paper_days/' + lagosDay + '_unn_paper1-other'), openEvent));
    await assertFails(updateDoc(eventRef, { day: '2099-01-01' }));

    console.log('rules checks passed');
} finally {
    await testEnv.cleanup();
}
