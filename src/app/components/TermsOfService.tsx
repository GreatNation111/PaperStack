import { contentRightsMailto, LegalContact, LegalLink, LegalPage, LegalSection } from '@/app/components/legal/LegalPage';
import { LEGAL_SUPPORT_EMAIL as SUPPORT_EMAIL } from '@/app/components/legal/LegalPage';

export default function TermsOfService() {
  return (
    <LegalPage path="/terms" title="Terms of Use">
      <p>
        These terms are the agreement between you and PaperStack (&quot;we&quot;, &quot;us&quot;) for the study service
        at paperstack.ng, the installed web app, and the Android and iOS apps when those are available. If you do not
        agree, do not create an account or keep using PaperStack.
      </p>

      <LegalSection title="Who we are">
        <p>
          PaperStack is a study tool. We are not a university, a polytechnic, an exam body, or a government agency.
          School and course names appear so you can find the right material. They do not mean the school made, checked,
          or approved anything on PaperStack.
        </p>
      </LegalSection>

      <LegalSection title="Eligibility">
        <p>
          PaperStack is a study service for adults aged 18 or older, including adult students at Nigerian universities
          and polytechnics. You must be at least 18 and able to enter an agreement under applicable law. Under-18 users
          are not eligible to create or use an account; parental permission does not change this requirement.
        </p>
        <p>
          We ask you to explicitly and truthfully confirm that you are 18 or older. If eligibility is unconfirmed or you are under 18,
          account and study features are restricted. You can still read public legal information, contact support, request
          a refund where applicable, or request account deletion. If you entered incorrect details, contact support for review.
          You must give an email address you can actually open.
        </p>
      </LegalSection>

      <LegalSection title="Accounts">
        <p>
          You are responsible for your login and for what happens under it. Tell us if you think someone else is using
          your account. One person per account. Do not share a login to collect referral rewards or to pass a paid plan
          around.
        </p>
        <p>
          Keep your name, department, and level accurate. Those fields decide which papers and exam dates we show you.
          You can correct them in Profile.
        </p>
      </LegalSection>

      <LegalSection title="Acceptable use">
        <p>Use PaperStack for personal study and other lawful purposes. Do not:</p>
        <ul className="list-disc ml-5 space-y-1">
          <li>Upload or send anything unlawful, harmful, or that you do not have the right to share</li>
          <li>Harass anyone, or try to read another student&apos;s account, results, or chats</li>
          <li>Scrape, overload, break, or probe the service, or bypass a usage limit</li>
          <li>Resell access, or pretend a paper or a Stacky answer is an official question or marking scheme</li>
          <li>Create extra accounts to farm invites, gifts, or free Pro time</li>
          <li>Use the service in a live exam or assignment in a way your school forbids</li>
        </ul>
      </LegalSection>

      <LegalSection title="Contributing study materials">
        <p>Contributors help identify and collect past questions, course guides and corrections. At present, PaperStack reviews and uploads material; contributing does not give you publishing or administrative access. Send only material you are authorised to share. Never submit unreleased or confidential exams, another student's personal records or documents obtained without permission.</p>
        <p>You keep any rights you own in your contributions. To the extent you are authorised, you give PaperStack non-exclusive permission to store, organise, reproduce, display and improve readability for lawful educational use. This does not transfer ownership or override third-party rights. We may decline material that cannot lawfully be shared.</p>
      </LegalSection>

      <LegalSection id="content-rights" title="Content rights and concerns">
        <p>PaperStack owns or licenses its original software, branding and content. Rights in third-party study materials remain with their respective rights holders. Completion of an exam does not make the paper public domain. Access is for lawful study, not permission to commercially redistribute third-party material or claim it as your own.</p>
        <p>If you own rights in specific material or represent someone who does, email <LegalLink to={contentRightsMailto()}>{SUPPORT_EMAIL}</LegalLink> with your contact details, the work and its location, why the use is unauthorised, and evidence of authority where appropriate. Ordinary concerns are assessed on their merits. Formal infringement notices under the Copyright Act 2022 must satisfy the applicable requirements, including a signature, identification of the work and material, contact information, a declaration on oath of unauthorised use, and confirmation of accuracy and authority. We act promptly on valid notices, notify the relevant contributor where required, and follow the statutory procedure for counter-notices and restoration. A complaint does not itself determine ownership. Disputes may be referred to the Nigerian Copyright Commission where applicable.</p>
      </LegalSection>

      <LegalSection title="Papers are for study only">
        <p>
          Papers, repeated-question notes, timetables, and grade tools are for personal study and reference. They are
          not an official question paper, a marking scheme, or a promise of what will be set. A scan can be incomplete
          or hard to read. An exam date can change. Always check your course outline and your department&apos;s own
          announcements. Do not hand this material in as your own coursework.
        </p>
      </LegalSection>

      <LegalSection title="No affiliation">
        <p>
          PaperStack is not affiliated with, endorsed by, or officially connected to any university, polytechnic,
          school, lecturer, or exam body. A course code on a page is there so you can recognise your course. It is not
          a statement that the institution supplied the file or supports PaperStack.
        </p>
      </LegalSection>

      <LegalSection title="Stacky">
        <p>
          Stacky is a study assistant subject to age and other eligibility restrictions imposed by the applicable AI provider. It can be wrong, incomplete, or out of date. Check anything important against
          your notes and the paper itself. Stacky is not your lecturer, not an official marking guide, and not
          professional advice. Do not rely on it for a grade. What we send to our AI service providers is described in
          the <LegalLink to="/privacy">Privacy Policy</LegalLink>. You can decline Stacky and still use the rest of PaperStack.
        </p>
      </LegalSection>

      <LegalSection title="Pro plans, payments, and expiry">
        <p>
          Most of the library is free. Pro is optional. Payment is for the additional study features and access described at checkout, not ownership of third-party exam papers. The price and the length you see at checkout are the ones that
          apply to that purchase. Prices are in Naira. Paystack processes the payment on the web.
        </p>
        <ul className="list-disc ml-5 space-y-1">
          <li>
            <span className="text-foreground font-medium">Exam Week</span> is a short fixed pass. It is 7 days unless the plan at checkout says a different number of days.
          </li>
          <li>
            <span className="text-foreground font-medium">Semester</span> stays on until the last exam we have for you this semester. If those dates are not posted yet, it lasts for the fallback number of days shown at checkout.
          </li>
          <li>
            <span className="text-foreground font-medium">Full Session</span> covers both semesters of the academic year in the same way: until the last relevant exam, or the fallback length shown at checkout if the dates are not there yet.
          </li>
        </ul>
        <p>
          A plan is for you. It is not transferable, except a gift you buy for someone else. If a web plan offers auto-renew and you enable it, we
          charge the same plan again when it ends, using the card token Paystack saved. You can turn auto-renew off in
          Profile before the next charge. A later price change applies to future purchases. It does not cut short a plan
          you have already paid for. Access ends when the plan ends, when a payment is reversed, or when we close the
          account under these terms.
        </p>
        <p>
          Refunds are in the <LegalLink to="/refunds">refund policy</LegalLink>. Native store purchases are not currently enabled. If introduced, purchases made inside Google Play or the App Store will follow the applicable store’s payment rules. Check the native plan’s billing period, expiry and renewal terms before paying. Manage store renewals through your Apple or Google account. A fixed pass does not renew unless renewal is expressly offered and selected.
        </p>
      </LegalSection>

      <LegalSection title="Referrals and gifts">
        <p>
          If you invite a new student and they finish setting up their profile, you may receive a short Pro extension.
          The current reward and eligibility are shown in the app. If they later pay for any plan, you may receive another extension. The current offer applies. Each new account can trigger each of those once. You cannot refer yourself.
        </p>
        <p>
          A gift is a plan you pay for and someone else redeems. A gift works once. If you attach an email or phone
          number, only that person can redeem it. You cannot redeem your own gift.
        </p>
        <p>
          We may refuse, reverse, or revoke a referral reward or a gift if we reasonably believe it was abused. That
          includes fake or duplicate accounts, shared logins, and a payment that is later reversed. Unused rewards do
          not have cash value and are not a promise that Pro will stay free.
        </p>
      </LegalSection>

      <LegalSection title="Ending access">
        <p>
          You can stop using PaperStack at any time and ask us to delete your account, as described in the{' '}
          <LegalLink to="/privacy">Privacy Policy</LegalLink>. We may suspend or close an account that breaks these
          terms, misuses payments, or creates a legal risk for other students or for us. If we close an account for
          abuse, unused referral rewards on it can end as well.
        </p>
      </LegalSection>

      <LegalSection title="Service quality and your rights">
        <p>We work to keep PaperStack useful and reliable, but materials, timetables and AI explanations may contain errors or be unavailable. Check exam information with your institution. We do not guarantee particular grades or academic outcomes.</p>
        <p>Nothing in these terms excludes obligations, consumer remedies or liability that applicable law does not permit us to exclude. We assess service failures and complaints under applicable law.</p>
      </LegalSection>

      <LegalSection title="Applicable law and disputes">
        <p>Nigerian law applies, without depriving you of mandatory consumer protections. Contact us first if you have a complaint; you may also approach the competent consumer protection authority or court. This agreement does not require you to waive statutory rights.</p>
      </LegalSection>

      <LegalSection title="Changes">
        <p>
          We may update these terms. The date at the top will change. If a change is important, we will try to tell you
          in the app or by email. If you keep using PaperStack after the new date, the update applies. If you do not
          agree, stop using the service and ask us to delete your account.
        </p>
      </LegalSection>

      <LegalContact />
    </LegalPage>
  );
}
