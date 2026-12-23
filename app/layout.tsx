/**
 * Presenz — Root Layout
 * Better-Auth needs no client provider wrapper.
 */
import type { Metadata, Viewport } from "next";
import { CookieNotice } from "@/components/layout/CookieNotice";
import "./globals.css";

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "https://presenz.tech";

export const viewport: Viewport = {
  themeColor: "#0A0A0A",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  title: {
    default: "Presenz — Perform When It Counts",
    template: "%s | Presenz",
  },
  description:
    "Get the job. Own the room. Perform under pressure. The AI performance readiness platform for Recruitment, Development, and Learning.",
  keywords: [
    "Presenz",
    "interview prep",
    "AI mock interviews",
    "speech coaching",
    "paraverbal coaching",
    "performance readiness platform",
    "Recruitment",
    "Development",
    "Learning",
    "career readiness",
    "university career center",
    "college interview prep",
    "presentation skills",
  ],
  authors: [{ name: "JDV Labs" }],
  creator: "JDV Labs",
  publisher: "Presenz",
  metadataBase: new URL(APP_URL),
  alternates: {
    canonical: "./",
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: APP_URL,
    siteName: "Presenz",
    title: "Presenz — Perform When It Counts",
    description:
      "Get the job. Own the room. Perform under pressure. Train across Recruitment, Development, and Learning during Free Beta.",
    images: [
      {
        url: "/og-image.jpg",
        width: 1200,
        height: 630,
        alt: "Presenz — Perform When It Counts",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Presenz — Perform When It Counts",
    description:
      "Get the job. Own the room. Perform under pressure. Free Beta at presenz.tech.",
    images: ["/og-image.jpg"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
};

const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": "https://presenz.tech/#organization",
      name: "Presenz",
      url: "https://presenz.tech",
      logo: "https://presenz.tech/icon-512.png",
      email: "support@presenz.tech",
      parentOrganization: {
        "@type": "Organization",
        name: "JDV Labs",
      },
    },
    {
      "@type": "SoftwareApplication",
      "@id": "https://presenz.tech/#application",
      name: "Presenz",
      applicationCategory: "EducationalApplication",
      operatingSystem: "Web",
      url: "https://presenz.tech",
      description:
        "AI performance readiness platform unifying Recruitment (mock interviews), Development (voice and paraverbal coaching), and Learning (high-stakes scenario simulations).",
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "USD",
        description: "Free Beta Access",
      },
      publisher: {
        "@id": "https://presenz.tech/#organization",
      },
    },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;900&display=swap"
          rel="stylesheet"
        />
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <link rel="manifest" href="/manifest.json" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        />
      </head>
      <body className="bg-obsidian text-clean antialiased">
        {children}
        <CookieNotice />
      </body>
    </html>
  );
}
