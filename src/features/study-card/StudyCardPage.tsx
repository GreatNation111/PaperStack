import { useEffect, useState, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { avatarSeed, resolveAvatarPhoto } from '@/lib/avatar';
import { buildCardModel, type StudyCardModel } from '@/lib/studyCard';
import { useAuth } from '@/app/context/AuthContext';
import { isPremiumActive, useUserProfile } from '@/hooks/useData';
import { applyCardPayload, loadStudyFacts } from './loadStudyCard';
import { syncStudyCard } from './trackStudy';
import { useWrappedConfig, createWrappedTracker } from './wrappedClient';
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
  const { state: wrapped, failed: configFailed, retry: retryConfig } = useWrappedConfig(user);
  const trackingEnabled = useRef(false);
  trackingEnabled.current = Boolean(wrapped?.config.analytics && wrapped.available);
  const tracker = useMemo(() => user ? createWrappedTracker(user, () => trackingEnabled.current) : null, [user]);
  const config = wrapped?.config;
  const policyKey = user?.uid + ":" + config?.rankings + ":" + config?.invites;
  const [card, setCard] = useState<{ model: StudyCardModel; policyKey: string } | null>(null);
  const model = card?.policyKey === policyKey ? card.model : null;
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const name = profile?.name || user?.displayName || 'Student';
  const departmentId = profile?.departmentId || '';
  const level = profile?.level || '';
  const pro = isPremiumActive(profile);
  const extra = profile as { department?: unknown; memberNumber?: unknown; referralCode?: unknown } | null;

  useEffect(() => {
    if (!user || !wrapped?.available || !config) return;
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
        const controlled = (source: typeof facts) => ({
          ...source,
          ...(config.rankings ? {} : { percentile: null, memberNumber: null, students: null }),
          ...(config.invites ? {} : { inviteCode: '', inviteUrl: 'https://paperstack.ng' }),
        });
        setCard({ model: buildCardModel(controlled(facts)), policyKey });
        const token = await user.getIdToken();
        const payload = await syncStudyCard(token);
        if (cancelled || !payload) return;
        setCard({ model: buildCardModel(controlled(applyCardPayload(facts, payload))), policyKey });
      } catch (error) {
        console.warn('[study-card] load failed', error);
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, name, departmentId, level, pro, attempt, extra?.department, extra?.memberNumber, extra?.referralCode, profile?.avatar, profile?.avatarMode, user?.photoURL, wrapped?.available, config?.rankings, config?.invites]);

  if (model && wrapped?.available && config)
    return <WrappedFlow model={model} onBack={() => navigate('/profile')} sharing={config.sharing} tracker={tracker} analytics={config.analytics} />;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#15194B] px-8 text-center text-[#F9F4E8]">
      <CardAtmosphere theme={CARD_THEMES[0]} tilt={REST_TILT} />
      <div className="relative z-10 max-w-xs">
        {wrapped && !wrapped.available ? (
          <>
            <p className="text-lg font-semibold">Your Study Card is not available right now.</p>
            <button type="button" className="pressable mt-5 h-12 rounded-full bg-[#D6F96A] px-6 text-sm font-bold text-[#15194B]" onClick={() => navigate('/profile')}>Back to profile</button>
          </>
        ) : configFailed ? (
          <>
            <p className="text-lg font-semibold">Could not check Study Card availability.</p>
            <button type="button" className="pressable mt-5 h-12 rounded-full bg-[#D6F96A] px-6 text-sm font-bold text-[#15194B]" onClick={retryConfig}>Try again</button>
            <button type="button" className="block mx-auto mt-4 text-sm underline" onClick={() => navigate('/profile')}>Back to profile</button>
          </>
        ) : failed ? (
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
