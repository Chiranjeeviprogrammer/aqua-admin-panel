import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getFirebaseAdmin } from "@/lib/firebase/admin";

interface SendNotificationBody {
  title?: string;
  body?: string;
  target?: "all" | "user";
  userId?: string;
}

/**
 * POST /api/notifications/send
 * Verifies the caller is an authenticated Admin, sends FCM push notification(s)
 * via Firebase Admin SDK, and logs records to Firestore `notifications`.
 */
export async function POST(req: NextRequest) {
  const admin = getFirebaseAdmin();
  if (!admin) {
    return NextResponse.json(
      { error: "Firebase Admin SDK is not configured on the server." },
      { status: 500 }
    );
  }

  const authHeader = req.headers.get("authorization") ?? "";
  const idToken = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";

  if (!idToken) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const decoded = await admin.auth.verifyIdToken(idToken);
    const callerSnap = await admin.db.collection("users").doc(decoded.uid).get();
    if (!callerSnap.exists || callerSnap.data()?.role !== "Admin") {
      return NextResponse.json(
        { error: "Forbidden: Admin role required." },
        { status: 403 }
      );
    }

    const payload = (await req.json()) as SendNotificationBody;
    const title = (payload.title ?? "").trim();
    const body = (payload.body ?? "").trim();
    const target = payload.target === "user" ? "user" : "all";
    const userId = (payload.userId ?? "").trim();

    if (!title || !body) {
      return NextResponse.json(
        { error: "Title and body are required." },
        { status: 400 }
      );
    }

    if (target === "user") {
      if (!userId) {
        return NextResponse.json(
          { error: "userId is required when targeting a single user." },
          { status: 400 }
        );
      }

      const userSnap = await admin.db.collection("users").doc(userId).get();
      const fcmToken = userSnap.data()?.fcmToken as string | undefined;

      let sentCount = 0;
      let failureCount = 0;

      if (fcmToken) {
        try {
          await admin.messaging.send({
            token: fcmToken,
            notification: { title, body },
          });
          sentCount = 1;
        } catch (err) {
          console.error("FCM single send failed:", err);
          failureCount = 1;
        }
      }

      await admin.db.collection("notifications").add({
        userId,
        title,
        body,
        read: false,
        createdAt: FieldValue.serverTimestamp(),
      });

      return NextResponse.json({ success: true, sentCount, failureCount });
    }

    // Broadcast to all users with an FCM token
    const usersSnap = await admin.db.collection("users").get();
    const tokens: string[] = [];
    const batch = admin.db.batch();

    usersSnap.docs.forEach((docSnap) => {
      const data = docSnap.data();
      if (typeof data.fcmToken === "string" && data.fcmToken.trim()) {
        tokens.push(data.fcmToken.trim());
      }
      const notifRef = admin.db.collection("notifications").doc();
      batch.set(notifRef, {
        userId: docSnap.id,
        title,
        body,
        read: false,
        createdAt: FieldValue.serverTimestamp(),
      });
    });

    await batch.commit();

    let sentCount = 0;
    let failureCount = 0;

    if (tokens.length > 0) {
      const res = await admin.messaging.sendEachForMulticast({
        tokens,
        notification: { title, body },
      });
      sentCount = res.successCount;
      failureCount = res.failureCount;
    }

    return NextResponse.json({
      success: true,
      sentCount,
      failureCount,
      totalUsersLogged: usersSnap.size,
    });
  } catch (err) {
    console.error("Notification API error:", err);
    return NextResponse.json(
      { error: "Failed to send notification." },
      { status: 500 }
    );
  }
}
