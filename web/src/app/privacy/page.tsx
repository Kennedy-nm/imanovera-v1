// 11a privacy page.tsx
import {LegalPage, Section} from '@/components/LegalPage';
import {SITE} from '@/lib/site';

export const metadata = {title: `Privacy Policy · ${SITE.name}`};

export default function Privacy() {
  return (
    <LegalPage title="Privacy Policy">
      <p>
        This explains what personal information {SITE.operator} collects when you use {SITE.domain}, why, and what your
        choices are. We aim to follow the Data Protection Act, 2019 of {SITE.country} and good practice elsewhere.
      </p>

      <Section title="1. What we collect">
        <ul className="list-disc space-y-1 pl-6">
          <li>
            <strong>Account:</strong> your email address and a password (stored in scrambled form, never in plain text).
          </li>
          <li>
            <strong>What you make:</strong> the ideas and text you type, photos you upload, characters, pictures, voices,
            scripts and videos you create.
          </li>
          <li>
            <strong>Payments:</strong> which plan or pack you bought, the amount, and a reference from Paystack. Your card
            details go to Paystack directly and are never stored by us.
          </li>
          <li>
            <strong>Technical information:</strong> basic logs such as time of requests and error messages, to keep the
            Service working and secure.
          </li>
        </ul>
      </Section>

      <Section title="2. Why we use it">
        <p>
          To run your account, create the videos you ask for, take payments, give support, prevent abuse and fraud, and
          improve the Service. We do not sell your personal information. We do not use your content to advertise to you.
        </p>
      </Section>

      <Section title="3. Who else handles it">
        <p>We use trusted companies to run the Service. They only get what they need to do their part:</p>
        <ul className="list-disc space-y-1 pl-6">
          <li>Supabase: database, sign-in and file storage.</li>
          <li>Vercel: hosting of the website.</li>
          <li>Anthropic and OpenAI: the AI that writes plans and scripts, draws pictures and creates voices. What you type, and pictures or photos you use, is sent to them to produce your result.</li>
          <li>Paystack: payments.</li>
          <li>Resend: sending emails such as the confirmation email.</li>
        </ul>
        <p>
          These companies may be in other countries, so your information can be processed outside {SITE.country}. We
          choose providers that protect it, and we may be required to share information when the law demands it.
        </p>
      </Section>

      <Section title="4. Photos of people and children">
        <p>
          Please do not upload photos of other people, and especially of children, unless you have the right and the
          permission to do so. Photos you upload are sent to AI providers to produce your results.
        </p>
      </Section>

      <Section title="5. How long we keep it">
        <p>
          We keep your account and your creations until you delete them or ask us to delete your account. Payment records
          are kept for as long as the law requires for tax and accounting.
        </p>
      </Section>

      <Section title="6. Your rights">
        <p>
          You can ask to see, correct or delete your personal information, or to object to how we use it. Write to{' '}
          {SITE.contactEmail}. You can also complain to the Office of the Data Protection Commissioner in {SITE.country}.
        </p>
      </Section>

      <Section title="7. Cookies">
        <p>
          We use only the cookies needed to keep you signed in. We do not use advertising cookies.
        </p>
      </Section>

      <Section title="8. Children">
        <p>
          The Service is for adults. We do not knowingly allow people under 18 to hold an account on their own. If you
          think a child has signed up, tell us and we will remove the account.
        </p>
      </Section>

      <Section title="9. Changes and contact">
        <p>
          We may update this policy and will post the new date at the top. Questions: {SITE.contactEmail}
        </p>
      </Section>
    </LegalPage>
  );
}
