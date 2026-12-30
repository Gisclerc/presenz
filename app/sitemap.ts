import type { MetadataRoute } from "next";

const BASE_URL = "https://presenz.tech";

const PUBLIC_ROUTES: Array<{
  path: string;
  changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
  priority: number;
}> = [
  { path: "/", changeFrequency: "weekly", priority: 1.0 },
  { path: "/platform", changeFrequency: "weekly", priority: 0.9 },
  { path: "/how-it-works", changeFrequency: "monthly", priority: 0.85 },
  { path: "/pricing", changeFrequency: "weekly", priority: 0.9 },
  { path: "/products/recruitment", changeFrequency: "weekly", priority: 0.85 },
  { path: "/products/development", changeFrequency: "weekly", priority: 0.85 },
  { path: "/products/learning", changeFrequency: "weekly", priority: 0.85 },
  { path: "/institutions", changeFrequency: "weekly", priority: 0.9 },
  { path: "/faq", changeFrequency: "weekly", priority: 0.8 },
  { path: "/security", changeFrequency: "monthly", priority: 0.75 },
  { path: "/about", changeFrequency: "monthly", priority: 0.75 },
  { path: "/contact", changeFrequency: "monthly", priority: 0.7 },
  { path: "/privacy", changeFrequency: "yearly", priority: 0.4 },
  { path: "/terms", changeFrequency: "yearly", priority: 0.4 },
];

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date("2026-12-23T00:00:00.000Z");

  return PUBLIC_ROUTES.map((route) => ({
    url: route.path === "/" ? BASE_URL : `${BASE_URL}${route.path}`,
    lastModified,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));
}
