import type { Metadata } from "next";
import Link from "next/link";
import { Nav } from "@/components/layout/Nav";
import { Footer } from "@/components/layout/Footer";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "Presenz Terms of Service — the rules for using the Presenz platform.",
};

export default function TermsPage() {
  return (
    <main className="relative overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(26,110,255,0.45)_0%,transparent_60%)] pointer-events-none" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_100%,rgba(13,59,153,0.25)_0%,transparent_60%)] pointer-events-none" />
      <Nav />
      <div className="relative max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 pt-40 pb-24">
        <h1 className="text-4xl font-black text-clean mb-2">Terms of Service</h1>
        <p className="text-edge text-sm mb-12">
          Effective date: August 1, 2026 · Last updated: December 23, 2026
        </p>

        <div className="space-y-8 text-edge leading-relaxed text-sm">
          <section>
            <h2 className="text-xl font-bold text-clean mb-3">1. Acceptance of Terms</h2>
            <p>
              By accessing or using Presenz (the &ldquo;Service&rdquo;), you agree to be bound
              by these Terms of Service. If you do not agree, do not use the Service.
              These Terms apply to all visitors, users, and others who access the
              Service. Presenz is a product of JDV Labs.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-clean mb-3">2. Eligibility</h2>
            <p>
              You must be at least 13 years of age to use Presenz. If you are under
              18, you represent that you have your parent&apos;s or guardian&apos;s permission
              to use the Service. Users between 13 and 17 must have parental consent
              for account creation.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-clean mb-3">3. Account Registration</h2>
            <p>
              You must provide accurate, current, and complete information during
              registration. You are responsible for maintaining the confidentiality
              of your account credentials. You are responsible for all activities
              that occur under your account.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-clean mb-3">4. Subscription and Payment</h2>
            <p>
              Presenz offers free and paid subscription tiers. Paid subscriptions are
              billed in advance on a monthly or annual basis. All fees are
              non-refundable except as required by law or as explicitly stated in our
              refund policy. You may cancel your subscription at any time; access
              continues through the end of the current billing period.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-clean mb-3">5. Acceptable Use</h2>
            <p>You agree not to:</p>
            <ul className="list-disc pl-5 space-y-2 mt-3">
              <li>Use the Service for any illegal purpose</li>
              <li>Attempt to gain unauthorized access to our systems</li>
              <li>Use automated tools to scrape, crawl, or abuse the Service</li>
              <li>Impersonate another person or entity</li>
              <li>Upload harmful, offensive, or infringing content</li>
              <li>Circumvent any usage limits or restrictions</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-bold text-clean mb-3">6. Intellectual Property</h2>
            <p>
              The Presenz platform, including its content, features, and functionality,
              is owned by JDV Labs and protected by copyright, trademark, and other
              laws. You may not reproduce, distribute, or create derivative works from
              our platform without express written permission.
            </p>
            <p className="mt-3">
              Your session recordings and transcripts remain your property. You grant
              us a limited license to process them for the purpose of delivering the
              Service to you.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-clean mb-3">7. AI-Generated Content</h2>
            <p>
              Presenz uses artificial intelligence to generate coaching feedback,
              interview questions, and scenario content. This content is provided for
              educational purposes only and does not constitute professional career,
              legal, medical, or psychological advice. We do not guarantee the
              accuracy or completeness of AI-generated content.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-clean mb-3">8. Disclaimers</h2>
            <p>
              THE SERVICE IS PROVIDED &ldquo;AS IS&rdquo; WITHOUT WARRANTIES OF ANY KIND. WE DO
              NOT GUARANTEE SPECIFIC OUTCOMES FROM USING PRESENZ, INCLUDING BUT NOT
              LIMITED TO JOB OFFERS, ACADEMIC ADMISSIONS, OR PERFORMANCE IMPROVEMENTS.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-clean mb-3">9. Limitation of Liability</h2>
            <p>
              TO THE MAXIMUM EXTENT PERMITTED BY LAW, JDV LABS SHALL NOT BE LIABLE
              FOR INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES.
              OUR TOTAL LIABILITY SHALL NOT EXCEED THE AMOUNT YOU PAID US IN THE
              TWELVE MONTHS PRECEDING THE CLAIM.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-clean mb-3">10. Termination</h2>
            <p>
              We may suspend or terminate your account for violation of these Terms.
              You may delete your account at any time. Upon termination, your right
              to use the Service ceases immediately.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-clean mb-3">11. Changes to Terms</h2>
            <p>
              We reserve the right to modify these Terms at any time. We will provide
              notice of significant changes. Your continued use of the Service after
              the effective date constitutes acceptance of the updated Terms.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-clean mb-3">12. Governing Law</h2>
            <p>
              These Terms are governed by the laws of the applicable jurisdiction.
              Disputes shall be resolved through binding arbitration, except where
              prohibited by law.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-clean mb-3">13. Contact</h2>
            <p>
              Questions about these Terms? Email us at{" "}
              <a
                href="mailto:support@presenz.tech"
                className="text-signal hover:underline"
              >
                support@presenz.tech
              </a>{" "}
              or submit an inquiry via our{" "}
              <Link
                href="/contact?subject=Terms+of+Service+Inquiry"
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
