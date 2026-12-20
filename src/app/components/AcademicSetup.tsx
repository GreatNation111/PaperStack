import { useEnrollmentDepartments } from '@/hooks/useSchoolDirectory';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthFrame } from './AuthFrame';
import { AcademicFields, emptyAcademic } from './AcademicFields';
import {  updateUserProfile } from '@/hooks/useData';
import { useAuth } from '@/app/context/AuthContext';
import { claimReferral } from '@/lib/growthClient';
export function AcademicSetup({ onSkip }: { onSkip: () => void }) {
  const { user, refreshUserProfile } = useAuth();
  const { departments, loading } = useEnrollmentDepartments();
  const [value, change] = useState(emptyAcademic);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const dept = departments.find((d) => d.id === value.departmentId);
  const navigate = useNavigate();
  const skip = () => {
    onSkip();
    navigate('/home', { replace: true });
  };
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
      {loading ? (
        <p role="status">Loading schools…</p>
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
              await updateUserProfile(user.uid, {
                ...value,
                department: dept.name,
                profileIncomplete: false,
              });
              void user
                .getIdToken()
                .then((token) => claimReferral(token))
                .catch(() => {});
              await refreshUserProfile();
              navigate('/home', { replace: true });
            } catch {
              setError('Couldn’t save your details. Check your connection and try again.');
              setSaving(false);
            }
          }}
        >
          <fieldset disabled={saving}>
            <AcademicFields departments={departments} value={value} change={change} required />
          </fieldset>
          {error && (
            <p className="ps-error" role="alert">
              {error}
            </p>
          )}
          <button className="ps-primary" disabled={!dept || !value.level || saving}>
            {saving ? 'Saving…' : 'Continue'}
          </button>
        </form>
      )}
    </AuthFrame>
  );
}
