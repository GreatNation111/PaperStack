import { LegalContact, LegalLink, LegalPage, LegalSection } from '@/app/components/legal/LegalPage';
import { LEGAL_SUPPORT_EMAIL as SUPPORT_EMAIL } from '@/app/components/legal/LegalPage';

export default function PrivacyPolicy() {
  return (
    <LegalPage path="/privacy" title="Privacy Policy">
      <p>
        PaperStack (&quot;we&quot;, &quot;us&quot;) is a study app for adults aged 18 or older, including university and polytechnic students in Nigeria.
        This policy explains what we collect, why we collect it, and the choices you have. It covers the website at
        paperstack.ng, the installed web app, and the Android and iOS apps when those are available.
      </p>
      <p>
        PaperStack is operated in Nigeria by an individual trading as PaperStack, who is responsible for the personal data processed. This notice is designed around the Nigeria Data Protection Act 2023 (NDPA). Contact the PaperStack team below with privacy questions.
      </p>

      <LegalSection title="Information we collect">
        <p>We collect only what the product needs.</p>
        <ul className="list-disc ml-5 space-y-1">
          <li>
            <span className="text-foreground font-medium">Account.</span> Your name, email, and the sign-in method you choose.
            If you use a password, Firebase Authentication stores it. We never see the password itself. You can sign in with email and password or Google. Google provides the identity details needed for sign-in. Apple sign-in is not currently enabled.
          </li>
          <li>
            <span className="text-foreground font-medium">Age eligibility.</span> We ask you to confirm that you are at least 18. We retain the eligibility result, confirmation method, policy version, time recorded and limited request counters to enforce the requirement and prevent abuse. We do not request or store your date of birth in the current confirmation flow. An earlier version transiently screened self-reported dates of birth; those dates were not stored. A short-lived confirmation may remain on your device until account verification finishes. This is self-attestation, not independent identity or age verification.
          </li>
          <li>
            <span className="text-foreground font-medium">Study profile.</span> Department or school, level, programme, and option,
            so papers, timetables, and reminders match your courses.
          </li>
          <li>
            <span className="text-foreground font-medium">Profile photo.</span> Only if you add one.
          </li>
          <li>
            <span className="text-foreground font-medium">Study activity.</span> Bookmarks, papers you save or download, recent courses,
            semester results you choose to save, calculator drafts on your device, and personal timetable events.
          </li>
          <li>
            <span className="text-foreground font-medium">Exam dates.</span> The timetable for your department and level, and the
            reminders we send from it. The timetable itself is shared study information, not a private record about you.
          </li>
          <li>
            <span className="text-foreground font-medium">Payments.</span> The plan you buy, the amount, the Paystack reference,
            whether Pro is active, and when it ends. If you turn on auto-renew, we keep a Paystack token plus the last four
            digits and bank name of the card. We never store the full card number or the CVV. Native store purchases are not currently enabled. If they are introduced, the app store and RevenueCat may process product identifiers, purchase events, entitlement status and your app account identifier to verify and restore access.
          </li>
          <li>
            <span className="text-foreground font-medium">Push tokens.</span> A Firebase Cloud Messaging token if you allow notifications,
            so exam reminders and study notices can reach this device.
          </li>
          <li>
            <span className="text-foreground font-medium">Stacky.</span> Questions you ask, answers, photos you attach, short notes you
            ask Stacky to remember, and a daily count of questions. To answer well, we also send your department, level, and
            the course on the open paper to our AI service providers. We currently use Google Generative AI (Gemini) for responses. Avoid entering identifying or confidential details.
          </li>
          <li>
            <span className="text-foreground font-medium">Referrals and gifts.</span> Your invite code, whether someone joined from it,
            and, if you send or redeem a gift, the recipient email or Nigerian phone number you provide.
          </li>
          <li>
            <span className="text-foreground font-medium">Reports and support.</span> Bad-scan reports, content-rights concerns,
            Stacky reports, and messages you send us by email or WhatsApp.
          </li>
          <li>
            <span className="text-foreground font-medium">Usage.</span> Firebase Analytics events (for example, that a feature was opened),
            a basic note of whether the app is installed and on which kind of device, and preferences stored on the device itself. When you open or use sharing options for a study recap, we may record feature activity to understand how it is used.
          </li>
        </ul>
        <p>We do not ask for your bank account number, national ID, or matric number to create an account.</p>
      </LegalSection>

      <LegalSection title="Why we use it, and the legal basis">
        <ul className="list-disc ml-5 space-y-1">
          <li>
            <span className="text-foreground font-medium">Contract.</span> To create your account, show papers, save your library,
            run Pro, send exam reminders you turned on, and deliver a gift or referral reward you asked for.
          </li>
          <li>
            <span className="text-foreground font-medium">Consent.</span> Stacky only runs after you agree on that screen. Push
            notifications only run after the device asks and you allow them. You can withdraw either one without closing your account.
          </li>
          <li>
            <span className="text-foreground font-medium">Legitimate interests.</span> To keep the service secure, stop fake referrals
            and gift abuse, fix errors, and understand which study tools are used. We rely on these interests only where they are not outweighed by your rights.
          </li>
          <li>
            <span className="text-foreground font-medium">Legal obligation.</span> To keep payment records we may need for accounting,
            fraud checks, or a dispute.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="Who processes it">
        <p>We do not sell your personal data. Depending on the feature, we use these providers:</p>
        <ul className="list-disc ml-5 space-y-1">
          <li>
            <span className="text-foreground font-medium">Google Firebase.</span> Accounts, the database, file storage for papers
            and photos, analytics, and push notifications.
          </li>
          <li>
            <span className="text-foreground font-medium">Vercel.</span> Hosting for the website and the server functions that
            start payments, send reminders, and run Stacky.
          </li>
          <li>
            <span className="text-foreground font-medium">Support email.</span> ImprovMX receives messages sent to our published support address and forwards them to the operator's managed Gmail inbox. We have enabled minimum delivery logging. Delivery-related technical and sender details may be logged; the provider states its default email log retention is seven days. The email itself is handled and stored in the receiving mailbox according to the applicable provider terms and our support retention policy. These services may process data outside Nigeria.
          </li>
          <li>
            <span className="text-foreground font-medium">Paystack.</span> Card, transfer, and USSD payments, and the token used
            if you turn on auto-renew.
          </li>
          <li><span className="text-foreground font-medium">Apple, Google Play and RevenueCat.</span> Not currently enabled for payments. If native purchases are introduced, these providers will be used for purchase processing, restoration, receipt verification and entitlement management.</li>
          <li>
            <span className="text-foreground font-medium">Google Generative AI (Gemini).</span> Stacky requests may include your prompt, an attachment or paper excerpt, and study context. We use the paid Gemini API. Under its applicable paid-service terms, Google does not use our submitted prompts or results for general product improvement. Google may retain prompts, context and generated results for 55 days for abuse monitoring and required legal disclosures, including review by authorised staff where necessary. Developer logging and optional sharing settings can affect additional storage; we review these settings separately.
          </li>
        </ul>
        <p>
          WhatsApp and email are used when you contact us or choose to share a paper or invite. Joining the contributors group is optional; WhatsApp may show your phone number and profile to other participants. It has its own privacy terms. Do not submit private student records there. We may disclose information when legally required or when necessary and lawful to prevent fraud or protect users.
        </p>
      </LegalSection>

      <LegalSection title="How long we keep it">
        <ul className="list-disc ml-5 space-y-1">
          <li>Account and study data stay while the account is open.</li>
          <li>Stacky chats stay until you delete that chat, or until the account is deleted. Memory notes stay until you remove them in Stacky or the account is deleted.</li>
          <li>Push tokens are used while notifications are enabled and removed or invalidated when no longer needed.</li>
          <li>Scan reports and removal requests stay while we look at them, and as long thereafter as necessary to resolve disputes, prevent abuse or meet legal obligations.</li>
          <li>Payment records are kept for as long as we need them for accounting, fraud checks, and disputes. Applicable accounting and legal obligations determine the retention period.</li>
          <li>
            After deletion we retain a limited security marker linked to your account identifier, to block old sessions and track deletion completion. It is not an active profile.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="Security">
        <p>
          Sign-in, database rules, and encrypted connections (HTTPS) limit who can read your data. Staff access is limited to
          operating the service. Paystack handles card entry. No method of sending data on the internet is perfectly secure,
          so please use a password you do not reuse and log out on shared devices.
        </p>
      </LegalSection>

      <LegalSection title="Your rights">
        <p>Subject to requirements and exceptions under the NDPA, you can ask us to:</p>
        <ul className="list-disc ml-5 space-y-1">
          <li>Access the personal data we hold about you</li>
          <li>Correct data that is wrong (you can also edit your name, department, and level in Profile)</li>
          <li>Delete your account and personal data, in Profile, or by email if you cannot open the app</li>
          <li>Object to a use based on legitimate interests, or ask us to restrict it</li>
          <li>Provide a copy of the data you gave us, in a common format (portability)</li>
          <li>Withdraw consent for Stacky or notifications. Withdrawal does not invalidate previously lawful processing. You may also challenge significant automated decisions affecting you.</li>
        </ul>
        <p>
          Email {SUPPORT_EMAIL} from the address on the account and say what you want. We aim to reply within 30 days.
          You can also complain to the <LegalLink to="https://ndpc.gov.ng/">Nigeria Data Protection Commission</LegalLink>.
        </p>
      </LegalSection>

      <LegalSection title="How to delete your account">
        <p>
          Open Profile, choose Delete account and verify your identity. You can also visit <LegalLink to="https://paperstack.ng/delete-account">our account deletion request page</LegalLink> without the app. Once accepted, your account is closed and cleanup runs; if it cannot complete immediately, the pending request is retried. We remove login, profile, avatars, associated personal activity and study data, subject to the retention exceptions below.
        </p>
        <p>
          If you cannot open the app, email{' '}
          <LegalLink to={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</LegalLink>
          {' '}from the address on the account, with the subject &quot;Delete my account&quot;.
          We aim to finish an email request within 30 days.
        </p>
        <p>
          Lawfully shared academic material may remain where it contains no personal information. Some records may need to be kept for legal, fraud prevention or dispute purposes as described above. Contact us about specific remaining data. If native store subscriptions become available, they must be cancelled separately in the relevant store settings. Web auto-renewal is disabled when deletion is accepted; already initiated payments may still settle.
        </p>
      </LegalSection>

      <LegalSection title="Age eligibility and children">
        <p>
          PaperStack is intended for adults aged 18 or older, not children. Account and study features, including Stacky,
          are restricted unless the adult eligibility confirmation is completed successfully. If you believe a person under 18 has
          provided personal information, contact us so we can investigate and take appropriate action, including removing
          data where required.
        </p>
        <p>
          People who are ineligible or have not confirmed eligibility may still use account deletion, support and applicable
          refund processes. If an age result needs correction, contact us for review.
        </p>
      </LegalSection>

      <LegalSection title="Cookies and storage on your device">
        <p>We do not use advertising cookies. The app stores a few things on your device so it can work:</p>
        <ul className="list-disc ml-5 space-y-1">
          <li>Your sign-in session, kept by Firebase</li>
          <li>A local flag that you are signed in, so the app can open without flashing the marketing page</li>
          <li>Your theme (light or dark)</li>
          <li>An invite code if you opened a referral link</li>
          <li>A calculator draft, and whether you have finished the short tour</li>
          <li>The service worker cache that lets the installed app open offline</li>
        </ul>
        <p>You can clear these in your browser or device settings. Clearing them signs you out and removes on-device drafts.</p>
      </LegalSection>

      <LegalSection title="International transfers">
        <p>
          Firebase, Vercel, Paystack, and our AI service providers may process data outside Nigeria, depending on provider infrastructure and configuration. For international transfers, we must rely on a legally permitted mechanism and applicable safeguards under the NDPA. Contact us for further information about those safeguards.
        </p>
      </LegalSection>

      <LegalSection title="Changes">
        <p>
          If we change this policy, we will update the date at the top. If a change is important, we will try to tell you
          in the app or by email. The new policy applies from that date.
        </p>
      </LegalSection>

      <LegalContact />
      <p className="text-xs">
        Privacy requests go to the same address: {SUPPORT_EMAIL}. Related pages:{' '}
        <LegalLink to="/terms">Terms</LegalLink>,{' '}
        <LegalLink to="/refunds">Refunds</LegalLink>.
      </p>
    </LegalPage>
  );
}
