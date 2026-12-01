"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { doc, getDoc, serverTimestamp, updateDoc } from "firebase/firestore";
import {
  CheckCircle2,
  CreditCard,
  Loader2,
  MapPin,
  Package,
  Phone,
  User,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { getFirebaseClient } from "@/lib/firebase/client";
import { cn, formatDateTime, formatINR } from "@/lib/utils";
import type { AppUser, Order, OrderStatus } from "@/types/firestore";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";

const OrderLocationMap = dynamic(
  () =>
    import("@/components/orders/OrderLocationMap").then(
      (mod) => mod.OrderLocationMap
    ),
  {
    ssr: false,
    loading: () => <Skeleton className="h-48 w-full rounded-xl" />,
  }
);

const STATUS_FLOW: OrderStatus[] = [
  "placed",
  "confirmed",
  "shipped",
  "delivered",
];

interface OrderDetailDrawerProps {
  order: Order | null;
  onClose: () => void;
}

/**
 * Slide-over drawer displaying full order details, customer info, item breakdown,
 * OpenStreetMap delivery location, status timeline, and live Firestore status updates.
 */
export function OrderDetailDrawer({ order, onClose }: OrderDetailDrawerProps) {
  const [customer, setCustomer] = useState<AppUser | null>(null);
  const [loadingCustomer, setLoadingCustomer] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState<OrderStatus | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);

  useEffect(() => {
    if (!order?.userId) {
      return;
    }

    const services = getFirebaseClient();
    if (!services) return;

    let active = true;

    getDoc(doc(services.db, "users", order.userId))
      .then((snap) => {
        if (!active) return;
        if (snap.exists()) {
          setCustomer({ uid: snap.id, ...(snap.data() as Omit<AppUser, "uid">) });
        } else {
          setCustomer(null);
        }
      })
      .catch(() => {
        if (active) setCustomer(null);
      })
      .finally(() => {
        if (active) setLoadingCustomer(false);
      });

    return () => {
      active = false;
    };
  }, [order?.id, order?.userId]);

  if (!order) return null;

  const hasValidCoordinates =
    typeof order.address?.lat === "number" &&
    typeof order.address?.lng === "number" &&
    (order.address.lat !== 0 || order.address.lng !== 0);

  const handleStatusUpdate = async (nextStatus: OrderStatus) => {
    if (nextStatus === order.status) return;
    if (nextStatus === "cancelled" && !confirmCancel) {
      setConfirmCancel(true);
      return;
    }

    const services = getFirebaseClient();
    if (!services) {
      toast.error("Firebase is not configured.");
      return;
    }

    setUpdatingStatus(nextStatus);
    try {
      await updateDoc(doc(services.db, "orders", order.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      setConfirmCancel(false);
      toast.success(`Order status updated to "${nextStatus}"`);
    } catch (err) {
      console.error("Failed to update order status:", err);
      toast.error("Failed to update order status. Please retry.");
    } finally {
      setUpdatingStatus(null);
    }
  };

  const currentStepIndex = STATUS_FLOW.indexOf(order.status);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
        onClick={onClose}
      />

      {/* Drawer Panel */}
      <aside className="relative z-10 flex h-full w-full max-w-xl flex-col border-l border-border bg-card shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-foreground font-mono">
                Order #{order.id.slice(0, 12)}
              </h2>
              <Badge variant={order.status}>{order.status}</Badge>
              {order.isBulk && <Badge variant="default">Bulk</Badge>}
            </div>
            <p className="text-xs text-muted-foreground">
              Placed: {formatDateTime(order.createdAt)}
            </p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Close order details"
          >
            <X className="h-5 w-5" />
          </Button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Status Timeline & Controls */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Status Timeline
            </h3>

            {order.status === "cancelled" ? (
              <div className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50/80 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
                <XCircle className="h-5 w-5 shrink-0" />
                <span>This order has been cancelled.</span>
              </div>
            ) : (
              <div className="grid grid-cols-4 gap-2">
                {STATUS_FLOW.map((step, index) => {
                  const isCompleted = currentStepIndex >= index;
                  const isCurrent = order.status === step;
                  return (
                    <div
                      key={step}
                      className={cn(
                        "rounded-lg border p-2 text-center transition-colors",
                        isCompleted
                          ? "border-primary/40 bg-primary/10 text-primary"
                          : "border-border bg-muted/40 text-muted-foreground"
                      )}
                    >
                      <CheckCircle2
                        className={cn(
                          "mx-auto mb-1 h-4 w-4",
                          isCurrent && "animate-pulse"
                        )}
                      />
                      <span className="block text-[11px] font-semibold capitalize">
                        {step}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Quick Status Update Buttons */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {STATUS_FLOW.map((statusOption) => (
                <Button
                  key={statusOption}
                  size="sm"
                  variant={order.status === statusOption ? "default" : "outline"}
                  disabled={
                    updatingStatus !== null || order.status === statusOption
                  }
                  onClick={() => handleStatusUpdate(statusOption)}
                  className="capitalize"
                >
                  {updatingStatus === statusOption && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  {statusOption}
                </Button>
              ))}

              {order.status !== "cancelled" && (
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={updatingStatus !== null}
                  onClick={() => handleStatusUpdate("cancelled")}
                >
                  {updatingStatus === "cancelled" && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  {confirmCancel ? "Confirm Cancel?" : "Cancel Order"}
                </Button>
              )}
            </div>
          </section>

          <Separator />

          {/* Customer Information */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <User className="h-3.5 w-3.5" />
              Customer Details
            </h3>
            {loadingCustomer ? (
              <Skeleton className="h-16 w-full rounded-xl" />
            ) : (
              <div className="rounded-xl border border-border bg-muted/30 p-3.5 text-sm space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-foreground">
                    {customer?.businessName || customer?.name || order.userId}
                  </span>
                  <Badge variant="secondary">
                    {order.userRole || customer?.role || "Customer"}
                  </Badge>
                </div>
                {customer?.phone && (
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Phone className="h-3.5 w-3.5" />
                    {customer.phone}
                  </p>
                )}
                {customer?.email && (
                  <p className="text-xs text-muted-foreground">
                    {customer.email}
                  </p>
                )}
              </div>
            )}
          </section>

          <Separator />

          {/* Order Items */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Package className="h-3.5 w-3.5" />
              Items ({order.items?.length ?? 0})
            </h3>
            <div className="space-y-2.5">
              {(order.items ?? []).map((item, idx) => (
                <div
                  key={`${item.productId}-${idx}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border p-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {item.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        className="h-12 w-12 rounded-lg object-cover border border-border shrink-0 bg-muted"
                      />
                    ) : (
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                        <Package className="h-5 w-5" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">
                        {item.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatINR(item.unitPrice)} × {item.quantity}
                      </p>
                    </div>
                  </div>
                  <p className="text-sm font-semibold text-foreground shrink-0">
                    {formatINR(item.unitPrice * item.quantity)}
                  </p>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between rounded-xl bg-muted/50 px-4 py-3">
              <span className="text-sm font-medium text-muted-foreground">
                Order Total
              </span>
              <span className="text-lg font-bold text-foreground">
                {formatINR(order.totalAmount)}
              </span>
            </div>
          </section>

          <Separator />

          {/* Payment Details */}
          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <CreditCard className="h-3.5 w-3.5" />
              Payment
            </h3>
            <div className="flex items-center justify-between rounded-xl border border-border p-3.5 text-sm">
              <div>
                <p className="text-xs text-muted-foreground">Payment ID</p>
                <p className="font-mono text-xs font-medium text-foreground">
                  {order.paymentId || "—"}
                </p>
              </div>
              <Badge
                variant={
                  order.paymentStatus === "paid"
                    ? "delivered"
                    : order.paymentStatus === "failed"
                    ? "cancelled"
                    : "shipped"
                }
              >
                {order.paymentStatus || "pending"}
              </Badge>
            </div>
          </section>

          <Separator />

          {/* Delivery Address + OpenStreetMap */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5" />
              Delivery Address
            </h3>
            <div className="rounded-xl border border-border p-3.5 text-sm space-y-1">
              {order.address?.label && (
                <Badge variant="secondary" className="mb-1">
                  {order.address.label}
                </Badge>
              )}
              <p className="text-foreground">{order.address?.text || "—"}</p>
              {hasValidCoordinates && (
                <p className="text-xs font-mono text-muted-foreground">
                  {order.address.lat.toFixed(5)}, {order.address.lng.toFixed(5)}
                </p>
              )}
            </div>

            {hasValidCoordinates && (
              <OrderLocationMap
                lat={order.address.lat}
                lng={order.address.lng}
                label={order.address.label}
                addressText={order.address.text}
              />
            )}
          </section>
        </div>
      </aside>
    </div>
  );
}
