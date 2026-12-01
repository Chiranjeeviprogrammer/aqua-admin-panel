"use client";

import React, { useEffect, useState } from "react";
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
} from "firebase/firestore";
import { Bell, Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { getFirebaseClient } from "@/lib/firebase/client";
import { formatDateTime } from "@/lib/utils";
import type { AppNotification, AppUser } from "@/types/firestore";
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
 * Push Notifications composer & recent delivery log (`/notifications`).
 */
export function NotificationsManager() {
  const [users, setUsers] = useState<AppUser[]>([]);
  const [logs, setLogs] = useState<AppNotification[]>([]);
  const [loadingLogs, setLoadingLogs] = useState<boolean>(() =>
    Boolean(getFirebaseClient())
  );

  const [target, setTarget] = useState<"all" | "user">("all");
  const [selectedUserId, setSelectedUserId] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const services = getFirebaseClient();
    if (!services) return;

    const unsubUsers = onSnapshot(collection(services.db, "users"), (snap) => {
      setUsers(
        snap.docs.map((d) => ({
          ...(d.data() as Omit<AppUser, "uid">),
          uid: d.id,
        }))
      );
    });

    const unsubLogs = onSnapshot(
      query(
        collection(services.db, "notifications"),
        orderBy("createdAt", "desc"),
        limit(20)
      ),
      (snap) => {
        setLogs(
          snap.docs.map((d) => ({
            ...(d.data() as Omit<AppNotification, "id">),
            id: d.id,
          }))
        );
        setLoadingLogs(false);
      }
    );

    return () => {
      unsubUsers();
      unsubLogs();
    };
  }, []);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const services = getFirebaseClient();
    const currentUser = services?.auth.currentUser;
    if (!currentUser) {
      toast.error("You must be signed in as Admin.");
      return;
    }

    if (target === "user" && !selectedUserId) {
      toast.error("Please select a user.");
      return;
    }

    setSending(true);
    try {
      const idToken = await currentUser.getIdToken();
      const res = await fetch("/api/notifications/send", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          title,
          body,
          target,
          userId: target === "user" ? selectedUserId : undefined,
        }),
      });

      const rawText = await res.text();
      let data: { success?: boolean; sentCount?: number; error?: string } = {};
      if (rawText) {
        try {
          data = JSON.parse(rawText) as typeof data;
        } catch {
          throw new Error(
            `Server returned non-JSON response (HTTP ${res.status})`
          );
        }
      }

      if (!res.ok) {
        throw new Error(
          data.error || `Request failed with HTTP ${res.status}`
        );
      }

      toast.success(
        `Notification sent! (FCM delivered: ${data.sentCount ?? 0})`
      );
      setTitle("");
      setBody("");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to send.";
      toast.error(msg);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-5">
      {/* Composer */}
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-primary" />
            Send Push Notification
          </CardTitle>
          <CardDescription>
            Dispatches FCM push via Next.js API route &amp; Firebase Admin SDK.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSend} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold">Target Audience</label>
              <select
                value={target}
                onChange={(e) => setTarget(e.target.value as "all" | "user")}
                className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm focus:border-primary focus:outline-none"
              >
                <option value="all">All Users (Broadcast)</option>
                <option value="user">Specific User</option>
              </select>
            </div>

            {target === "user" && (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold">Select User</label>
                <select
                  required
                  value={selectedUserId}
                  onChange={(e) => setSelectedUserId(e.target.value)}
                  className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm focus:border-primary focus:outline-none"
                >
                  <option value="">Choose a user...</option>
                  {users.map((u) => (
                    <option key={u.uid} value={u.uid}>
                      {u.businessName || u.name || u.email} ({u.role})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-semibold">Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Order Shipped!"
                className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm focus:border-primary focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold">Message</label>
              <textarea
                rows={3}
                required
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Your AquaPure purifier is out for delivery..."
                className="w-full rounded-lg border border-input bg-background p-2.5 text-sm focus:border-primary focus:outline-none"
              />
            </div>

            <Button type="submit" className="w-full gap-2" disabled={sending}>
              {sending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              {sending ? "Sending..." : "Send Notification"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Recent Logs */}
      <Card className="lg:col-span-3">
        <CardHeader>
          <CardTitle>Recent Notification Logs</CardTitle>
          <CardDescription>
            Latest 20 entries in Firestore `notifications` collection.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {loadingLogs ? (
            Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-14 w-full rounded-lg" />
            ))
          ) : logs.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">
              No notifications sent yet.
            </p>
          ) : (
            logs.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-border p-3.5 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-foreground">
                    {item.title}
                  </p>
                  <Badge variant={item.read ? "secondary" : "teal"}>
                    {item.read ? "Read" : "Unread"}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">{item.body}</p>
                <p className="text-[11px] text-muted-foreground font-mono">
                  User: {item.userId} • {formatDateTime(item.createdAt)}
                </p>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
