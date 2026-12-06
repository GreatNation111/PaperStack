import {
  LegalContact,
  LegalLink,
  LegalPage,
  LegalSection,
  copyrightMailto,
} from '@/app/components/legal/LegalPage';
import { SUPPORT_EMAIL } from '@/lib/siteConfig';

export default function CopyrightPolicy() {
  return (
    <LegalPage path="/copyright" title="Copyright and takedown">
      <p>
        Past questions on PaperStack are there so students can revise. Many of them come from students and contributors.
        If you are a school, a lecturer, an exam body, or another rights holder, and a paper should not be on PaperStack,
        ask us to take it down. We would rather remove it quickly than argue.
      </p>

      <LegalSection title="How to ask">
        <p>
          Email <LegalLink to={copyrightMailto()}>{SUPPORT_EMAIL}</LegalLink> with the subject
          &quot;Copyright removal request&quot;. If you have a PaperStack account, you can also open the paper and tap
          <span className="text-foreground font-medium"> Request removal</span>. That uses the same report tray as a bad
          scan, with the reason &quot;Copyright / removal request&quot;. An email is better if you need to attach proof
          of who you are.
        </p>
      </LegalSection>

      <LegalSection title="What to include">
        <ul className="list-disc ml-5 space-y-1">
          <li>Your name, and an email we can reply to</li>
          <li>The school, department, or organisation you represent, if you are writing for one</li>
          <li>The paper: course code, year, and the link, or enough detail for us to find that file and not a different one</li>
          <li>What you want removed: the whole paper, or a part of it</li>
          <li>A short statement that you are the rights holder, or that you are allowed to act for them</li>
          <li>This sentence: &quot;I have a good-faith belief that this material is not authorised to be on PaperStack.&quot;</li>
        </ul>
        <p>You do not need a lawyer to send this. A clear email is enough to start.</p>
      </LegalSection>

      <LegalSection title="What we do, and how fast">
        <p>
          We aim to reply within 72 hours, and sooner when we can. If the request has enough detail to identify the
          paper, we may remove it or hide it while we look. We may ask a follow-up question if we cannot tell which
          file you mean, or who holds the rights. Taking something down is not a court finding. It is how we limit harm
          while the question is open.
        </p>
      </LegalSection>

      <LegalSection title="Counter-notice">
        <p>
          If you sent the material and you believe we removed it by mistake, email us within 14 days. Include your name,
          the paper, why you have the right to share it for study, and a statement that your email is accurate. We will
          read it and may put the material back if the claim does not hold. We may share your counter-notice with the
          person who asked for the removal, so they can respond.
        </p>
      </LegalSection>

      <LegalSection title="Repeat problems">
        <p>
          If the same person repeatedly sends material they do not have the right to share, we may close their account
          and refuse further papers from them. One honest mistake is not a ban. Ignoring a takedown and sending the
          same file again is.
        </p>
      </LegalSection>

      <LegalSection title="Study use is not a transfer of rights">
        <p>
          A paper on PaperStack is for personal study and reference. That does not transfer the rights in the questions
          to us or to the student reading them. See the <LegalLink to="/terms">Terms of Use</LegalLink> for how uploads
          and contributor submissions are licensed to us for hosting and display.
        </p>
      </LegalSection>

      <LegalContact />
    </LegalPage>
  );
}
