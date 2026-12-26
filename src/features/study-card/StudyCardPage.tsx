import { useEffect, useState, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { buildAnnualCardModel, type AnnualCardModel, type AnnualCounts } from '@/lib/annualWrapped';
import { displayDepartment } from '@/lib/studyCard';
import { currentName } from '@/lib/currentSchool';
import { useAuth } from '@/app/context/AuthContext';
import { useUserProfile } from '@/hooks/useData';
import { syncStudyCard } from './trackStudy';
import { useWrappedConfig, createWrappedTracker } from './wrappedClient';
import { WrappedFlow } from './WrappedFlow';
import { WrappedWaves } from './WrappedWaves';
import './cardFonts';
import './studyCard.css';

export function StudyCardPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { profile } = useUserProfile(user?.uid);
  const { state: wrapped, failed: configFailed, retry: retryConfig } = useWrappedConfig(user);
  const config = wrapped?.config;
  const campaignId = config?.campaignId || '';
  const trackingEnabled = useRef(false);
  trackingEnabled.current = Boolean(config?.analytics && wrapped?.available);
  const tracker = useMemo(() => user && campaignId ? createWrappedTracker(user, campaignId, () => trackingEnabled.current) : null, [user,campaignId]);
  const policyKey = [user?.uid, campaignId, config?.revision].join(':');
  const [card, setCard] = useState<{ model: AnnualCardModel; policyKey: string } | null>(null);
  const model = card?.policyKey === policyKey ? card.model : null;
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const name = profile?.name || user?.displayName || 'Student';
  const departmentId = profile?.departmentId || '';
  const level = profile?.level || '';
  const extra = profile as { department?: unknown } | null;
  const department = typeof extra?.department === 'string' ? extra.department : displayDepartment(departmentId.replace(/^campus:[^:]+:/, ''));
  const school = currentName();

  useEffect(() => {
    if (!user || !wrapped?.available || !config || !campaignId) return;
    let cancelled = false;
    setFailed(false);
    // Do not reveal partial or old local semester facts while waiting for the
    // server's annual data and campaign authorization.
    void (async () => {
      try {
        const payload = await syncStudyCard(await user.getIdToken(), campaignId);
        if (cancelled) return;
        if (!payload || payload.campaignId !== campaignId) throw Error('Campaign changed');
        const counts: AnnualCounts = {
          papersSession: parseCount(payload.papersSession), coursesSession: parseCount(payload.coursesSession),
          activeDaysSession: parseCount(payload.activeDaysSession), longestStreak: parseCount(payload.longestStreak),
          stackySession: parseCount(payload.stackySession), downloadsSession: parseCount(payload.downloadsSession),
          bookmarksSession: parseCount(payload.bookmarksSession), contributorCount: parseCount(payload.contributorCount),
          topCourse: payload.topCourse && typeof payload.topCourse === 'object' ? payload.topCourse as AnnualCounts['topCourse'] : null,
        };
        const model = buildAnnualCardModel({
          campaignId, sessionLabel: config.sessionLabel, studyStartsOn:config.studyStartsOn, studyEndsOn:config.studyEndsOn,
          name, department, school, level, inviteCode: config.invites && typeof payload.inviteCode === 'string' ? payload.inviteCode : '',
          inviteUrl: config.invites && typeof payload.inviteUrl === 'string' ? payload.inviteUrl : 'https://paperstack.ng',
        }, counts);
        setCard({model,policyKey});
      } catch (error) {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => { cancelled = true; };
  }, [user, name, department, school, level, attempt, wrapped?.available, campaignId, config?.revision]);

  if (model && wrapped?.available && config)
    return <WrappedFlow key={policyKey} model={model} onBack={() => navigate('/profile')} sharing={config.sharing} tracker={tracker} analytics={config.analytics} />;

  const closed = wrapped && !wrapped.available;
  return <div className="ps-wrapped-loading fixed inset-0 z-40 flex flex-col items-center justify-center overflow-hidden bg-[#0c1048] px-8 text-center text-white">
    <WrappedWaves className="ps-wrapped-loading-waves" />
    <div className="relative z-10 max-w-xs rounded-[28px] border border-white/25 bg-[#11134d]/90 p-7 shadow-2xl">
      <div className="mb-4 text-[10px] font-bold uppercase tracking-[.24em] text-[#cfa5ff]">PaperStack Wrapped</div>
      <h1 className="text-2xl font-extrabold tracking-tight">{closed ? 'Not available right now.' : configFailed || failed ? 'Could not load Wrapped.' : 'Unfolding your year…'}</h1>
      <p className="mt-3 text-sm leading-relaxed text-white/75">{closed ? 'Your annual recap opens only during the academic session reveal.' : failed || configFailed ? 'Please try again when you’re connected.' : 'Gathering your recorded session activity.'}</p>
      {(configFailed || failed) && <button type="button" className="mt-5 min-h-12 rounded-full bg-white px-6 text-sm font-bold text-[#151655]" onClick={configFailed ? retryConfig : () => setAttempt(n=>n+1)}>Try again</button>}
      <button type="button" className="block mx-auto mt-4 min-h-11 px-3 text-sm font-semibold underline" onClick={() => navigate('/profile')}>Back to profile</button>
    </div>
  </div>;
}
function parseCount(value: unknown) { return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null; }
