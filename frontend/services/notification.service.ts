import api from "@/lib/axios";
import {
  ApiError,
  getApiErrorMessage,
  getApiErrorStatus,
} from "@/lib/apiError";
import type {
  CreateNotificationPayload,
  ManagedNotification,
  NotificationsResponse,
  UpdateNotificationPayload,
} from "@/types/notification";

function toNotificationApiError(error: unknown): ApiError {
  return new ApiError(getApiErrorMessage(error), getApiErrorStatus(error));
}

export async function getNotifications(): Promise<NotificationsResponse> {
  try {
    const res = await api.get("/notifications");

    return res.data;
  } catch (error) {
    throw toNotificationApiError(error);
  }
}

export async function markNotificationRead(notificationId: string) {
  try {
    await api.patch(`/notifications/${notificationId}/read`);
  } catch (error) {
    throw toNotificationApiError(error);
  }
}

export async function markAllNotificationsRead() {
  try {
    await api.patch("/notifications/read-all");
  } catch (error) {
    throw toNotificationApiError(error);
  }
}

/** Developer only: every notification, for the management page. */
export async function getManagedNotifications(): Promise<ManagedNotification[]> {
  try {
    const res = await api.get("/notifications/manage");

    return res.data.data;
  } catch (error) {
    throw toNotificationApiError(error);
  }
}

export async function createNotification(payload: CreateNotificationPayload) {
  try {
    await api.post("/notifications", payload);
  } catch (error) {
    throw toNotificationApiError(error);
  }
}

export async function updateNotification(
  notificationId: string,
  payload: UpdateNotificationPayload,
) {
  try {
    await api.patch(`/notifications/${notificationId}`, payload);
  } catch (error) {
    throw toNotificationApiError(error);
  }
}

export async function deleteNotification(notificationId: string) {
  try {
    await api.delete(`/notifications/${notificationId}`);
  } catch (error) {
    throw toNotificationApiError(error);
  }
}
