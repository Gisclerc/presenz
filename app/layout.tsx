/**
 * Presenz — Root Layout
 * Migration 2026-08-09: Removed ClerkProvider (Better-Auth needs no provider wrapper)
 */
import type { Metadata, Viewport } from "next";
import "./globals.css";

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
    "Get the job. Own the room. Perform under pressure. The performance readiness platform for the generation that has everything to prove.",
  keywords: [
    "interview prep",
    "speech coaching",
    "performance training",
    "AI coaching",
    "Recruitment",
    "Development",
    "Learning",
    "career readiness",
    "college interview",
    "presentation skills",
  ],
  authors: [{ name: "JDV Labs" }],
  creator: "JDV Labs",
  publisher: "Presenz",
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL || "https://presenz.tech"
  ),
  openGraph: {
    type: "website",
    locale: "en_US",
    url: process.env.NEXT_PUBLIC_APP_URL || "https://presenz.tech",
    siteName: "Presenz",
    title: "Presenz — Perform When It Counts",
    description:
      "Get the job. Own the room. Perform under pressure. The performance readiness platform built for the generation that has everything to prove.",
    images: [
      {
        url: "/og-image.png",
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
      "Get the job. Own the room. Perform under pressure.",
    images: ["/og-image.png"],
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
        </head>
      <body className="bg-obsidian text-clean antialiased">
        {children}
      </body>
    </html>
  );
}
