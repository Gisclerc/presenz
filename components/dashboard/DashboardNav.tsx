"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  MODULE_FOCUS_EVENT,
  persistClientFocusModule,
  type ModuleFocusEventDetail,
  type ModuleId,
} from "@/lib/module-focus";

interface NavItem {
  href: string;
  label: string;
  color?: string;
  exact?: boolean;
  moduleId?: ModuleId;
}

const navItems: NavItem[] = [
  { href: "/dashboard", label: "Overview", exact: true },
  { href: "/dashboard/recruitment", label: "Recruitment", color: "#1A6EFF", moduleId: "recruitment" },
  { href: "/dashboard/development", label: "Development", color: "#C8C8C8", moduleId: "development" },
  { href: "/dashboard/learning", label: "Learning", color: "#22C55E", moduleId: "learning" },
  { href: "/dashboard/profile", label: "My Profile", color: "#F59E0B", exact: true },
  { href: "/dashboard/settings", label: "Settings", color: "#C8C8C8", exact: true },
];

interface DashboardNavProps {
  userId?: string | null;
  initialFocusedModule?: ModuleId | null;
  initialIsAllThree?: boolean;
  isAdmin?: boolean;
}

export function DashboardNav({
  userId = null,
  initialFocusedModule = null,
  initialIsAllThree = false,
  isAdmin = false,
}: DashboardNavProps) {
  const pathname = usePathname();
  const [focusedModule, setFocusedModule] = useState<ModuleId | null>(
    initialFocusedModule
  );
  const canPickStartFromNav = initialIsAllThree || focusedModule === null;

  useEffect(() => {
    setFocusedModule(initialFocusedModule);
  }, [initialFocusedModule]);

  useEffect(() => {
    if (!userId) return;
    const handleFocusEvent = (event: Event) => {
      const customEvent = event as CustomEvent<ModuleFocusEventDetail>;
      if (customEvent.detail?.userId === userId) {
        setFocusedModule(customEvent.detail.moduleId);
      }
    };
    window.addEventListener(MODULE_FOCUS_EVENT, handleFocusEvent);
    return () =>
      window.removeEventListener(MODULE_FOCUS_EVENT, handleFocusEvent);
  }, [userId]);

  const isActive = (href: string, exact?: boolean) => {
    if (exact) return pathname === href;
    return pathname.startsWith(href);
  };

  const visibleNavItems: NavItem[] = isAdmin
    ? [
        ...navItems,
        {
          href: "/dashboard/admin",
          label: "Admin",
          color: "#F59E0B",
        },
      ]
    : navItems;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-12 flex items-center gap-1.5 overflow-x-auto whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {visibleNavItems.map((item) => {
        const isDimmed =
          Boolean(item.moduleId) &&
          focusedModule !== null &&
          item.moduleId !== focusedModule;

        if (isDimmed) {
          return (
            <span
              key={item.href}
              aria-disabled="true"
              data-nav-module={item.moduleId}
              data-nav-state="disabled"
              title={`Switch focus on Overview to open ${item.label}`}
              className="shrink-0 min-h-[36px] inline-flex items-center px-3 py-1.5 rounded-full text-xs font-semibold text-edge/25 opacity-40 cursor-not-allowed select-none"
            >
              {item.label}
            </span>
          );
        }

        const active = isActive(item.href, item.exact);
        return (
          <Link
            key={item.href}
            href={item.href}
            data-nav-module={item.moduleId}
            data-nav-state={
              item.moduleId && focusedModule === item.moduleId
                ? "focused"
                : "enabled"
            }
            onClick={() => {
              if (
                item.moduleId &&
                canPickStartFromNav &&
                focusedModule === null &&
                userId
              ) {
                setFocusedModule(item.moduleId);
                persistClientFocusModule(userId, item.moduleId);
              }
            }}
            className={`shrink-0 min-h-[44px] sm:min-h-[36px] inline-flex items-center px-3 py-1.5 rounded-full text-xs font-semibold transition-all duration-200 ${
              active
                ? "bg-signal/10 text-clean"
                : "text-edge/60 hover:text-clean hover:bg-edge/5"
            }`}
            style={
              active && item.color
                ? { color: item.color, backgroundColor: `${item.color}15` }
                : undefined
            }
          >
            {item.label}
          </Link>
        );
      })}
    </div>
  );
}
