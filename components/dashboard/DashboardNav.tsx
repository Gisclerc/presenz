"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const navItems = [
  { href: "/dashboard", label: "Overview", exact: true },
  { href: "/dashboard/landit", label: "Recruitment", color: "#1A6EFF" },
  { href: "/dashboard/orate", label: "Development", color: "#C8C8C8" },
  { href: "/dashboard/learning", label: "Learning", color: "#22C55E" },
  { href: "/dashboard/profile", label: "My Profile", color: "#F59E0B", exact: true },
  { href: "/dashboard/settings", label: "Settings", color: "#C8C8C8", exact: true },
];

export function DashboardNav() {
  const pathname = usePathname();

  const isActive = (href: string, exact?: boolean) => {
    if (exact) return pathname === href;
    return pathname.startsWith(href);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-11 flex items-center gap-1.5 overflow-x-auto whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {navItems.map((item) => {
        const active = isActive(item.href, item.exact);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`shrink-0 min-h-[36px] inline-flex items-center px-3 py-1.5 rounded-full text-xs font-semibold transition-all duration-200 ${
              active
                ? "bg-signal/10 text-clean"
                : "text-edge/60 hover:text-clean hover:bg-edge/5"
            }`}
            style={active && item.color ? { color: item.color, backgroundColor: `${item.color}15` } : undefined}
          >
            {item.label}
          </Link>
        );
      })}
    </div>
  );
}
