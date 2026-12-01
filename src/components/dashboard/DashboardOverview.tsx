"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  collection,
  onSnapshot,
  orderBy,
  query,
  where,
} from "firebase/firestore";
import {
  ArrowUpRight,
  CalendarCheck,
  IndianRupee,
  ShoppingBag,
  Store,
  Wrench,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { getFirebaseClient } from "@/lib/firebase/client";
import { formatDateTime, formatINR, toJsDate } from "@/lib/utils";
import type { AppUser, Order, ServiceBooking } from "@/types/firestore";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Live Dashboard Overview (`/`) with 5 KPI stat cards, a 7-day orders & revenue
 * Recharts visualization, and a live recent orders feed.
 */
export function DashboardOverview() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [pendingDealersCount, setPendingDealersCount] = useState(0);
  const [openServicesCount, setOpenServicesCount] = useState(0);
  const [loading, setLoading] = useState<boolean>(() =>
    Boolean(getFirebaseClient())
  );

  useEffect(() => {
    const services = getFirebaseClient();
    if (!services) return;

    const unsubOrders = onSnapshot(
      query(collection(services.db, "orders"), orderBy("createdAt", "desc")),
      (snap) => {
        setOrders(
          snap.docs.map((d) => ({
            ...(d.data() as Omit<Order, "id">),
            id: d.id,
          }))
        );
        setLoading(false);
      }
    );

    const unsubDealers = onSnapshot(
      query(collection(services.db, "users"), where("role", "==", "Dealer")),
      (snap) => {
        const pending = snap.docs.filter(
          (d) => ((d.data() as Partial<AppUser>).dealerStatus ?? "pending") === "pending"
        ).length;
        setPendingDealersCount(pending);
      }
    );

    const unsubServices = onSnapshot(
      collection(services.db, "serviceBookings"),
      (snap) => {
        const openCount = snap.docs.filter(
          (d) => ((d.data() as Partial<ServiceBooking>).status ?? "open") === "open"
        ).length;
        setOpenServicesCount(openCount);
      }
    );

    return () => {
      unsubOrders();
      unsubDealers();
      unsubServices();
    };
  }, []);

  const stats = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    );

    let todayOrders = 0;
    let totalRevenue = 0;

    orders.forEach((order) => {
      const created = toJsDate(order.createdAt);
      if (created && created >= startOfToday) {
        todayOrders += 1;
      }
      if (order.status !== "cancelled") {
        totalRevenue += Number(order.totalAmount ?? 0);
      }
    });

    return {
      totalOrders: orders.length,
      todayOrders,
      totalRevenue,
    };
  }, [orders]);

  const chartData = useMemo(() => {
    const days: { key: string; label: string; orders: number; revenue: number }[] =
      [];
    const now = new Date();

    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      const label = new Intl.DateTimeFormat("en-IN", {
        day: "2-digit",
        month: "short",
      }).format(d);
      days.push({ key, label, orders: 0, revenue: 0 });
    }

    const dayMap = new Map(days.map((d) => [d.key, d]));

    orders.forEach((order) => {
      const created = toJsDate(order.createdAt);
      if (!created) return;
      const key = `${created.getFullYear()}-${created.getMonth()}-${created.getDate()}`;
      const bucket = dayMap.get(key);
      if (bucket) {
        bucket.orders += 1;
        if (order.status !== "cancelled") {
          bucket.revenue += Number(order.totalAmount ?? 0);
        }
      }
    });

    return days;
  }, [orders]);

  const recentOrders = useMemo(() => orders.slice(0, 5), [orders]);

  const statCards = [
    {
      label: "Total Orders",
      value: stats.totalOrders.toString(),
      icon: ShoppingBag,
      tone: "text-primary bg-primary/10",
    },
    {
      label: "Today's Orders",
      value: stats.todayOrders.toString(),
      icon: CalendarCheck,
      tone: "text-indigo-600 bg-indigo-500/10 dark:text-indigo-400",
    },
    {
      label: "Pending Dealers",
      value: pendingDealersCount.toString(),
      icon: Store,
      tone: "text-amber-600 bg-amber-500/10 dark:text-amber-400",
    },
    {
      label: "Open Service Requests",
      value: openServicesCount.toString(),
      icon: Wrench,
      tone: "text-teal-600 bg-teal-500/10 dark:text-teal-400",
    },
    {
      label: "Revenue (excl. cancelled)",
      value: formatINR(stats.totalRevenue),
      icon: IndianRupee,
      tone: "text-emerald-600 bg-emerald-500/10 dark:text-emerald-400",
    },
  ];

  return (
    <div className="space-y-6">
      {/* 5 KPI Stat Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <Card key={card.label}>
              <CardContent className="p-5 flex items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <p className="text-xs font-medium text-muted-foreground truncate">
                    {card.label}
                  </p>
                  {loading ? (
                    <Skeleton className="h-7 w-20" />
                  ) : (
                    <p className="text-2xl font-bold tracking-tight text-foreground truncate">
                      {card.value}
                    </p>
                  )}
                </div>
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${card.tone}`}
                >
                  <Icon className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Chart + Live Recent Orders */}
      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Last 7 Days Revenue</CardTitle>
            <CardDescription>
              Daily order revenue trend across Customer &amp; Dealer orders
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {loading ? (
              <Skeleton className="h-full w-full rounded-xl" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={chartData}
                  margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="aquaRevenue" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0288D1" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#0288D1" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 12 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 12 }}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => `₹${v}`}
                  />
                  <Tooltip
                    formatter={(value) => [
                      formatINR(Number(value ?? 0)),
                      "Revenue",
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="#0288D1"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#aquaRevenue)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle>Live Recent Orders</CardTitle>
              <CardDescription>Latest 5 incoming orders</CardDescription>
            </div>
            <Link href="/orders">
              <Button variant="outline" size="sm" className="gap-1">
                View All
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {loading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full rounded-lg" />
              ))
            ) : recentOrders.length === 0 ? (
              <p className="text-sm text-muted-foreground py-8 text-center">
                No orders yet.
              </p>
            ) : (
              recentOrders.map((order) => (
                <div
                  key={order.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border p-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-foreground">
                        #{order.id.slice(0, 8)}
                      </span>
                      <Badge variant={order.status}>{order.status}</Badge>
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {order.userRole || "Customer"} •{" "}
                      {formatDateTime(order.createdAt)}
                    </p>
                  </div>
                  <span className="text-sm font-bold text-foreground shrink-0">
                    {formatINR(order.totalAmount)}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
