import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { FirestoreDate } from "@/types/firestore";

/**
 * Merges Tailwind CSS class names cleanly, resolving conflicting utilities.
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/**
 * Formats a numeric amount in Indian Rupees (INR).
 */
export function formatINR(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0);
}

/**
 * Converts a Firestore Timestamp, Date, ISO string, or epoch ms into a JS Date.
 */
export function toJsDate(value: FirestoreDate): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value === "number" || typeof value === "string") {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  if (typeof value === "object" && "toDate" in value && typeof value.toDate === "function") {
    return value.toDate();
  }
  return null;
}

/**
 * Formats a Firestore date into a concise, readable Indian locale timestamp.
 */
export function formatDateTime(value: FirestoreDate): string {
  const date = toJsDate(value);
  if (!date) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}
