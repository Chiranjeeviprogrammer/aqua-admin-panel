"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { toast } from "sonner";
import { getFirebaseClient } from "@/lib/firebase/client";
import type { AppUser } from "@/types/firestore";

interface AuthContextValue {
  adminUser: AppUser | null;
  loading: boolean;
  error: string | null;
  signIn: (email: string, password: string) => Promise<boolean>;
  logout: () => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextValue>({
  adminUser: null,
  loading: true,
  error: null,
  signIn: async () => false,
  logout: async () => {},
  clearError: () => {},
});

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}

/**
 * Provides Firebase Authentication state and enforces `role === "Admin"`
 * against the Firestore `users/{uid}` document.
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [adminUser, setAdminUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState<boolean>(() => Boolean(getFirebaseClient()));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const services = getFirebaseClient();
    if (!services) {
      return;
    }

    const unsubscribe = onAuthStateChanged(
      services.auth,
      async (firebaseUser: User | null) => {
        if (!firebaseUser) {
          setAdminUser(null);
          setLoading(false);
          return;
        }

        try {
          const userRef = doc(services.db, "users", firebaseUser.uid);
          const userSnap = await getDoc(userRef);

          if (!userSnap.exists()) {
            await signOut(services.auth);
            setAdminUser(null);
            setError("Access denied: User profile not found in Firestore.");
            toast.error("Access denied: User profile not found.");
            setLoading(false);
            return;
          }

          const userData = userSnap.data() as Partial<AppUser>;
          if (userData.role !== "Admin") {
            await signOut(services.auth);
            setAdminUser(null);
            setError(
              "Access denied: Only accounts with role 'Admin' can access this panel."
            );
            toast.error("Access denied: Admin role required.");
            setLoading(false);
            return;
          }

          setAdminUser({
            uid: firebaseUser.uid,
            name: userData.name ?? firebaseUser.displayName ?? "Admin",
            email: userData.email ?? firebaseUser.email ?? "",
            phone: userData.phone ?? "",
            role: "Admin",
            dealerStatus: userData.dealerStatus,
            businessName: userData.businessName,
            gst: userData.gst,
            addresses: userData.addresses,
            fcmToken: userData.fcmToken,
            referralCode: userData.referralCode,
            referredBy: userData.referredBy,
            createdAt: userData.createdAt ?? null,
          });
          setError(null);
        } catch (err) {
          console.error("Failed to verify admin role:", err);
          await signOut(services.auth);
          setAdminUser(null);
          setError("Unable to verify admin permissions. Please try again.");
        } finally {
          setLoading(false);
        }
      }
    );

    return () => unsubscribe();
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const services = getFirebaseClient();
    if (!services) {
      setError("Firebase is not configured. Check .env.local.");
      return false;
    }

    setError(null);
    setLoading(true);
    try {
      await signInWithEmailAndPassword(services.auth, email.trim(), password);
      return true;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Invalid email or password.";
      setError(message.replace("Firebase: ", ""));
      setLoading(false);
      return false;
    }
  }, []);

  const logout = useCallback(async () => {
    const services = getFirebaseClient();
    if (!services) return;
    await signOut(services.auth);
    setAdminUser(null);
    toast.success("Signed out successfully.");
  }, []);

  const clearError = useCallback(() => setError(null), []);

  return (
    <AuthContext.Provider
      value={{ adminUser, loading, error, signIn, logout, clearError }}
    >
      {children}
    </AuthContext.Provider>
  );
}
