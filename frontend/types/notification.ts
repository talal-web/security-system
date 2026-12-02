import type { UserRole } from "@/types/user";

export type ValidityUnit = "hours" | "days";

/** How long a notification stays visible, counted from when it is saved. */
export interface NotificationValidity {
  value: number;
  unit: ValidityUnit;
}

/** A notification as shown in the bell. */
export interface AppNotification {
  _id: string;
  title: string;
  message: string;
  href: string;
  recipientRoles: UserRole[];
  expiresAt: string;
  createdAt: string;
  isRead: boolean;
}

export interface NotificationsResponse {
  success: boolean;
  items: AppNotification[];
  unreadCount: number;
}

/** A notification as shown on the developer management page. */
export interface ManagedNotification {
  _id: string;
  title: string;
  message: string;
  href: string;
  recipientRoles: UserRole[];
  expiresAt: string;
  createdAt: string;
  isExpired: boolean;
}

export interface CreateNotificationPayload {
  title: string;
  message: string;
  href?: string;
  recipientRoles: UserRole[];
  validFor: NotificationValidity;
}

/** Every field is optional; only the fields sent are changed. */
export type UpdateNotificationPayload = Partial<CreateNotificationPayload>;

/** Limits enforced by the server (1 hour to 30 days). */
export const MIN_VALIDITY_HOURS = 1;
export const MAX_VALIDITY_HOURS = 30 * 24;
