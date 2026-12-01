import React from "react";
import { AuthGuard } from "@/components/auth/AuthGuard";

/**
 * Layout group for all authenticated admin pages.
 * Enforces Firebase Auth + Firestore `role === "Admin"` via AuthGuard.
 */
export default function AdminGroupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AuthGuard>{children}</AuthGuard>;
}
