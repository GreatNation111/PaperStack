import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { signOut } from 'firebase/auth';
import { auth, db } from '@/lib/firebase';
import { setSignedInHint } from '@/lib/authHint';

export async function deleteOwnAccount(idToken: string, uid: string): Promise<void> {
    const response = await fetch('/api/delete-account', {
        method: 'POST',
        headers: { Authorization: `Bearer ${idToken}` },
    });
    if (!response.ok) {
        let message = 'Could not delete the account.';
        try {
            const payload = await response.json() as { error?: string };
            if (payload.error) message = payload.error;
        } catch {
            // Keep the fallback message.
        }
        await flagAccountForDeletion(uid);
        throw new Error(`${message} We saved a deletion request on the account.`);
    }
    setSignedInHint(false);
    try {
        await signOut(auth);
    } catch {
        // The Auth user is already gone. Local state still needs to drop the session.
    }
}

async function flagAccountForDeletion(uid: string): Promise<void> {
    try {
        await updateDoc(doc(db, 'users', uid), {
            accountDeletionRequested: true,
            accountDeletionRequestedAt: serverTimestamp(),
        });
    } catch (error) {
        console.error('Could not flag the account for deletion:', error);
    }
}
