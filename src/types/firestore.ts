import type { Timestamp } from "firebase/firestore";

/**
 * Firestore timestamp representation that safely handles both live Firestore
 * Timestamp instances and serialized Date/number values in client state.
 */
export type FirestoreDate = Timestamp | Date | number | string | null;

export type UserRole = "Customer" | "Dealer" | "Admin";
export type DealerStatus = "pending" | "approved" | "rejected";

export interface UserAddress {
  label?: string;
  text: string;
  lat?: number;
  lng?: number;
}

/**
 * Matches the `users` collection in Firestore (shared with the Flutter app).
 */
export interface AppUser {
  uid: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  dealerStatus?: DealerStatus;
  businessName?: string;
  gst?: string;
  addresses?: Array<UserAddress | string>;
  fcmToken?: string;
  referralCode?: string;
  referredBy?: string;
  createdAt: FirestoreDate;
}

export type ProductCategory =
  | "Purifiers"
  | "Dispensers"
  | "Pumps"
  | "Filters"
  | "Spares";

/**
 * Matches the `products` collection in Firestore.
 */
export interface Product {
  id: string;
  name: string;
  category: ProductCategory;
  description: string;
  retailPrice: number;
  wholesalePrice: number;
  stock: number;
  imageUrl: string;
  rating: number;
  isActive: boolean;
  createdAt: FirestoreDate;
}

export interface OrderItem {
  productId: string;
  name: string;
  imageUrl: string;
  unitPrice: number;
  quantity: number;
}

export interface OrderAddress {
  label?: string;
  text: string;
  lat: number;
  lng: number;
}

export type PaymentStatus = "pending" | "paid" | "failed";
export type OrderStatus =
  | "placed"
  | "confirmed"
  | "shipped"
  | "delivered"
  | "cancelled";

/**
 * Matches the `orders` collection in Firestore.
 */
export interface Order {
  id: string;
  userId: string;
  userRole: UserRole | string;
  items: OrderItem[];
  totalAmount: number;
  address: OrderAddress;
  paymentId: string;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  isBulk: boolean;
  createdAt: FirestoreDate;
  updatedAt: FirestoreDate;
}

export type ServiceBookingType =
  | "installation"
  | "repair"
  | "AMC"
  | "filter change";

export type ServiceBookingStatus =
  | "open"
  | "assigned"
  | "in progress"
  | "closed";

/**
 * Matches the `serviceBookings` collection in Firestore.
 */
export interface ServiceBooking {
  id: string;
  userId: string;
  type: ServiceBookingType;
  date: string;
  timeSlot: string;
  address: string | OrderAddress;
  issue: string;
  status: ServiceBookingStatus;
  assignedTo?: string;
  createdAt: FirestoreDate;
}

/**
 * Matches the `notifications` collection in Firestore.
 */
export interface AppNotification {
  id: string;
  userId: string;
  title: string;
  body: string;
  read: boolean;
  createdAt: FirestoreDate;
}
