import { cert, getApp, getApps, initializeApp } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { getMessaging, type Messaging } from "firebase-admin/messaging";

interface FirebaseAdminServices {
  auth: Auth;
  db: Firestore;
  messaging: Messaging;
}

let cachedAdmin: FirebaseAdminServices | null = null;

/**
 * Lazily initializes and returns singleton Firebase Admin SDK services.
 * Reads credentials strictly from server-side environment variables.
 */
export function getFirebaseAdmin(): FirebaseAdminServices | null {
  if (cachedAdmin) return cachedAdmin;

  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");

  if (!projectId || !clientEmail || !privateKey) {
    return null;
  }

  const app =
    getApps().length > 0
      ? getApp()
      : initializeApp({
          credential: cert({
            projectId,
            clientEmail,
            privateKey,
          }),
        });

  cachedAdmin = {
    auth: getAuth(app),
    db: getFirestore(app),
    messaging: getMessaging(app),
  };

  return cachedAdmin;
}
