"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
} from "firebase/firestore";
import {
  AlertCircle,
  Check,
  Loader2,
  RefreshCw,
  Search,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";
import { getFirebaseClient } from "@/lib/firebase/client";
import type {
  ServiceBooking,
  ServiceBookingStatus,
  ServiceBookingType,
} from "@/types/firestore";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

const BOOKING_TYPES: ServiceBookingType[] = [
  "installation",
  "repair",
  "AMC",
  "filter change",
];

const BOOKING_STATUSES: ServiceBookingStatus[] = [
  "open",
  "assigned",
  "in progress",
  "closed",
];

function getServiceStatusVariant(
  status: ServiceBookingStatus
): "placed" | "confirmed" | "shipped" | "delivered" {
  if (status === "assigned") return "confirmed";
  if (status === "in progress") return "shipped";
  if (status === "closed") return "delivered";
  return "placed";
}

function formatBookingAddress(address: ServiceBooking["address"]): string {
  if (!address) return "—";
  if (typeof address === "string") return address;
  return address.text || "—";
}

/**
 * Real-time Service Desk manager (`/service-desk`) for installation, repair, AMC,
 * and filter-change bookings with technician assignment and status updates.
 */
export function ServiceDeskManager() {
  const [bookings, setBookings] = useState<ServiceBooking[]>([]);
  const [loading, setLoading] = useState<boolean>(() =>
    Boolean(getFirebaseClient())
  );
  const [error, setError] = useState<string | null>(() =>
    getFirebaseClient()
      ? null
      : "Firebase is not configured. Please check .env.local."
  );
  const [retryKey, setRetryKey] = useState(0);

  const [typeFilter, setTypeFilter] = useState<ServiceBookingType | "all">(
    "all"
  );
  const [statusFilter, setStatusFilter] = useState<
    ServiceBookingStatus | "all"
  >("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [techDrafts, setTechDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  useEffect(() => {
    const services = getFirebaseClient();
    if (!services) return;

    const q = query(
      collection(services.db, "serviceBookings"),
      orderBy("createdAt", "desc")
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: ServiceBooking[] = snapshot.docs.map((d) => ({
          ...(d.data() as Omit<ServiceBooking, "id">),
          id: d.id,
        }));
        setBookings(list);
        setLoading(false);
      },
      (err) => {
        console.error("ServiceBookings onSnapshot error:", err);
        setError(err.message || "Failed to load service bookings.");
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [retryKey]);

  const filteredBookings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bookings.filter((b) => {
      if (typeFilter !== "all" && b.type !== typeFilter) return false;
      if (statusFilter !== "all" && b.status !== statusFilter) return false;
      if (!q) return true;
      const addrText = formatBookingAddress(b.address).toLowerCase();
      return (
        b.id.toLowerCase().includes(q) ||
        (b.userId ?? "").toLowerCase().includes(q) ||
        (b.issue ?? "").toLowerCase().includes(q) ||
        (b.assignedTo ?? "").toLowerCase().includes(q) ||
        addrText.includes(q)
      );
    });
  }, [bookings, typeFilter, statusFilter, searchQuery]);

  const handleAssignTechnician = async (booking: ServiceBooking) => {
    const services = getFirebaseClient();
    if (!services) return;

    const assignedTo = (
      techDrafts[booking.id] ??
      booking.assignedTo ??
      ""
    ).trim();

    setSavingId(booking.id);
    try {
      const nextStatus: ServiceBookingStatus =
        assignedTo && booking.status === "open" ? "assigned" : booking.status;

      await updateDoc(doc(services.db, "serviceBookings", booking.id), {
        assignedTo,
        status: nextStatus,
      });
      toast.success(
        assignedTo
          ? `Assigned to ${assignedTo}`
          : "Technician assignment cleared"
      );
    } catch (err) {
      console.error("Failed to assign technician:", err);
      toast.error("Failed to assign technician.");
    } finally {
      setSavingId(null);
    }
  };

  const handleStatusChange = async (
    bookingId: string,
    nextStatus: ServiceBookingStatus
  ) => {
    const services = getFirebaseClient();
    if (!services) return;

    setSavingId(bookingId);
    try {
      await updateDoc(doc(services.db, "serviceBookings", bookingId), {
        status: nextStatus,
      });
      toast.success(`Booking status updated to "${nextStatus}"`);
    } catch (err) {
      console.error("Failed to update booking status:", err);
      toast.error("Failed to update booking status.");
    } finally {
      setSavingId(null);
    }
  };

  return (
    <Card>
      <CardHeader className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Wrench className="h-4 w-4" />
            </div>
            <div>
              <CardTitle>Service Desk</CardTitle>
              <p className="text-xs text-muted-foreground mt-0.5">
                {filteredBookings.length} of {bookings.length} service requests
              </p>
            </div>
          </div>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search issue, technician, address..."
              className="h-9 w-full rounded-lg border border-input bg-background pl-9 pr-3 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>

          <select
            aria-label="Filter by service type"
            value={typeFilter}
            onChange={(e) =>
              setTypeFilter(e.target.value as ServiceBookingType | "all")
            }
            className="h-9 rounded-lg border border-input bg-background px-3 text-sm focus:border-primary focus:outline-none"
          >
            <option value="all">All Service Types</option>
            {BOOKING_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by booking status"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as ServiceBookingStatus | "all")
            }
            className="h-9 rounded-lg border border-input bg-background px-3 text-sm focus:border-primary focus:outline-none"
          >
            <option value="all">All Statuses</option>
            {BOOKING_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </CardHeader>

      <CardContent className="p-0">
        {loading ? (
          <div className="p-5 space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full rounded-lg" />
            ))}
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center py-14 px-4 text-center space-y-3">
            <AlertCircle className="h-7 w-7 text-destructive" />
            <p className="text-sm font-semibold">{error}</p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setLoading(true);
                setError(null);
                setRetryKey((k) => k + 1);
              }}
              className="gap-1.5"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </Button>
          </div>
        ) : filteredBookings.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 px-4 text-center space-y-2">
            <Wrench className="h-8 w-8 text-muted-foreground/60" />
            <p className="text-sm font-semibold text-foreground">
              No service bookings found
            </p>
            <p className="text-xs text-muted-foreground">
              Service requests from the Flutter app will appear here in real time.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead className="sticky top-0 bg-muted/95 border-y border-border text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="py-3 px-4">Booking</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Schedule</th>
                  <th className="py-3 px-4">Issue &amp; Address</th>
                  <th className="py-3 px-4">Technician</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredBookings.map((booking) => {
                  const techValue =
                    techDrafts[booking.id] ?? booking.assignedTo ?? "";
                  const isSaving = savingId === booking.id;

                  return (
                    <tr
                      key={booking.id}
                      className="hover:bg-muted/40 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <p className="font-mono text-xs font-medium text-foreground">
                          #{booking.id.slice(0, 10)}
                        </p>
                        <p className="text-xs text-muted-foreground truncate max-w-[130px]">
                          {booking.userId}
                        </p>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <Badge variant="teal" className="capitalize">
                          {booking.type}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-xs whitespace-nowrap">
                        <p className="font-medium text-foreground">
                          {booking.date || "—"}
                        </p>
                        <p className="text-muted-foreground">
                          {booking.timeSlot || "—"}
                        </p>
                      </td>
                      <td className="py-3 px-4 max-w-[240px]">
                        <p className="text-xs font-medium text-foreground truncate">
                          {booking.issue || "—"}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">
                          {formatBookingAddress(booking.address)}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={techValue}
                            onChange={(e) =>
                              setTechDrafts((prev) => ({
                                ...prev,
                                [booking.id]: e.target.value,
                              }))
                            }
                            placeholder="Assign technician"
                            className="h-8 w-36 rounded-md border border-input bg-background px-2.5 text-xs focus:border-primary focus:outline-none"
                          />
                          <Button
                            size="icon"
                            variant="outline"
                            className="h-8 w-8 shrink-0"
                            disabled={isSaving}
                            onClick={() => handleAssignTechnician(booking)}
                            title="Save technician"
                          >
                            {isSaving ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Check className="h-3.5 w-3.5" />
                            )}
                          </Button>
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <Badge
                            variant={getServiceStatusVariant(booking.status)}
                          >
                            {booking.status}
                          </Badge>
                          <select
                            aria-label="Update booking status"
                            value={booking.status}
                            disabled={isSaving}
                            onChange={(e) =>
                              handleStatusChange(
                                booking.id,
                                e.target.value as ServiceBookingStatus
                              )
                            }
                            className="h-8 rounded-md border border-input bg-background px-2 text-xs focus:border-primary focus:outline-none"
                          >
                            {BOOKING_STATUSES.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
