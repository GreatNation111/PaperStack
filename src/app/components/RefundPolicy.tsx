import {
  LegalContact,
  LegalLink,
  LegalPage,
  LegalSection,
  refundMailto,
} from '@/app/components/legal/LegalPage';
import { LEGAL_SUPPORT_EMAIL as SUPPORT_EMAIL } from '@/app/components/legal/LegalPage';

export default function RefundPolicy() {
  return (
    <LegalPage path="/refunds" title="Refunds">
      <p>
        Pro is optional. The free library stays available either way. This page is the refund policy for payments made
        to PaperStack. It sits alongside the <LegalLink to="/terms">Terms of Use</LegalLink>.
      </p>

      <LegalSection title="When we refund">
        <ul className="list-disc ml-5 space-y-1">
          <li>
            <span className="text-foreground font-medium">A duplicate charge.</span> If the same purchase was taken twice,
            we refund the extra charge.
          </li>
          <li>
            <span className="text-foreground font-medium">Pro never turned on.</span> If Paystack took the money and the
            plan did not activate, tell us. We will activate it or refund you.
          </li>
        </ul>
        <p>
          If your paid service is materially defective or was not delivered as described, you may also be entitled to a remedy under applicable law, including correction or refund. Email <LegalLink to={refundMailto()}>{SUPPORT_EMAIL}</LegalLink> with the email on the account, the plan, and
          the Paystack reference if you have it. Contact us promptly, ideally within 14 days of the charge. This does not limit statutory rights. We aim to acknowledge your message within 7 days.
        </p>
      </LegalSection>

      <LegalSection title="When we do not refund">
        <p>
          Where a plan has been delivered as agreed, we generally do not offer discretionary refunds merely for unused days, a change of mind or changed exam dates. This does not limit any statutory right to cancel or obtain a remedy. Exam Week,
          Semester, and Full Session are time-bound passes, and the length is shown before you pay. Nothing here removes
          a right that Nigerian consumer law gives you and does not allow us to waive.
        </p>
        <p>
          If a payment is reversed or refunded, the associated entitlement may end. Turning off renewal prevents future renewal charges but does not automatically refund prior payments. Approved refunds may take time to reach your account depending on the payment provider and bank.
        </p>
      </LegalSection>

      <LegalSection title="Google Play and the App Store">
        <p>
          Native in-app billing is not currently enabled. If introduced, purchases through Google Play or Apple will be processed by that store rather than Paystack. For Apple purchases request a refund at <LegalLink to="https://reportaproblem.apple.com/">reportaproblem.apple.com</LegalLink>. For Google Play follow the <LegalLink to="https://support.google.com/googleplay/answer/15574897">Google Play refund process</LegalLink> or contact us for help. Eligibility depends on applicable store rules and consumer law. We can assist with purchase verification and access issues. Cancel native subscriptions in the appropriate store settings.
        </p>
      </LegalSection>

      <LegalSection title="Gifts and referrals">
        <p>
          A gift that has not been redeemed can be reviewed under the duplicate-charge and failed-activation rules above.
          A gift that has already been redeemed is treated as active Pro. Referral rewards are free extensions, not
          payments, so there is nothing to refund. We may still revoke a reward that was abused, as the terms describe.
        </p>
      </LegalSection>

      <LegalSection title="Unresolved complaints"><p>You may contact the <LegalLink to="https://fccpc.gov.ng/consumers/complaint-handling/">Federal Competition and Consumer Protection Commission</LegalLink> (FCCPC). Nothing here overrides mandatory consumer protections.</p></LegalSection>
      <LegalContact />
    </LegalPage>
  );
}
