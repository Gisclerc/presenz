import Link from "next/link";
import { ArrowRight } from "lucide-react";

export function CTABanner() {
  return (
    <section className="py-24 relative overflow-hidden">
      {/* Background */}
      <div className="absolute inset-0 bg-obsidian">
        <div
          className="absolute inset-0 bg-center bg-cover bg-no-repeat"
          style={{ backgroundImage: "url('/images/hero-background.jpg')", opacity: 0.25 }}
        />
        <div className="absolute inset-0 bg-obsidian/80" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_100%,rgba(26,110,255,0.25)_0%,transparent_70%)]" />
      </div>

      <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
        {/* Pull quote */}
        <blockquote className="text-2xl sm:text-3xl font-bold text-clean/80 italic mb-2">
          &ldquo;Confidence isn&apos;t a gift. It&apos;s a skill.
        </blockquote>
        <blockquote className="text-2xl sm:text-3xl font-bold text-clean italic mb-12">
          We built the gym for it.&rdquo;
        </blockquote>

        <h2 className="text-4xl sm:text-5xl font-black text-clean mb-4">
          Your moment is coming.
          <br />
          <span className="text-signal">Are you ready?</span>
        </h2>

        <p className="text-edge text-lg mb-10">
          Join thousands of ambitious students and grads who train with Presenz.
        </p>

        <Link
          href="/sign-up"
          className="group inline-flex items-center gap-2 bg-signal hover:bg-depth text-white font-bold text-lg px-10 py-5 rounded-full transition-all duration-200 hover:shadow-2xl hover:shadow-signal/30"
        >
          Get Started — It&apos;s Free
          <ArrowRight
            size={20}
            className="group-hover:translate-x-1 transition-transform"
          />
        </Link>

        <p className="mt-4 text-xs text-edge/50">
          No credit card. No fluff. Just readiness.
        </p>
      </div>
    </section>
  );
}
