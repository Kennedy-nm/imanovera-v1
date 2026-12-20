// 11a terms page.tsx
import {LegalPage, Section} from '@/components/LegalPage';
import {SITE} from '@/lib/site';
import {PACK_VALID_DAYS, TRIAL_CREDITS, TRIAL_DAYS} from '@/lib/pricing';

export const metadata = {title: `Terms of Service · ${SITE.name}`};

export default function Terms() {
  return (
    <LegalPage title="Terms of Service">
      <p>
        These terms are an agreement between you and {SITE.operator} (&quot;we&quot;, &quot;us&quot;) for your use of{' '}
        {SITE.domain} (the &quot;Service&quot;). By creating an account or using the Service you agree to them. If you do not
        agree, please do not use the Service.
      </p>

      <Section title="1. What the Service does">
        <p>
          The Service helps you create videos with AI: it writes plans and scripts, draws pictures and characters, and
          creates voices. We do not guarantee that any result is accurate, suitable for your purpose, or free of
          mistakes. You must review everything before you publish or rely on it.
        </p>
      </Section>

      <Section title="2. Your account">
        <p>
          You must give a real email address and keep your password private. You are responsible for what happens under
          your account. You must be at least 18 years old, or have a parent or guardian who accepts these terms for you.
        </p>
      </Section>

      <Section title="3. Credits, plans and payments">
        <p>
          The Service runs on credits. Each action (writing a plan, drawing a picture, creating a voice and so on) costs a
          number of credits, shown in the app. New accounts receive {TRIAL_CREDITS} free credits that expire after{' '}
          {TRIAL_DAYS} days.
        </p>
        <p>
          Monthly plans renew automatically each month until you cancel. Credits that come with a plan expire at the end
          of that month and do not carry over. Extra credit packs are valid for {PACK_VALID_DAYS} days from purchase.
          Prices are in US dollars. Payments are handled by Paystack, and we never see or store your full card details.
        </p>
        <p>
          You can cancel a plan at any time from the Billing page. It stays active until the end of the period you have
          already paid for, and is not charged again afterwards.
        </p>
        <p>We may change prices and credit amounts. Changes to a plan apply from its next renewal, and we will tell you in advance.</p>
      </Section>

      <Section title="4. Refunds">
        <p>
          If an action fails, the credits for it are returned to your balance automatically. Credits that were used for a
          result that was created are not refundable, because the AI cost is paid to our providers when you use them.
        </p>
        <p>
          If you were charged by mistake (for example twice, or after you cancelled), contact us at {SITE.contactEmail}{' '}
          within 14 days and we will correct it or refund you. Unused credit packs can be refunded within 7 days of
          purchase if none of the credits have been used.
        </p>
      </Section>

      <Section title="5. What you may and may not do">
        <p>You agree not to use the Service to create or share content that:</p>
        <ul className="list-disc space-y-1 pl-6">
          <li>is illegal, hateful, harassing, or sexual in nature, or that shows violence in a way meant to shock;</li>
          <li>puts children at risk or is sexual in any way involving children;</li>
          <li>uses a real person&apos;s face, voice or name to mislead, or pretends to be someone you are not;</li>
          <li>infringes someone else&apos;s copyright, trademark or privacy;</li>
          <li>is meant to deceive people, such as scams, fake reviews or false news.</li>
        </ul>
        <p>
          You also agree not to attack, overload or copy the Service, share your account, or try to get credits in ways
          we did not intend. We may refuse a request, remove content, or suspend an account that breaks these rules.
        </p>
      </Section>

      <Section title="6. Content for children">
        <p>
          You may make stories and lessons for children. You are responsible for following the rules of any website or
          app where you publish them, including rules about content made for children and about AI-generated content.
        </p>
      </Section>

      <Section title="7. Your content and our licence">
        <p>
          You keep ownership of what you put in (text, photos, ideas) and, as between you and us, of the videos you create.
          You give us permission to store, process and send your content to our AI providers only so we can run the
          Service for you. You promise you have the right to use what you upload.
        </p>
        <p>
          AI results may be similar to results created for other people, and the law about who owns AI-made material
          differs between countries. We do not promise that you can claim exclusive rights over a result.
        </p>
      </Section>

      <Section title="8. Music and other built-in material">
        <p>
          Music, voices and other material provided by the Service may be used inside videos you make with it. You may
          not extract and resell them on their own.
        </p>
      </Section>

      <Section title="9. Availability and changes">
        <p>
          The Service is in early development (&quot;beta&quot;). It may be slow, change, or be unavailable at times, and some
          features may be added or removed. We do not promise that it will always work without interruption.
        </p>
      </Section>

      <Section title="10. Our responsibility">
        <p>
          The Service is provided &quot;as is&quot;. To the extent the law allows, we are not responsible for lost profits,
          lost data or indirect damages, and our total responsibility to you for any claim is limited to the amount you
          paid us in the 3 months before the claim. Nothing in these terms limits rights you have under the law that
          cannot be limited.
        </p>
      </Section>

      <Section title="11. Ending your account">
        <p>
          You may stop using the Service at any time and ask us to delete your account. We may suspend or end accounts
          that break these terms. When an account ends, unused credits are lost, except where the law or section 4
          requires a refund.
        </p>
      </Section>

      <Section title="12. Changes to these terms, and the law">
        <p>
          We may update these terms and will post the new date at the top. If you keep using the Service after a change,
          you accept it. These terms are governed by the laws of {SITE.country}.
        </p>
      </Section>

      <Section title="13. Contact">
        <p>Questions about these terms: {SITE.contactEmail}</p>
      </Section>
    </LegalPage>
  );
}
