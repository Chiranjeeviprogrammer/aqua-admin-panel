"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  collection,
  doc,
  onSnapshot,
  query,
  updateDoc,
  where,
} from "firebase/firestore";
import {
  AlertCircle,
  Check,
  Loader2,
  RefreshCw,
  Search,
  Store,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { getFirebaseClient } from "@/lib/firebase/client";
import { cn, formatDateTime, toJsDate } from "@/lib/utils";
import type { AppUser, DealerStatus } from "@/types/firestore";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

const TABS: { label: string; value: DealerStatus }[] = [
  { label: "Pending", value: "pending" },
  { label: "Approved", value: "approved" },
  { label: "Rejected", value: "rejected" },
];

function getDealerBadgeVariant(
  status?: DealerStatus
): "shipped" | "delivered" | "cancelled" {
  if (status === "approved") return "delivered";
  if (status === "rejected") return "cancelled";
  return "shipped";
}

interface PendingAction {
  dealer: AppUser;
  nextStatus: "approved" | "rejected";
}

/**
 * Real-time Dealer Approvals manager (`/dealers`) with Pending/Approved/Rejected tabs
 * and confirmation dialog before updating `users/{uid}.dealerStatus`.
 */
export function DealersManager() {
  const [dealers, setDealers] = useState<AppUser[]>([]);
  const [loading, setLoading] = useState<boolean>(() =>
    Boolean(getFirebaseClient())
  );
  const [error, setError] = useState<string | null>(() =>
    getFirebaseClient()
      ? null
      : "Firebase is not configured. Please check .env.local."
  );
  const [retryKey, setRetryKey] = useState(0);

  const [activeTab, setActiveTab] = useState<DealerStatus>("pending");
  const [searchQuery, setSearchQuery] = useState("");
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(
    null
  );
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    const services = getFirebaseClient();
    if (!services) return;

    const dealersQuery = query(
      collection(services.db, "users"),
      where("role", "==", "Dealer")
    );

    const unsubscribe = onSnapshot(
      dealersQuery,
      (snapshot) => {
        const list: AppUser[] = snapshot.docs.map((d) => ({
          ...(d.data() as Omit<AppUser, "uid">),
          uid: d.id,
        }));
        list.sort((a, b) => {
          const tA = toJsDate(a.createdAt)?.getTime() ?? 0;
          const tB = toJsDate(b.createdAt)?.getTime() ?? 0;
          return tB - tA;
        });
        setDealers(list);
        setLoading(false);
      },
      (err) => {
        console.error("Dealers onSnapshot error:", err);
        setError(err.message || "Failed to load dealers.");
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [retryKey]);

  const counts = useMemo(() => {
    const c: Record<DealerStatus, number> = {
      pending: 0,
      approved: 0,
      rejected: 0,
    };
    dealers.forEach((d) => {
      const s: DealerStatus = d.dealerStatus ?? "pending";
      if (s in c) c[s] += 1;
    });
    return c;
  }, [dealers]);

  const filteredDealers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return dealers.filter((d) => {
      const status: DealerStatus = d.dealerStatus ?? "pending";
      if (status !== activeTab) return false;
      if (!q) return true;
      return (
        (d.businessName ?? "").toLowerCase().includes(q) ||
        (d.name ?? "").toLowerCase().includes(q) ||
        (d.email ?? "").toLowerCase().includes(q) ||
        (d.phone ?? "").toLowerCase().includes(q) ||
        (d.gst ?? "").toLowerCase().includes(q)
      );
    });
  }, [dealers, activeTab, searchQuery]);

  const handleConfirmAction = async () => {
    if (!pendingAction) return;
    const services = getFirebaseClient();
    if (!services) {
      toast.error("Firebase is not configured.");
      return;
    }

    setUpdating(true);
    try {
      await updateDoc(doc(services.db, "users", pendingAction.dealer.uid), {
        dealerStatus: pendingAction.nextStatus,
      });
      toast.success(
        `Dealer "${
          pendingAction.dealer.businessName || pendingAction.dealer.name
        }" ${pendingAction.nextStatus}.`
      );
      setPendingAction(null);
    } catch (err) {
      console.error("Failed to update dealerStatus:", err);
      toast.error("Failed to update dealer status. Please retry.");
    } finally {
      setUpdating(false);
    }
  };

  return (
    <>
      <Card>
        <CardHeader className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Store className="h-4 w-4" />
              </div>
              <div>
                <CardTitle>Dealer Applications</CardTitle>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {dealers.length} total registered dealers
                </p>
              </div>
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search business, name, GST..."
                className="h-9 w-full rounded-lg border border-input bg-background pl-9 pr-3 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>
          </div>

          {/* Status Tabs */}
          <div className="flex flex-wrap gap-2 border-b border-border pb-3">
            {TABS.map((tab) => {
              const isActive = activeTab === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => setActiveTab(tab.value)}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors cursor-pointer",
                    isActive
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  <span>{tab.label}</span>
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[11px] font-semibold",
                      isActive
                        ? "bg-white/20 text-white"
                        : "bg-background text-foreground"
                    )}
                  >
                    {counts[tab.value]}
                  </span>
                </button>
              );
            })}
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
          ) : filteredDealers.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 px-4 text-center space-y-2">
              <Store className="h-8 w-8 text-muted-foreground/60" />
              <p className="text-sm font-semibold text-foreground">
                No {activeTab} dealers
              </p>
              <p className="text-xs text-muted-foreground">
                {searchQuery
                  ? "No dealers match your search query."
                  : `Dealers with status "${activeTab}" will appear here.`}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left border-collapse">
                <thead className="sticky top-0 bg-muted/95 border-y border-border text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="py-3 px-4">Business</th>
                    <th className="py-3 px-4">Contact</th>
                    <th className="py-3 px-4">GST</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Joined</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredDealers.map((dealer) => (
                    <tr
                      key={dealer.uid}
                      className="hover:bg-muted/40 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <p className="font-semibold text-foreground">
                          {dealer.businessName || "—"}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {dealer.name}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <p className="text-foreground">{dealer.phone || "—"}</p>
                        <p className="text-muted-foreground">
                          {dealer.email || "—"}
                        </p>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-foreground">
                        {dealer.gst || "—"}
                      </td>
                      <td className="py-3 px-4">
                        <Badge
                          variant={getDealerBadgeVariant(dealer.dealerStatus)}
                        >
                          {dealer.dealerStatus ?? "pending"}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-xs text-muted-foreground whitespace-nowrap">
                        {formatDateTime(dealer.createdAt)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {dealer.dealerStatus !== "approved" && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="gap-1 text-emerald-700 border-emerald-200 hover:bg-emerald-50 dark:text-emerald-300 dark:border-emerald-900 dark:hover:bg-emerald-950/60"
                              onClick={() =>
                                setPendingAction({
                                  dealer,
                                  nextStatus: "approved",
                                })
                              }
                            >
                              <Check className="h-3.5 w-3.5" />
                              Approve
                            </Button>
                          )}
                          {dealer.dealerStatus !== "rejected" && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="gap-1 text-red-600 border-red-200 hover:bg-red-50 dark:text-red-400 dark:border-red-900 dark:hover:bg-red-950/60"
                              onClick={() =>
                                setPendingAction({
                                  dealer,
                                  nextStatus: "rejected",
                                })
                              }
                            >
                              <X className="h-3.5 w-3.5" />
                              Reject
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Confirmation Dialog */}
      {pendingAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4">
          <Card className="w-full max-w-md shadow-xl">
            <CardHeader>
              <CardTitle className="capitalize">
                {pendingAction.nextStatus === "approved"
                  ? "Approve Dealer?"
                  : "Reject Dealer?"}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Are you sure you want to mark{" "}
                <span className="font-semibold text-foreground">
                  {pendingAction.dealer.businessName ||
                    pendingAction.dealer.name}
                </span>{" "}
                as{" "}
                <span className="font-semibold text-foreground">
                  {pendingAction.nextStatus}
                </span>
                ? This updates Firestore immediately.
              </p>
              <div className="flex justify-end gap-2">
                <Button
                  variant="outline"
                  disabled={updating}
                  onClick={() => setPendingAction(null)}
                >
                  Cancel
                </Button>
                <Button
                  variant={
                    pendingAction.nextStatus === "rejected"
                      ? "destructive"
                      : "default"
                  }
                  disabled={updating}
                  onClick={handleConfirmAction}
                >
                  {updating && <Loader2 className="h-4 w-4 animate-spin" />}
                  Confirm
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </>
  );
}
