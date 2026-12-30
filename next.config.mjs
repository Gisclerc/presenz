import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Fix: tell Next.js the project root is THIS directory,
  // not the monorepo root where workspace package-lock.json lives.
  outputFileTracingRoot: __dirname,
  // Standalone output for Docker production deployments
  output: "standalone",
  // Strict mode for better dev experience
  reactStrictMode: true,

  // Image optimization
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com", // Google OAuth avatars
      },
      {
        protocol: "https",
        hostname: "avatars.githubusercontent.com", // GitHub avatars (future)
      },
    ],
    formats: ["image/avif", "image/webp"],
  },

  // Logging
  logging: {
    fetches: {
      fullUrl: process.env.NODE_ENV === "development",
    },
  },

  async redirects() {
    return [
      {
        source: "/dashboard/c3st",
        destination: "/dashboard/learning",
        permanent: true,
      },
      {
        source: "/dashboard/c3st/:path*",
        destination: "/dashboard/learning/:path*",
        permanent: true,
      },
      {
        source: "/products/c3st",
        destination: "/products/learning",
        permanent: true,
      },
      {
        source: "/dashboard/landit",
        destination: "/dashboard/recruitment",
        permanent: true,
      },
      {
        source: "/dashboard/landit/:path*",
        destination: "/dashboard/recruitment/:path*",
        permanent: true,
      },
      {
        source: "/dashboard/orate",
        destination: "/dashboard/development",
        permanent: true,
      },
      {
        source: "/dashboard/orate/:path*",
        destination: "/dashboard/development/:path*",
        permanent: true,
      },
      {
        source: "/products/landit",
        destination: "/products/recruitment",
        permanent: true,
      },
      {
        source: "/products/orate",
        destination: "/products/development",
        permanent: true,
      },
    ];
  },

  async headers() {
    return [
      {
        // Security headers for all routes
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-XSS-Protection", value: "1; mode=block" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
