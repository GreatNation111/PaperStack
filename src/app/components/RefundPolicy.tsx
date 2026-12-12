import {
  LegalContact,
  LegalLink,
  LegalPage,
  LegalSection,
  refundMailto,
} from '@/app/components/legal/LegalPage';
import { SUPPORT_EMAIL } from '@/lib/siteConfig';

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
          Email <LegalLink to={refundMailto()}>{SUPPORT_EMAIL}</LegalLink> with the email on the account, the plan, and
          the Paystack reference if you have it. Do this within 14 days of the charge. We aim to reply within 7 days.
        </p>
      </LegalSection>

      <LegalSection title="When we do not refund">
        <p>
          Once Pro is active, we do not refund unused days, a change of mind, or a shift in your exam dates. Exam Week,
          Semester, and Full Session are time-bound passes, and the length is shown before you pay. Nothing here removes
          a right that Nigerian consumer law gives you and does not allow us to waive.
        </p>
        <p>
          If your bank or Paystack reverses a payment, we may turn that Pro access off.
        </p>
      </LegalSection>

      <LegalSection title="Google Play and the App Store">
        <p>
          If you buy Pro inside the Android or iOS app, that purchase is made with Google Play or Apple, not with
          Paystack. Refunds for those purchases follow Google Play&apos;s or Apple&apos;s own rules. Request the refund
          from the store. We cannot issue that refund ourselves, and we cannot override the store&apos;s decision.
        </p>
      </LegalSection>

      <LegalSection title="Gifts and referrals">
        <p>
          A gift that has not been redeemed can be reviewed under the duplicate-charge and failed-activation rules above.
          A gift that has already been redeemed is treated as active Pro. Referral rewards are free extensions, not
          payments, so there is nothing to refund. We may still revoke a reward that was abused, as the terms describe.
        </p>
      </LegalSection>

      <LegalContact />
    </LegalPage>
  );
}
