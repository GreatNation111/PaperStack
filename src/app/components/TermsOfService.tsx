import { ArrowLeft, FileText } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { SUPPORT_EMAIL, SUPPORT_MAILTO } from '@/lib/siteConfig';

export default function TermsOfService() {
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
          <h1 className="text-2xl font-bold text-foreground">Terms of Service</h1>
        </div>

        <div className="bg-card border border-border rounded-2xl p-6">
          <div className="flex items-center gap-3 mb-4">
            <FileText className="w-6 h-6 text-primary" />
            <h2 className="text-lg font-bold text-foreground">Agreement</h2>
          </div>

          <div className="text-sm text-secondary space-y-4 leading-relaxed">
            <p>
              By using PaperStack (&quot;the Service&quot;), you agree to these terms. If you do not agree, do not use the Service.
            </p>

            <h3 className="text-foreground font-semibold">Acceptable Use</h3>
            <ul className="list-disc ml-5 space-y-1">
              <li>Use the Service for educational and lawful study purposes only</li>
              <li>Do not upload unlawful, harmful, or infringing content</li>
              <li>Do not attempt to disrupt, scrape, or reverse engineer the Service</li>
            </ul>

            <h3 className="text-foreground font-semibold">Content and Ownership</h3>
            <p>
              Past questions, repeated-question summaries, and AI explanations are provided &quot;as is&quot; for revision purposes. Always verify against official university course outlines and announcements.
            </p>

            <h3 className="text-foreground font-semibold">Accounts and Pro Access</h3>
            <p>
              You are responsible for maintaining the confidentiality of your account and for all activities under your account. Pro access plans cover the selected exam week, semester, or academic session window shown at checkout.
            </p>

            <h3 className="text-foreground font-semibold">Termination</h3>
            <p>
              We may suspend or terminate access if you violate these terms or misuse the Service.
            </p>

            <h3 className="text-foreground font-semibold">Changes</h3>
            <p>
              We may update these terms from time to time. Continued use indicates acceptance of the updated terms.
            </p>

            <h3 className="text-foreground font-semibold">Contact</h3>
            <p>
              For questions, contact:{' '}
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
