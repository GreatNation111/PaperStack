import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { avatarSeed, resolveAvatarPhoto } from '@/lib/avatar';
import { buildCardModel, type StudyCardModel } from '@/lib/studyCard';
import { useAuth } from '@/app/context/AuthContext';
import { isPremiumActive, useUserProfile } from '@/hooks/useData';
import { applyCardPayload, loadStudyFacts } from './loadStudyCard';
import { syncStudyCard } from './trackStudy';
import { WrappedFlow } from './WrappedFlow';
import { CARD_THEMES, REST_TILT } from './themes';
import { CardAtmosphere } from './StudyCardFace';
import './cardFonts';

function positive(value: unknown): number | null {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export function StudyCardPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { profile } = useUserProfile(user?.uid);
  const [model, setModel] = useState<StudyCardModel | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const name = profile?.name || user?.displayName || 'Student';
  const departmentId = profile?.departmentId || '';
  const level = profile?.level || '';
  const pro = isPremiumActive(profile);
  const extra = profile as { department?: unknown; memberNumber?: unknown; referralCode?: unknown } | null;

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    setFailed(false);
    void (async () => {
      try {
        const facts = await loadStudyFacts({
          uid: user.uid,
          name,
          departmentId,
          department: typeof extra?.department === 'string' ? extra.department : '',
          level,
          pro,
          memberNumber: positive(extra?.memberNumber),
          referralCode: typeof extra?.referralCode === 'string' ? extra.referralCode : '',
          photoUrl: resolveAvatarPhoto({
            uid: user.uid,
            name,
            avatar: profile?.avatar,
            avatarMode: profile?.avatarMode,
            photoURL: user.photoURL,
          }),
          seed: avatarSeed({ uid: user.uid, name }),
        });
        if (cancelled) return;
        setModel(buildCardModel(facts));
        const token = await user.getIdToken();
        const payload = await syncStudyCard(token);
        if (cancelled || !payload) return;
        setModel(buildCardModel(applyCardPayload(facts, payload)));
      } catch (error) {
        console.warn('[study-card] load failed', error);
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, name, departmentId, level, pro, attempt, extra?.department, extra?.memberNumber, extra?.referralCode, profile?.avatar, profile?.avatarMode, user?.photoURL]);

  if (model) return <WrappedFlow model={model} onBack={() => navigate('/profile')} />;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#15194B] px-8 text-center text-[#F9F4E8]">
      <CardAtmosphere theme={CARD_THEMES[0]} tilt={REST_TILT} />
      <div className="relative z-10 max-w-xs">
        {failed ? (
          <>
            <p className="text-lg font-semibold">We could not load your semester.</p>
            <button type="button" className="pressable mt-5 h-12 rounded-full bg-[#D6F96A] px-6 text-sm font-extrabold tracking-wide text-[#15194B]" onClick={() => setAttempt((n) => n + 1)}>
              Try again
            </button>
          </>
        ) : (
          <p className="text-lg font-semibold">Counting your semester…</p>
        )}
      </div>
    </div>
  );
}
