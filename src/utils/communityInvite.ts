import { doc, increment, serverTimestamp, setDoc } from 'firebase/firestore';
import { logEvent } from 'firebase/analytics';
import { analytics, db } from '@/lib/firebase';
import { updateUserProfile, type UserProfile } from '@/hooks/useData';

/**
 * Official PaperStack Students WhatsApp Group Direct Invitation URL.
 * DO NOT MODIFY OR REGENERATE THIS LINK.
 */
export const PAPERSTACK_WHATSAPP_COMMUNITY_URL =
  'https://chat.whatsapp.com/DhRf6l3CZMPD97IpWnve6I?s=cl&p=a&iam=2';

/**
 * In-memory guard to prevent duplicate display telemetry writes within a single session.
 */
const displayedSessions = new Set<string>();

/**
 * Opens the WhatsApp community group invite link in an external tab safely.
 */
export function openWhatsAppCommunityInvite(): void {
  if (typeof window === 'undefined') return;
  window.open(PAPERSTACK_WHATSAPP_COMMUNITY_URL, '_blank', 'noopener,noreferrer');
}

/**
 * Checks whether an authenticated user is currently eligible to see the Home page promotional banner.
 */
export function isCommunityBannerEligible(
  userId: string | undefined,
  profile: UserProfile | null | undefined,
  profileLoading: boolean
): boolean {
  if (!userId || profileLoading) return false;

  // Check Firestore profile status
  if (profile?.communityInviteDismissed || profile?.communityInviteClicked) {
    return false;
  }

  // Check local storage for immediate persistence fallback
  if (typeof window !== 'undefined') {
    try {
      const dismissedLocally = window.localStorage.getItem(
        `paperstack_community_invite_dismissed_${userId}`
      );
      const clickedLocally = window.localStorage.getItem(
        `paperstack_community_invite_clicked_${userId}`
      );
      if (dismissedLocally === 'true' || clickedLocally === 'true') {
        return false;
      }
    } catch {
      // Local storage inaccessible; rely on profile state
    }
  }

  return true;
}

/**
 * Records that the community invitation banner was displayed to the user.
 * Deduplicates impressions per user session to avoid unnecessary Firestore writes.
 */
export async function trackCommunityInviteDisplayed(
  userId: string | undefined
): Promise<void> {
  if (!userId) return;

  const dedupeKey = `${userId}:displayed`;
  if (displayedSessions.has(dedupeKey)) return;
  displayedSessions.add(dedupeKey);

  // 1. Firebase Analytics event
  try {
    const a = await analytics;
    if (a) {
      logEvent(a, 'community_invite_displayed', {
        source: 'home_banner',
        user_id: userId,
      });
    }
  } catch {
    // Non-blocking telemetry
  }

  // 2. Aggregate telemetry collection
  try {
    await setDoc(
      doc(db, 'community_invite_analytics', userId),
      {
        userId,
        totalImpressions: increment(1),
        lastImpressionAt: serverTimestamp(),
        firstSeenAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch {
    // Non-blocking telemetry
  }

  // 3. Persist on user profile if not yet flagged
  try {
    await updateUserProfile(userId, {
      communityInviteSeen: true,
      communityInviteSeenAt: new Date().toISOString(),
    });
  } catch {
    // Non-blocking profile update
  }
}

/**
 * Records that the user dismissed the promotional banner.
 * Permanently updates local storage, the user profile, and telemetry.
 */
export async function trackCommunityInviteDismissed(
  userId: string | undefined
): Promise<void> {
  if (!userId) return;

  // Immediate local persistence
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        `paperstack_community_invite_dismissed_${userId}`,
        'true'
      );
    } catch {
      // Ignore storage errors
    }
  }

  // 1. Firebase Analytics event
  try {
    const a = await analytics;
    if (a) {
      logEvent(a, 'community_invite_dismissed', {
        source: 'home_banner',
        user_id: userId,
      });
    }
  } catch {
    // Non-blocking telemetry
  }

  // 2. Aggregate telemetry
  try {
    await setDoc(
      doc(db, 'community_invite_analytics', userId),
      {
        userId,
        dismissed: true,
        dismissedAt: serverTimestamp(),
        lastAction: 'dismissed',
      },
      { merge: true }
    );
  } catch {
    // Non-blocking telemetry
  }

  // 3. User profile persistence
  try {
    await updateUserProfile(userId, {
      communityInviteDismissed: true,
      communityInviteDismissedAt: new Date().toISOString(),
    });
  } catch {
    // Non-blocking profile update
  }
}

/**
 * Records that the user clicked the invitation link from either the Home banner or Profile card,
 * persists the interaction state, and opens the official WhatsApp invitation.
 */
export async function trackCommunityInviteClicked(
  userId: string | undefined,
  source: 'home_banner' | 'profile'
): Promise<void> {
  // Always trigger the navigation immediately so user action isn't delayed by async I/O
  openWhatsAppCommunityInvite();

  if (!userId) return;

  // Immediate local persistence
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        `paperstack_community_invite_clicked_${userId}`,
        'true'
      );
    } catch {
      // Ignore storage errors
    }
  }

  // 1. Firebase Analytics event
  try {
    const a = await analytics;
    if (a) {
      logEvent(a, 'community_invite_clicked', {
        source,
        user_id: userId,
      });
    }
  } catch {
    // Non-blocking telemetry
  }

  // 2. Aggregate telemetry
  try {
    await setDoc(
      doc(db, 'community_invite_analytics', userId),
      {
        userId,
        clicked: true,
        clickedAt: serverTimestamp(),
        lastAction: 'clicked',
        lastClickSource: source,
        [source === 'profile' ? 'profileClicks' : 'bannerClicks']: increment(1),
        totalClicks: increment(1),
      },
      { merge: true }
    );
  } catch {
    // Non-blocking telemetry
  }

  // 3. User profile persistence (marks banner as clicked so it doesn't show again)
  try {
    await updateUserProfile(userId, {
      communityInviteClicked: true,
      communityInviteClickedAt: new Date().toISOString(),
    });
  } catch {
    // Non-blocking profile update
  }
}
