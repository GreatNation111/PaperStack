import { useEnrollmentDepartments } from '@/hooks/useSchoolDirectory';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthFrame } from './AuthFrame';
import { FormFieldsSkeleton } from './LoadingSkeleton';
import { AcademicFields, emptyAcademic } from './AcademicFields';
import { updateUserProfile } from '@/hooks/useData';
import { useAuth } from '@/app/context/AuthContext';
import { attachInvite } from '@/lib/growthClient';
export function AcademicSetup({ onSkip, prompt = false }: { onSkip: () => void; prompt?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [code, enter] = useState('');
  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    node.showModal();
    return () => node.close();
  }, []);
  const { user, userProfile, refreshUserProfile } = useAuth();
  const { departments, loading } = useEnrollmentDepartments(user?.uid);
  const [value, change] = useState(emptyAcademic);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const dept = departments.find((d) => d.id === value.departmentId);
  const navigate = useNavigate();
  const skip = () => {
    onSkip();
    if (!prompt) navigate('/home', { replace: true });
  };
  const fields = (
    <div className={prompt ? '' : 'contents'}>
      {loading ? (
        <div role="status" aria-busy="true">
          <span className="sr-only">Loading schools</span>
          <FormFieldsSkeleton />
        </div>
      ) : !departments.some((d) => d.id !== 'General') ? (
        <>
          <p role="alert">Schools are unavailable. Try again or set up your details later in Profile.</p>
          <button className="ps-primary" onClick={() => location.reload()}>
            Try again
          </button>
        </>
      ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!user || saving || !dept || !value.level) return;
            setSaving(true);
            setError('');
            try {
              if (!userProfile?.referredByCode && code) {
                if (!(await attachInvite(await user.getIdToken(), code))) {
                  setError('Code unavailable. Check your invite or clear the field to continue.');
                  setSaving(false);
                  return;
                }
              }
              await updateUserProfile(user.uid, {
                ...value,
                department: dept.name,
                profileIncomplete: false,
              });

              await refreshUserProfile();
              if (!prompt) navigate('/home', { replace: true });
            } catch {
              setError('Couldn’t save your details. Check your connection and try again.');
              setSaving(false);
            }
          }}
        >
          <fieldset disabled={saving} className="space-y-4">
            <AcademicFields departments={departments} value={value} change={change} required />
            {!prompt &&
              user &&
              Date.now() - Date.parse(user.metadata.creationTime || '') < 86400000 &&
              (userProfile?.referredByCode ? (
                <p className="text-sm text-secondary">Invite code · {userProfile.referredByCode}</p>
              ) : (
                <label className="auth-input">
                  <input
                    aria-label="Referral code (optional)"
                    placeholder="Referral code (optional)"
                    value={code}
                    autoCapitalize="none"
                    onChange={(e) => enter(e.target.value.trim().toLowerCase())}
                  />
                </label>
              ))}
          </fieldset>
          {error && (
            <p className="ps-error" role="alert">
              {error}
            </p>
          )}
          <button
            className={
              prompt
                ? 'mt-5 w-full rounded-2xl bg-indigo-600 py-3.5 font-semibold text-white disabled:opacity-50'
                : 'ps-primary'
            }
            disabled={!dept || !value.level || saving}
          >
            {saving ? 'Saving…' : prompt ? 'Save to profile' : 'Continue'}
          </button>
        </form>
      )}
    </div>
  );
  if (prompt)
    return (
      <dialog
        ref={dialog}
        aria-labelledby="complete-profile"
        onCancel={(e) => {
          e.preventDefault();
          if (!saving) skip();
        }}
        className="fixed inset-0 m-auto max-h-[85dvh] w-[92vw] max-w-md overflow-y-auto rounded-3xl border border-border bg-card p-6 text-foreground shadow-xl backdrop:bg-black/60"
      >
        <h2 id="complete-profile" className="text-2xl font-bold tracking-tight">
          What’s your department?
        </h2>
        <p className="mt-2 mb-5 text-sm text-secondary">
          Choose your school, department and level to see the right papers and timetable.
        </p>
        {fields}
        <button type="button" className="mt-2 w-full py-3 font-medium" disabled={saving} onClick={skip}>
          Maybe later
        </button>
      </dialog>
    );
  return (
    <AuthFrame
      mode="setup"
      from="register"
      title="Your studies"
      subtitle="Find papers for your class."
      action={
        <button disabled={saving} onClick={skip}>
          Skip for now
        </button>
      }
    >
      {fields}
    </AuthFrame>
  );
}
