# CONTEXT.md — AquaPure Admin Panel

> **Mandatory Project Context File (Rule 0)**
> Read at the start of every session and update after every step, bug fix, or architectural decision.
> **Security Rule**: Never store API keys, passwords, or service account credentials here — only environment variable names.

---

## 1. Project Summary
- **Name**: `aqua-admin-panel`
- **Purpose**: Web Admin Panel for a Water Purifier E-Commerce platform (Customer & B2B Dealer app built in Flutter).
- **Primary Demo Goal**: Real-time order synchronization — orders placed from the Flutter app must appear live in the Admin Panel via Firestore `onSnapshot` without refreshing, matching the exact Firestore document fields.
- **Cost Constraint**: 100% Free-tier stack (Vercel Hobby, Firebase Spark/free usage, Cloudinary free tier, OpenStreetMap via `react-leaflet`).

---

## 2. Current Status
- **Completed**:
  - **Step 1**: Next.js 16 (App Router) + TypeScript + Tailwind CSS v4 + shadcn/ui base primitives + Aqua Blue (`#0288D1`) / Teal theme + Light/Dark mode + Firebase Web SDK singleton client init + typed Firestore interfaces + responsive Sidebar layout (`Dashboard`, `Orders`, `Dealers`, `Service Desk`, `Products`, `Notifications`).
  - **Step 2**: Firebase Admin Login (`/login`) + `AuthProvider` (`onAuthStateChanged`) + `AuthGuard` enforcing `users/{uid}.role === "Admin"`. Non-Admin accounts are automatically signed out with a clear access-denied error.
  - **Step 3**: Real-time Orders page (`/orders`) using Firestore `onSnapshot` (`orderBy("createdAt", "desc")`), slide-in row highlight + `"New order received"` toast on new orders (suppressed on initial load), status/role/bulk/date filters, search, sorting, pagination, loading skeleton, empty state, and retry error state.
  - **Step 4**: Order detail drawer (`OrderDetailDrawer`) with customer details, item thumbnails, payment status, OpenStreetMap (`react-leaflet` via `OrderLocationMap` with `ssr: false`), status timeline, and live Firestore `status` + `updatedAt` updates (with cancel confirmation).
  - **Step 5**: Dealer Approvals (`/dealers`) with live Firestore `onSnapshot` (`role == "Dealer"`), Pending/Approved/Rejected tabs, search, and Approve/Reject confirm dialogs updating `dealerStatus`.
  - **Step 6**: Service Desk (`/service-desk`) with live `serviceBookings` `onSnapshot` listener, type & status filters, search, inline technician assignment, and status updates.
  - **Step 7**: Dashboard (`/`) with 5 live KPI stat cards (total orders, today's orders, pending dealers, open service requests, revenue), 7-day Recharts AreaChart, and live recent orders feed.
  - **Step 8**: Products (`/products`) with live `onSnapshot`, category filter & search, inline retail/wholesale price & stock editing, active toggle, and Add Product modal with Cloudinary unsigned upload.
  - **Step 9**: FCM Push Notifications API route (`/api/notifications/send` using `firebase-admin` + Admin Bearer token verification) and `/notifications` UI with broadcast/single-user targeting and live logs.
- **Next Up**:
  - **Step 10 & 11**: Vercel Hobby deployment, environment variables setup, Firebase Authorized Domains, and final live demo checklist.

---

## 3. Folder Structure
```text
aqua-admin-panel/
├── CONTEXT.md
├── .env.example
├── .env.local                  # Local secrets (gitignored)
├── next.config.ts
├── package.json
├── tsconfig.json
└── src/
    ├── app/
    │   ├── globals.css         # Tailwind v4 + Aqua theme tokens + row highlight keyframes
    │   ├── layout.tsx          # Root layout (Inter font + Providers)
    │   └── (admin)/
    │       ├── layout.tsx      # AdminShell wrapper (AuthGuard added in Step 2)
    │       ├── page.tsx        # Dashboard (Step 7 full stats/chart)
    │       ├── orders/page.tsx # Orders (Step 3 real-time listener)
    │       ├── dealers/page.tsx
    │       ├── service-desk/page.tsx
    │       ├── products/page.tsx
    │       └── notifications/page.tsx
    ├── components/
    │   ├── providers.tsx       # Hydration-safe theme store + Sonner Toaster
    │   ├── layout/
    │   │   ├── AdminShell.tsx  # Responsive sidebar + sticky topbar + Firebase status
    │   │   └── StepPlaceholder.tsx
    │   └── ui/
    │       ├── badge.tsx       # Includes order status variants (placed/confirmed/shipped/delivered/cancelled)
    │       ├── button.tsx
    │       ├── card.tsx
    │       ├── separator.tsx
    │       └── skeleton.tsx
    ├── lib/
    │   ├── utils.ts            # cn, formatINR, toJsDate, formatDateTime
    │   └── firebase/
    │       └── client.ts       # Lazy singleton Firebase Web SDK (app, auth, db)
    └── types/
        └── firestore.ts        # Exact typed schemas matching Flutter Firestore docs
```

---

## 4. Firestore Data Model (Exact Flutter App Schema)
- **`users`**: `uid`, `name`, `email`, `phone`, `role` (`"Customer"|"Dealer"|"Admin"`), `dealerStatus` (`"pending"|"approved"|"rejected"`), `businessName`, `gst`, `addresses`, `fcmToken`, `referralCode`, `referredBy`, `createdAt`
- **`products`**: `id`, `name`, `category` (`"Purifiers"|"Dispensers"|"Pumps"|"Filters"|"Spares"`), `description`, `retailPrice`, `wholesalePrice`, `stock`, `imageUrl`, `rating`, `isActive`, `createdAt`
- **`orders`**: `id`, `userId`, `userRole`, `items` (`[{productId, name, imageUrl, unitPrice, quantity}]`), `totalAmount`, `address` (`{label?, text, lat, lng}`), `paymentId`, `paymentStatus` (`"pending"|"paid"|"failed"`), `status` (`"placed"|"confirmed"|"shipped"|"delivered"|"cancelled"`), `isBulk`, `createdAt`, `updatedAt`
- **`serviceBookings`**: `id`, `userId`, `type` (`"installation"|"repair"|"AMC"|"filter change"`), `date`, `timeSlot`, `address`, `issue`, `status` (`"open"|"assigned"|"in progress"|"closed"`), `assignedTo`, `createdAt`
- **`notifications`**: `id`, `userId`, `title`, `body`, `read`, `createdAt`

---

## 5. Packages
- **Core**: `next` (`16.4.6`), `react` (`19.3.0`), `react-dom` (`19.3.0`), `typescript` (`^5`)
- **Styling & UI**: `tailwindcss` (`4.3.3`), `@tailwindcss/turbopack`, `lucide-react`, `clsx`, `tailwind-merge`, `class-variance-authority`, `sonner`
- **Firebase**: `firebase` (Web SDK: Auth + Firestore `onSnapshot`)
- **Planned (later steps)**: `recharts` (Step 7), `leaflet` + `react-leaflet` + `@types/leaflet` (Step 4), `firebase-admin` (Step 9)

---

## 6. Integrations & Environment Variables
- **Firebase Web SDK** (Project: `aqua-purifier-store`):
  - `NEXT_PUBLIC_FIREBASE_API_KEY`
  - `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
  - `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
  - `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`
  - `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`
  - `NEXT_PUBLIC_FIREBASE_APP_ID`
- **Firebase Admin SDK** (Server-only / Vercel Env — Step 9):
  - `FIREBASE_PROJECT_ID`
  - `FIREBASE_CLIENT_EMAIL`
  - `FIREBASE_PRIVATE_KEY`
- **Cloudinary Unsigned Upload** (Product images — Step 8):
  - `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME`
  - `NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET`

---

## 7. Known Issues & Fixes
1. **npm `ECONNRESET` during initial install**: Large Next.js/SWC tarballs hit connection reset under concurrent downloads. Fixed by caching `next@16.4.6` and `@next/swc-win32-x64-msvc@16.4.6` via `npm cache add` and running `npm install --maxsockets=2 --fetch-retries=8`.
2. **React 19 ESLint `react-hooks/set-state-in-effect` in `Providers`**: Reading `localStorage` inside `useEffect` + `setTheme` triggered lint error. Fixed by using `useSyncExternalStore` in `src/components/providers.tsx` (hydration-safe and lint-clean).
3. **Offline build failure with `next/font/google` Inter**: `next/font/google` requires external network access to `fonts.googleapis.com` during `next build`. Switched to system-first `"Inter"` font stack in `src/app/globals.css` so builds succeed reliably in offline/sandboxed environments as well as Vercel.
4. **Next.js 16 `instant-unrendered-segment` on `/notifications`**: `partialPrefetching: true` + `cacheComponents: true` in `next.config.ts` conflicted with client-side `AuthGuard` returning `null` before auth resolves. Removed `cacheComponents` and `partialPrefetching` from `next.config.ts` while keeping `turbopack.rules` for `@tailwindcss/turbopack` CSS loading.

---

## 8. Decisions Log
- **Route Group `(admin)`**: Placed all authenticated pages inside `src/app/(admin)/` so Step 2's `/login` page sits cleanly outside the sidebar layout without layout hacks.
- **Safe Firebase Init (`getFirebaseClient`)**: Returns `null` when `.env.local` keys are empty so builds, SSR, and Step 1 layout preview work without throwing `auth/invalid-api-key`.
- **`.gitignore` update**: Added `!.env.example` below `.env*` so the template env file can be committed safely while `.env.local` remains ignored.

---

## 9. Run / Test / Deploy Steps
- **Dev server**: `npm run dev` (opens `http://localhost:3000`)
- **Typecheck**: `npx tsc --noEmit`
- **Lint**: `npm run lint`
- **Production build**: `npm run build`
- **Deploy**: Vercel Hobby (Step 10)
