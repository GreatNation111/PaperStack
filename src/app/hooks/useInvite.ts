import { useEffect, useState } from 'react';
import { useAuth } from '@/app/context/AuthContext';
import { referralCodeOk } from '@/lib/growth';
import { fetchInvite, type InviteLink } from '@/lib/growthClient';
import { getPublicAppUrl } from '@/lib/siteConfig';

// Existing codes and counts arrive with the signed-in profile. Only provision
// a missing code once the student actually opens a sharing surface.
export function useInvite(open: boolean) {
  const { user, userProfile } = useAuth();
  const code = userProfile?.referralCode;
  const [fallback, setFallback] = useState<{ uid: string; link: InviteLink }>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const invite = referralCodeOk(code)
    ? { code, url: `${getPublicAppUrl()}/signup?ref=${code}`, joined: Number(userProfile.referralJoined) || 0 }
    : fallback?.uid === user?.uid ? fallback?.link : undefined;

  useEffect(() => {
    setFailed(false);
    if (!open || !user || invite?.code) return;
    let active = true;
    user.getIdToken().then(fetchInvite).then(link => {
      if (!active) return;
      if (link) setFallback({ uid: user.uid, link });
      else setFailed(true);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [open, user, invite?.code, attempt]);

  return { invite, failed, retry: () => setAttempt(value => value + 1) };
}
