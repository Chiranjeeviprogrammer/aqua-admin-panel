"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
} from "firebase/firestore";
import {
  AlertCircle,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  PackageOpen,
  RefreshCw,
  Search,
  ShoppingBag,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { getFirebaseClient } from "@/lib/firebase/client";
import { cn, formatDateTime, formatINR, toJsDate } from "@/lib/utils";
import type { Order, OrderStatus, PaymentStatus } from "@/types/firestore";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { OrderDetailDrawer } from "@/components/orders/OrderDetailDrawer";

const PAGE_SIZE = 15;

type DateRangeFilter = "all" | "today" | "7d" | "30d";
type BulkFilter = "all" | "bulk" | "standard";
type SortField = "createdAt" | "totalAmount";
type SortDirection = "asc" | "desc";

function getPaymentBadgeVariant(
  status: PaymentStatus
): "delivered" | "shipped" | "cancelled" {
  if (status === "paid") return "delivered";
  if (status === "failed") return "cancelled";
  return "shipped";
}

/**
 * Real-time Orders table powered by Firestore `onSnapshot` (`createdAt desc`).
 * Highlights newly arrived orders with a slide-in animation and toast alert.
 */
export function OrdersTable() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [customerNames, setCustomerNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState<boolean>(() =>
    Boolean(getFirebaseClient())
  );
  const [error, setError] = useState<string | null>(() =>
    getFirebaseClient()
      ? null
      : "Firebase is not configured. Please check .env.local."
  );
  const [retryKey, setRetryKey] = useState(0);
  const [highlightedIds, setHighlightedIds] = useState<Set<string>>(new Set());
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);

  // Filters & search
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<OrderStatus | "all">("all");
  const [roleFilter, setRoleFilter] = useState<"all" | "Customer" | "Dealer">(
    "all"
  );
  const [bulkFilter, setBulkFilter] = useState<BulkFilter>("all");
  const [dateFilter, setDateFilter] = useState<DateRangeFilter>("all");

  // Sorting & pagination
  const [sortField, setSortField] = useState<SortField>("createdAt");
  const [sortDir, setSortDir] = useState<SortDirection>("desc");
  const [page, setPage] = useState(1);

  // Track initial snapshot so we don't fire "New order received" on first load
  const initialSnapshotDoneRef = useRef(false);
  const knownOrderIdsRef = useRef<Set<string>>(new Set());
  const requestedUserIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const services = getFirebaseClient();
    if (!services) {
      return;
    }

    initialSnapshotDoneRef.current = false;
    knownOrderIdsRef.current = new Set();

    const ordersQuery = query(
      collection(services.db, "orders"),
      orderBy("createdAt", "desc")
    );

    const unsubscribe = onSnapshot(
      ordersQuery,
      (snapshot) => {
        const nextOrders: Order[] = snapshot.docs.map((docSnap) => {
          const data = docSnap.data() as Omit<Order, "id">;
          return {
            ...data,
            id: docSnap.id,
          };
        });

        // Detect newly added orders only after initial snapshot has settled
        if (!initialSnapshotDoneRef.current) {
          snapshot.docs.forEach((d) => knownOrderIdsRef.current.add(d.id));
          initialSnapshotDoneRef.current = true;
        } else {
          const newlyAddedIds: string[] = [];
          snapshot.docChanges().forEach((change) => {
            if (
              change.type === "added" &&
              !knownOrderIdsRef.current.has(change.doc.id)
            ) {
              knownOrderIdsRef.current.add(change.doc.id);
              newlyAddedIds.push(change.doc.id);
            }
          });

          if (newlyAddedIds.length > 0) {
            setHighlightedIds((prev) => {
              const updated = new Set(prev);
              newlyAddedIds.forEach((id) => updated.add(id));
              return updated;
            });

            toast.success("New order received", {
              description:
                newlyAddedIds.length === 1
                  ? `Order #${newlyAddedIds[0].slice(0, 8)} just arrived.`
                  : `${newlyAddedIds.length} new orders just arrived.`,
            });

            setTimeout(() => {
              setHighlightedIds((prev) => {
                const updated = new Set(prev);
                newlyAddedIds.forEach((id) => updated.delete(id));
                return updated;
              });
            }, 3000);
          }
        }

        // Lazy-load customer display names from `users/{userId}`
        nextOrders.forEach((order) => {
          if (order.userId && !requestedUserIdsRef.current.has(order.userId)) {
            requestedUserIdsRef.current.add(order.userId);
            getDoc(doc(services.db, "users", order.userId))
              .then((userSnap) => {
                if (userSnap.exists()) {
                  const data = userSnap.data() as {
                    name?: string;
                    businessName?: string;
                  };
                  const label =
                    data.businessName || data.name || order.userId;
                  setCustomerNames((prev) => ({
                    ...prev,
                    [order.userId]: label,
                  }));
                }
              })
              .catch(() => {
                // Non-fatal: fallback to userId in table
              });
          }
        });

        setOrders(nextOrders);
        setLoading(false);
      },
      (err) => {
        console.error("Orders onSnapshot error:", err);
        setError(err.message || "Failed to listen to real-time orders.");
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [retryKey]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const now = new Date();
    const startOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    );

    const filtered = orders.filter((order) => {
      if (statusFilter !== "all" && order.status !== statusFilter) {
        return false;
      }
      if (roleFilter !== "all" && order.userRole !== roleFilter) {
        return false;
      }
      if (bulkFilter === "bulk" && !order.isBulk) {
        return false;
      }
      if (bulkFilter === "standard" && order.isBulk) {
        return false;
      }

      if (dateFilter !== "all") {
        const orderDate = toJsDate(order.createdAt);
        if (!orderDate) return false;
        if (dateFilter === "today" && orderDate < startOfToday) return false;
        if (dateFilter === "7d") {
          const cutoff = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
          if (orderDate < cutoff) return false;
        }
        if (dateFilter === "30d") {
          const cutoff = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
          if (orderDate < cutoff) return false;
        }
      }

      if (q) {
        const customerLabel = (
          customerNames[order.userId] ?? order.userId ?? ""
        ).toLowerCase();
        const matchesId = order.id.toLowerCase().includes(q);
        const matchesCustomer = customerLabel.includes(q);
        if (!matchesId && !matchesCustomer) return false;
      }

      return true;
    });

    filtered.sort((a, b) => {
      if (sortField === "totalAmount") {
        return sortDir === "asc"
          ? (a.totalAmount ?? 0) - (b.totalAmount ?? 0)
          : (b.totalAmount ?? 0) - (a.totalAmount ?? 0);
      }
      const dateA = toJsDate(a.createdAt)?.getTime() ?? 0;
      const dateB = toJsDate(b.createdAt)?.getTime() ?? 0;
      return sortDir === "asc" ? dateA - dateB : dateB - dateA;
    });

    return filtered;
  }, [
    orders,
    customerNames,
    searchQuery,
    statusFilter,
    roleFilter,
    bulkFilter,
    dateFilter,
    sortField,
    sortDir,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedOrders = filteredOrders.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const hasActiveFilters =
    searchQuery.trim() !== "" ||
    statusFilter !== "all" ||
    roleFilter !== "all" ||
    bulkFilter !== "all" ||
    dateFilter !== "all";

  const resetFilters = () => {
    setSearchQuery("");
    setStatusFilter("all");
    setRoleFilter("all");
    setBulkFilter("all");
    setDateFilter("all");
    setPage(1);
  };

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDir("desc");
    }
  };

  return (
    <Card>
      <CardHeader className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <ShoppingBag className="h-4 w-4" />
            </div>
            <div>
              <CardTitle className="flex items-center gap-2">
                Live Orders
                <Badge variant="teal" className="gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-teal-600 dark:bg-teal-300 animate-pulse" />
                  Live
                </Badge>
              </CardTitle>
              <p className="text-xs text-muted-foreground mt-0.5">
                {filteredOrders.length} of {orders.length} orders shown
              </p>
            </div>
          </div>

          {hasActiveFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={resetFilters}
              className="gap-1.5 text-muted-foreground"
            >
              <X className="h-3.5 w-3.5" />
              Clear filters
            </Button>
          )}
        </div>

        {/* Search & Filter Bar */}
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search by Order ID or Customer..."
              className="h-9 w-full rounded-lg border border-input bg-background pl-9 pr-3 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>

          <select
            aria-label="Filter by order status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as OrderStatus | "all");
              setPage(1);
            }}
            className="h-9 rounded-lg border border-input bg-background px-3 text-sm focus:border-primary focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="placed">Placed</option>
            <option value="confirmed">Confirmed</option>
            <option value="shipped">Shipped</option>
            <option value="delivered">Delivered</option>
            <option value="cancelled">Cancelled</option>
          </select>

          <select
            aria-label="Filter by user role"
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value as "all" | "Customer" | "Dealer");
              setPage(1);
            }}
            className="h-9 rounded-lg border border-input bg-background px-3 text-sm focus:border-primary focus:outline-none"
          >
            <option value="all">All Roles</option>
            <option value="Customer">Customer</option>
            <option value="Dealer">Dealer</option>
          </select>

          <div className="grid grid-cols-2 gap-2">
            <select
              aria-label="Filter by bulk order"
              value={bulkFilter}
              onChange={(e) => {
                setBulkFilter(e.target.value as BulkFilter);
                setPage(1);
              }}
              className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm focus:border-primary focus:outline-none"
            >
              <option value="all">All Types</option>
              <option value="bulk">Bulk</option>
              <option value="standard">Standard</option>
            </select>

            <select
              aria-label="Filter by date range"
              value={dateFilter}
              onChange={(e) => {
                setDateFilter(e.target.value as DateRangeFilter);
                setPage(1);
              }}
              className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm focus:border-primary focus:outline-none"
            >
              <option value="all">Any Date</option>
              <option value="today">Today</option>
              <option value="7d">Last 7d</option>
              <option value="30d">Last 30d</option>
            </select>
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-0">
        {loading ? (
          <div className="p-5 space-y-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <Skeleton key={idx} className="h-12 w-full rounded-lg" />
            ))}
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center py-14 px-4 text-center space-y-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-400">
              <AlertCircle className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-foreground">
                Failed to load real-time orders
              </p>
              <p className="text-xs text-muted-foreground max-w-md">{error}</p>
            </div>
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
        ) : paginatedOrders.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 px-4 text-center space-y-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <PackageOpen className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-foreground">
                No orders found
              </p>
              <p className="text-xs text-muted-foreground">
                {hasActiveFilters
                  ? "Try clearing or adjusting your search and filter criteria."
                  : "New orders placed from the Flutter app will appear here automatically."}
              </p>
            </div>
            {hasActiveFilters && (
              <Button variant="outline" size="sm" onClick={resetFilters}>
                Reset Filters
              </Button>
            )}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto max-h-[560px]">
              <table className="w-full text-sm text-left border-collapse">
                <thead className="sticky top-0 z-10 bg-muted/95 backdrop-blur-xs border-y border-border text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="py-3 px-4">Order ID</th>
                    <th className="py-3 px-4">Customer</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4 text-center">Items</th>
                    <th className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => toggleSort("totalAmount")}
                        className="inline-flex items-center gap-1 hover:text-foreground cursor-pointer"
                      >
                        Total (₹)
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="py-3 px-4">Payment</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-center">Bulk</th>
                    <th className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => toggleSort("createdAt")}
                        className="inline-flex items-center gap-1 hover:text-foreground cursor-pointer"
                      >
                        Time
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {paginatedOrders.map((order) => {
                    const isHighlighted = highlightedIds.has(order.id);
                    const itemCount = Array.isArray(order.items)
                      ? order.items.reduce(
                          (sum, item) => sum + (item.quantity ?? 1),
                          0
                        )
                      : 0;
                    const customerDisplay =
                      customerNames[order.userId] || order.userId || "—";

                    return (
                      <tr
                        key={order.id}
                        onClick={() => setSelectedOrderId(order.id)}
                        className={cn(
                          "cursor-pointer transition-colors hover:bg-muted/40",
                          isHighlighted && "animate-row-highlight"
                        )}
                      >
                        <td className="py-3 px-4 font-mono text-xs font-medium text-foreground whitespace-nowrap">
                          #{order.id.slice(0, 10)}
                        </td>
                        <td className="py-3 px-4 max-w-[180px] truncate text-foreground">
                          {customerDisplay}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <Badge
                            variant={
                              order.userRole === "Dealer" ? "teal" : "secondary"
                            }
                          >
                            {order.userRole || "Customer"}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-center whitespace-nowrap text-muted-foreground">
                          {itemCount}
                        </td>
                        <td className="py-3 px-4 font-semibold whitespace-nowrap text-foreground">
                          {formatINR(order.totalAmount)}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <Badge
                            variant={getPaymentBadgeVariant(order.paymentStatus)}
                          >
                            {order.paymentStatus || "pending"}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <Badge variant={order.status ?? "placed"}>
                            {order.status || "placed"}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          {order.isBulk ? (
                            <Badge variant="default">Bulk</Badge>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs text-muted-foreground whitespace-nowrap">
                          {formatDateTime(order.createdAt)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-muted-foreground">
              <span>
                Page {safePage} of {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </>
        )}
      </CardContent>

      <OrderDetailDrawer
        order={orders.find((o) => o.id === selectedOrderId) ?? null}
        onClose={() => setSelectedOrderId(null)}
      />
    </Card>
  );
}
