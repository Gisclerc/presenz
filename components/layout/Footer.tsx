import Link from "next/link";
import { PrivacyChoicesButton } from "./PrivacyChoicesButton";

const footerLinks = {
  Platform: [
    { href: "/platform", label: "What is Presenz?" },
    { href: "/how-it-works", label: "How It Works" },
    { href: "/pricing", label: "Pricing" },
    { href: "/faq", label: "FAQ" },
  ],
  Apps: [
    { href: "/products/recruitment", label: "Recruitment" },
    { href: "/products/development", label: "Development" },
    { href: "/products/learning", label: "Learning" },
  ],
  Company: [
    { href: "/about", label: "About" },
    { href: "/institutions", label: "For Teams" },
    { href: "/contact", label: "Contact" },
  ],
  Legal: [
    { href: "/privacy", label: "Privacy Policy" },
    { href: "/terms", label: "Terms of Service" },
    { href: "/security", label: "Security" },
  ],
};

export function Footer() {
  return (
    <footer className="bg-obsidian border-t border-edge/10">
      {/* Glow divider */}
      <div className="h-px bg-gradient-to-r from-transparent via-signal/40 to-transparent" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="grid grid-cols-2 md:grid-cols-6 gap-8">
          {/* Brand */}
          <div className="col-span-2 md:col-span-2">
            <Link
              href="/"
              className="inline-block max-w-full text-xl font-black text-clean tracking-tight"
            >
              <img
                src="/logo-white.png"
                alt="Presenz"
                className="h-14 w-auto max-w-full object-contain"
              />
            </Link>
            <p className="text-edge text-sm mt-3 leading-relaxed">
              Perform When It Counts.
            </p>
            <p className="text-edge/60 text-xs mt-4">
              A JDV Labs product.
            </p>
          </div>

          {/* Links */}
          {Object.entries(footerLinks).map(([group, links]) => (
            <div key={group}>
              <h3 className="text-clean text-xs font-semibold uppercase tracking-widest mb-4">
                {group}
              </h3>
              <ul className="flex flex-col gap-3">
                {links.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className="text-edge text-sm hover:text-signal transition-colors"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
                {group === "Legal" && (
                  <li>
                    <PrivacyChoicesButton />
                  </li>
                )}
              </ul>
            </div>
          ))}
        </div>

        {/* Bottom bar */}
        <div className="border-t border-edge/10 mt-12 pt-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-edge/60 text-xs">
            © {new Date().getFullYear()} Presenz by JDV Labs. All rights reserved.
          </p>
          <p className="text-edge/40 text-xs">
            Get the job. Own the room. Perform under pressure.
          </p>
        </div>
      </div>
    </footer>
  );
}
