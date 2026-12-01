"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Droplets } from "lucide-react";
import { useAuth } from "@/components/auth/AuthContext";
import { AdminShell } from "@/components/layout/AdminShell";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Protects all `(admin)` routes. Redirects unauthenticated or non-Admin users
 * to `/login` and passes authenticated admin metadata into `AdminShell`.
 */
export function AuthGuard({ children }: { children: React.ReactNode }) {
  const { adminUser, loading, logout } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !adminUser) {
      router.replace("/login");
    }
  }, [loading, adminUser, router]);

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-background p-6 space-y-4">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0288D1] to-[#00897B] text-white shadow-md animate-pulse">
          <Droplets className="h-6 w-6" />
        </div>
        <div className="space-y-2 w-56">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-3 w-3/4 mx-auto" />
        </div>
        <p className="text-xs text-muted-foreground">
          Verifying Admin session...
        </p>
      </div>
    );
  }

  if (!adminUser) {
    return null;
  }

  return (
    <AdminShell
      adminName={adminUser.name}
      adminEmail={adminUser.email}
      onLogout={logout}
    >
      {children}
    </AdminShell>
  );
}
