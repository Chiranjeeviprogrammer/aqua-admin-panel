"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  Droplets,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  ShoppingBag,
  Store,
  Sun,
  Wrench,
  X,
  AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useTheme } from "@/components/providers";
import {
  firebaseProjectId,
  isFirebaseConfigured,
} from "@/lib/firebase/client";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  liveDot?: boolean;
  description: string;
}

const NAV_ITEMS: NavItem[] = [
  {
    label: "Dashboard",
    href: "/",
    icon: LayoutDashboard,
    description: "Store metrics, revenue overview, and live order feed",
  },
  {
    label: "Orders",
    href: "/orders",
    icon: ShoppingBag,
    liveDot: true,
    description: "Real-time customer & dealer orders synced via Firestore",
  },
  {
    label: "Dealers",
    href: "/dealers",
    icon: Store,
    description: "Review and approve B2B water purifier dealer applications",
  },
  {
    label: "Service Desk",
    href: "/service-desk",
    icon: Wrench,
    description: "Installation, repair, AMC, and filter change requests",
  },
  {
    label: "Products",
    href: "/products",
    icon: Package,
    description: "Manage purifiers, dispensers, pumps, filters, and spares",
  },
  {
    label: "Notifications",
    href: "/notifications",
    icon: Bell,
    description: "Send targeted or broadcast FCM push notifications",
  },
];

interface AdminShellProps {
  children: React.ReactNode;
  adminName?: string;
  adminEmail?: string;
  onLogout?: () => void;
}

/**
 * Primary Admin Panel application shell with responsive sidebar, top header bar,
 * theme switcher, and Firebase environment status indicator.
 */
export function AdminShell({
  children,
  adminName = "Admin Preview",
  adminEmail = "Auth guard activates in Step 2",
  onLogout,
}: AdminShellProps) {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const currentNav =
    NAV_ITEMS.find((item) =>
      item.href === "/" ? pathname === "/" : pathname.startsWith(item.href)
    ) ?? NAV_ITEMS[0];

  const handleLogoutClick = () => {
    if (onLogout) {
      onLogout();
      return;
    }
    toast.info("Firebase Auth guard & Logout will be wired in Step 2.");
  };

  return (
    <div className="min-h-screen flex bg-background text-foreground">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left Sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex flex-col border-r border-border bg-card transition-all duration-200 ease-out lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 shrink-0",
          sidebarCollapsed ? "w-64 lg:w-20" : "w-64",
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        {/* Brand Header */}
        <div
          className={cn(
            "flex h-16 items-center border-b border-border",
            sidebarCollapsed ? "justify-center px-2" : "justify-between px-4"
          )}
        >
          {!sidebarCollapsed && (
            <Link
              href="/"
              className="flex items-center gap-2.5 min-w-0"
              onClick={() => setMobileMenuOpen(false)}
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0288D1] to-[#00897B] text-white shadow-sm">
                <Droplets className="h-5 w-5" />
              </div>
              <div className="truncate">
                <p className="text-sm font-bold tracking-tight text-foreground">
                  AquaPure
                </p>
                <p className="text-[11px] font-medium text-muted-foreground">
                  Admin Panel
                </p>
              </div>
            </Link>
          )}

          <Button
            variant="ghost"
            size="icon"
            className="hidden lg:inline-flex shrink-0"
            onClick={() => setSidebarCollapsed((prev) => !prev)}
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </Button>

          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </Button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-1 p-3 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                title={sidebarCollapsed ? item.label : undefined}
                className={cn(
                  "group flex items-center rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all",
                  sidebarCollapsed ? "justify-center" : "justify-between",
                  isActive
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                <span className="flex items-center gap-3">
                  <Icon
                    className={cn(
                      "h-4 w-4 shrink-0",
                      isActive
                        ? "text-primary-foreground"
                        : "text-muted-foreground group-hover:text-primary"
                    )}
                  />
                  {!sidebarCollapsed && item.label}
                </span>

                {!sidebarCollapsed && item.liveDot && (
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
                      isActive
                        ? "bg-white/20 text-white"
                        : "bg-teal-500/15 text-teal-700 dark:text-teal-300"
                    )}
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-current animate-pulse" />
                    LIVE
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* Firebase Project Connection Footer */}
        {!sidebarCollapsed && (
          <div className="p-3 border-t border-border">
            <div className="rounded-xl bg-muted/70 p-3 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Firebase Project
                </span>
                <Badge
                  variant={isFirebaseConfigured ? "delivered" : "shipped"}
                  className="text-[10px] px-2 py-0"
                >
                  {isFirebaseConfigured ? "Connected" : "Setup Needed"}
                </Badge>
              </div>
              <p className="truncate text-xs font-mono text-foreground">
                {firebaseProjectId}
              </p>
            </div>
          </div>
        )}
      </aside>

      {/* Right Column: Top Bar + Main Content */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* Sticky Top Header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-border bg-card/90 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden shrink-0"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </Button>
            <div className="min-w-0">
              <h1 className="truncate text-base sm:text-lg font-semibold text-foreground">
                {currentNav.label}
              </h1>
              <p className="hidden sm:block truncate text-xs text-muted-foreground">
                {currentNav.description}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <Button
              variant="outline"
              size="icon"
              onClick={toggleTheme}
              aria-label="Toggle dark mode"
              title={
                theme === "light"
                  ? "Switch to Dark Mode"
                  : "Switch to Light Mode"
              }
            >
              {theme === "light" ? (
                <Moon className="h-4 w-4" />
              ) : (
                <Sun className="h-4 w-4" />
              )}
            </Button>

            <div className="hidden md:flex items-center gap-2.5 rounded-xl border border-border bg-muted/40 px-3 py-1.5">
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/15 text-primary">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div className="leading-tight">
                <p className="text-xs font-semibold text-foreground">
                  {adminName}
                </p>
                <p className="text-[11px] text-muted-foreground">{adminEmail}</p>
              </div>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={handleLogoutClick}
              className="gap-1.5 text-muted-foreground hover:text-destructive hover:border-destructive/40"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Logout</span>
            </Button>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          {!isFirebaseConfigured && (
            <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/90 p-4 text-sm text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-200">
              <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold">
                  Firebase Web SDK keys are not filled in <code>.env.local</code> yet
                </p>
                <p className="text-xs opacity-90">
                  Layout &amp; navigation are running safely. Before testing Step 2
                  (Admin Login) and Step 3 (Live Orders), paste your{" "}
                  <code>aqua-purifier-store</code> web config values into{" "}
                  <code>.env.local</code> and restart the dev server.
                </p>
              </div>
            </div>
          )}

          {children}
        </main>
      </div>
    </div>
  );
}
