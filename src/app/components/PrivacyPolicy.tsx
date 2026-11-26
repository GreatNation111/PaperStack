import { ArrowLeft, Shield } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { SUPPORT_EMAIL, SUPPORT_MAILTO } from '@/lib/siteConfig';

export default function PrivacyPolicy() {
  const navigate = useNavigate();

  const handleBack = () => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/');
    }
  };

  return (
    <div className="min-h-screen bg-background pb-12">
      <div className="max-w-3xl mx-auto px-6 py-8">
        <div className="flex items-center gap-4 mb-8">
          <button
            type="button"
            onClick={handleBack}
            aria-label="Back to PaperStack"
            className="w-10 h-10 rounded-full bg-muted flex items-center justify-center hover:bg-muted/80 transition-all"
          >
            <ArrowLeft className="w-5 h-5 text-foreground" strokeWidth={2} />
          </button>
          <h1 className="text-2xl font-bold text-foreground">Privacy Policy</h1>
        </div>

        <div className="bg-card border border-border rounded-2xl p-6">
          <div className="flex items-center gap-3 mb-4">
            <Shield className="w-6 h-6 text-primary" />
            <h2 className="text-lg font-bold text-foreground">Your Privacy Matters</h2>
          </div>

          <div className="text-sm text-secondary space-y-4 leading-relaxed">
            <p>
              PaperStack (&quot;we&quot;, &quot;us&quot;, &quot;our&quot;) provides a study platform that curates past examination
              questions and related study resources for university students in Nigeria. This policy describes how we collect, use, and protect
              your information when you use our services.
            </p>

            <h3 className="text-foreground font-semibold">Information We Collect</h3>
            <ul className="list-disc ml-5 space-y-1">
              <li>Account data: name, email, school, department, and level</li>
              <li>Usage data: saved papers, GPA records, timetable preferences, and in-app study interactions</li>
            </ul>

            <h3 className="text-foreground font-semibold">How We Use Information</h3>
            <ul className="list-disc ml-5 space-y-1">
              <li>To provide and personalize your academic dashboard, past questions, and exam reminders</li>
              <li>To improve content accuracy and platform reliability</li>
              <li>To communicate service updates and important account notices</li>
            </ul>

            <h3 className="text-foreground font-semibold">Data Sharing</h3>
            <p>
              We do not sell your personal data. We may share limited data with infrastructure and payment providers strictly to
              operate core features (authentication, cloud storage, and payment verification), bound by confidentiality obligations.
            </p>

            <h3 className="text-foreground font-semibold">Security</h3>
            <p>
              We implement reasonable technical and organizational measures to protect your data. However, no
              method of transmission over the internet is 100% secure.
            </p>

            <h3 className="text-foreground font-semibold">Your Choices</h3>
            <ul className="list-disc ml-5 space-y-1">
              <li>You can access and update your profile information in the app</li>
              <li>You can request deletion of your account and personal data by contacting support</li>
            </ul>

            <h3 className="text-foreground font-semibold">Contact</h3>
            <p>
              For privacy questions or requests, contact:{' '}
              <a className="text-primary underline" href={SUPPORT_MAILTO}>
                {SUPPORT_EMAIL}
              </a>
            </p>

            <p className="text-xs text-secondary mt-6">Last updated: November 2026</p>
          </div>
        </div>
      </div>
    </div>
  );
}
