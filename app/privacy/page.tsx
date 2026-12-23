import type { Metadata } from "next";
import Link from "next/link";
import { Nav } from "@/components/layout/Nav";
import { Footer } from "@/components/layout/Footer";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "Presenz Privacy Policy — how we collect, use, and protect your data.",
};

export default function PrivacyPage() {
  return (
    <main className="relative overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(26,110,255,0.45)_0%,transparent_60%)] pointer-events-none" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_100%,rgba(13,59,153,0.25)_0%,transparent_60%)] pointer-events-none" />
      <Nav />
      <div className="relative max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 pt-40 pb-24">
        <h1 className="text-4xl font-black text-clean mb-2">Privacy Policy</h1>
        <p className="text-edge text-sm mb-12">
          Effective date: August 1, 2026 · Last updated: December 23, 2026
        </p>

        <div className="prose prose-invert prose-sm max-w-none space-y-8 text-edge leading-relaxed">
          <section>
            <h2 className="text-xl font-bold text-clean mb-3">1. Who we are</h2>
            <p>
              Presenz is a product of JDV Labs (&ldquo;we,&rdquo; &ldquo;us,&rdquo; &ldquo;our&rdquo;). We operate the
              Presenz platform, including Recruitment, Development, and Learning. This Privacy
              Policy explains how we collect, use, disclose, and safeguard your
              information when you use our services.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-clean mb-3">2. Information we collect</h2>
            <p>We collect the following types of information:</p>
            <ul className="list-disc pl-5 space-y-2 mt-3">
              <li>
                <strong className="text-clean">Account information:</strong> Name, email address,
                and salted, hashed password credentials managed through our Better-Auth
                authentication system and stored in encrypted PostgreSQL databases.
              </li>
              <li>
                <strong className="text-clean">Session data:</strong> Audio recordings,
                transcripts, and AI feedback generated during your practice sessions.
              </li>
              <li>
                <strong className="text-clean">Usage data:</strong> Pages visited, features used,
                session frequency, and performance scores.
              </li>
              <li>
                <strong className="text-clean">Payment information:</strong> When paid tiers are
                enabled, billing data is processed and stored by Stripe. We do not store credit
                card numbers.
              </li>
              <li>
                <strong className="text-clean">Device data:</strong> Browser type, operating
                system, IP address, and essential session cookies.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-bold text-clean mb-3">3. How we use your information</h2>
            <p>We use your information to:</p>
            <ul className="list-disc pl-5 space-y-2 mt-3">
              <li>Deliver, secure, and improve the Presenz platform</li>
              <li>Generate AI feedback and coaching reports</li>
              <li>Manage authentication, password resets, and account preferences</li>
              <li>Send essential service notifications (never marketing without consent)</li>
              <li>Comply with legal obligations</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-bold text-clean mb-3">4. Your audio recordings &amp; camera</h2>
            <p>
              Audio recordings you make during Presenz sessions are private, encrypted,
              and used exclusively to generate your personalized feedback. We do not
              sell your audio data, use it to train third-party AI models without your
              consent, or share it with third parties except as required to deliver our
              service (e.g., speech-to-text transcription and coaching evaluation).
            </p>
            <p className="mt-3">
              Optional camera previews used for posture and eye-contact feedback run
              locally in your browser and are not uploaded as stored video files. You
              can reset your training data or permanently delete your account at any
              time from your Dashboard Settings. We retain audio files for a maximum of
              90 days unless you delete them sooner.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-clean mb-3">5. Data sharing</h2>
            <p>We do not sell your personal data. We share data only with:</p>
            <ul className="list-disc pl-5 space-y-2 mt-3">
              <li>
                <strong className="text-clean">Service providers:</strong> Encrypted managed
                PostgreSQL database infrastructure (Neon), transactional email delivery (Resend),
                Stripe (for future paid subscriptions), cloud hosting infrastructure, and AI
                coaching analysis providers strictly bound to processing your request.
              </li>
              <li>
                <strong className="text-clean">Legal requirements:</strong> When required by law
                or to protect our rights and users&apos; safety.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-bold text-clean mb-3">6. Users under 18</h2>
            <p>
              Presenz is designed for users 16 and older. We do not knowingly collect
              personal information from children under 13. If you are a parent or
              guardian and believe your child has provided us with personal information,
              please contact us at{" "}
              <a
                href="mailto:support@presenz.tech"
                className="text-signal hover:underline"
              >
                support@presenz.tech
              </a>{" "}
              or via our{" "}
              <Link
                href="/contact?subject=Privacy+Inquiry"
                className="text-signal hover:underline"
              >
                Contact page
              </Link>
              .
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-clean mb-3">7. Your rights</h2>
            <p>
              Depending on your location, you may have rights to access, correct,
              delete, or port your personal data. You can reset your profile data or
              permanently delete your account directly in Settings, or submit a request
              via{" "}
              <Link
                href="/contact?subject=Privacy+Inquiry"
                className="text-signal hover:underline"
              >
                our Contact form
              </Link>{" "}
              or{" "}
              <a
                href="mailto:support@presenz.tech"
                className="text-signal hover:underline"
              >
                support@presenz.tech
              </a>
              . We will respond within 30 days.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-clean mb-3">8. Security</h2>
            <p>
              We protect your account and training records using HTTPS/TLS encryption
              in transit, encrypted PostgreSQL storage, salted password hashing, and
              signed Better-Auth session tokens. Read our full{" "}
              <Link href="/security" className="text-signal hover:underline">
                Security &amp; Privacy Architecture
              </Link>{" "}
              overview for details. No system is 100% secure — if you believe your
              account or data has been compromised, contact us immediately at{" "}
              <a
                href="mailto:support@presenz.tech"
                className="text-signal hover:underline"
              >
                support@presenz.tech
              </a>{" "}
              or through{" "}
              <Link
                href="/contact?subject=Security+Inquiry"
                className="text-signal hover:underline"
              >
                our Security contact form
              </Link>
              .
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-clean mb-3">9. Changes to this policy</h2>
            <p>
              We may update this policy from time to time. We will notify you of
              significant changes by email or by posting a notice on our platform.
              Continued use after the effective date constitutes acceptance.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-clean mb-3">10. Contact us</h2>
            <p>
              Questions about this policy? Email us at{" "}
              <a
                href="mailto:support@presenz.tech"
                className="text-signal hover:underline"
              >
                support@presenz.tech
              </a>{" "}
              or send a message on our{" "}
              <Link
                href="/contact?subject=Privacy+Inquiry"
                className="text-signal hover:underline"
              >
                Contact page
              </Link>
              .
            </p>
          </section>
        </div>
      </div>
      <Footer />
    </main>
  );
}
