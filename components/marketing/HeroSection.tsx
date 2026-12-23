"use client";

import Link from "next/link";
import { ArrowRight, Video } from "lucide-react";
import { useSession } from "@/lib/auth-client";

export function HeroSection() {
  const { data: session } = useSession();
  const isSignedIn = !!session?.user;
  return (
    <section className="relative min-h-screen flex items-center justify-center overflow-hidden">
      {/* Background */}
      <div className="absolute inset-0 bg-obsidian">
        {/* Hero background image at ~35% opacity */}
        <div
          className="absolute inset-0 bg-center bg-cover bg-no-repeat"
          style={{
            backgroundImage: "url('/images/hero-background.jpg')",
            opacity: 0.50,
          }}
        />
        {/* Dark overlay to keep text readable */}
        <div className="absolute inset-0 bg-obsidian/60" />
        {/* Radial glow from top center */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(26,110,255,0.30)_0%,transparent_65%)]" />
        {/* Subtle secondary glow */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_80%_80%,rgba(13,59,153,0.15)_0%,transparent_60%)]" />
        {/* Bottom fade so image blends into next section */}
        <div className="absolute bottom-0 left-0 right-0 h-48 bg-gradient-to-t from-obsidian to-transparent" />
        {/* Noise grain overlay */}
        <div className="absolute inset-0 opacity-[0.03] bg-[url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIzMDAiIGhlaWdodD0iMzAwIj48ZmlsdGVyIGlkPSJub2lzZSI+PGZlVHVyYnVsZW5jZSB0eXBlPSJmcmFjdGFsTm9pc2UiIGJhc2VGcmVxdWVuY3k9IjAuOSIgbnVtT2N0YXZlcz0iNCIgc3RpdGNoVGlsZXM9InN0aXRjaCIvPjwvZmlsdGVyPjxyZWN0IHdpZHRoPSIxMDAlIiBoZWlnaHQ9IjEwMCUiIGZpbHRlcj0idXJsKCNub2lzZSkiLz48L3N2Zz4=')]" />
      </div>

      {/* Content */}
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center pt-24 pb-16">
        {/* Badge */}
        <div className="inline-flex items-center gap-2 bg-chamber/80 border border-signal/20 rounded-full px-4 py-1.5 mb-8 backdrop-blur-sm">
          <span className="w-1.5 h-1.5 rounded-full bg-signal animate-pulse" />
          <span className="text-xs font-medium text-edge tracking-wide uppercase">
            Performance Readiness Platform
          </span>
        </div>

        {/* Main headline */}
        <h1 className="text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-black text-clean leading-[1.05] tracking-tight">
          Get the job.
          <br />
          <span className="text-signal">Own the room.</span>
          <br />
          Perform under pressure.
        </h1>

        {/* Subheadline */}
        <p className="mt-6 text-lg sm:text-xl text-edge max-w-2xl mx-auto leading-relaxed">
          The performance readiness platform built for the generation that has
          everything to prove. AI-coached. Pressure-tested. Actually works.
        </p>

        {/* CTA buttons */}
        <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
          <Link
            href={isSignedIn ? "/dashboard" : "/sign-up"}
            className="group inline-flex items-center gap-2 bg-signal hover:bg-depth text-white font-semibold text-base px-8 py-4 rounded-full transition-all duration-200 hover:shadow-xl hover:shadow-signal/25 w-full sm:w-auto justify-center"
          >
            {isSignedIn ? "Go to Dashboard" : "Start for Free"}
            <ArrowRight
              size={18}
              className="group-hover:translate-x-1 transition-transform"
            />
          </Link>

          <a
            href="#try-demo"
            className="inline-flex items-center justify-center gap-2 bg-chamber/80 hover:bg-chamber border border-edge/20 hover:border-signal/50 text-clean font-semibold text-base px-7 py-4 rounded-full transition-all duration-200 backdrop-blur-sm w-full sm:w-auto"
          >
            <Video size={18} className="text-signal" aria-hidden="true" />
            Try 30-Sec Intro Demo
          </a>
        </div>

        {/* Micro-copy */}
        <p className="mt-4 text-xs text-edge/50">
          No credit card. No fluff. Just readiness.
        </p>


      </div>

      {/* Bottom gradient fade */}
      <div className="absolute bottom-0 left-0 right-0 h-32 bg-gradient-to-t from-obsidian to-transparent" />
    </section>
  );
}
