import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  createNotification,
  deleteNotification,
  getManagedNotifications,
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  updateNotification,
} from "@/services/notification.service";
import type { UpdateNotificationPayload } from "@/types/notification";

export const notificationKeys = {
  all: ["notifications"] as const,
  manage: ["notifications", "manage"] as const,
};

/**
 * Active notifications for the signed-in user's role (developers see all).
 * Polls so new notifications show up without reloading.
 */
export function useNotifications(enabled: boolean) {
  return useQuery({
    queryKey: notificationKeys.all,
    queryFn: getNotifications,
    enabled,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    retry: false,
  });
}

export function useMarkNotificationRead() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: markNotificationRead,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: notificationKeys.all });
    },
  });
}

export function useMarkAllNotificationsRead() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: notificationKeys.all });
    },
  });
}

/** Developer only: all notifications for the management page. */
export function useManagedNotifications() {
  return useQuery({
    queryKey: notificationKeys.manage,
    queryFn: getManagedNotifications,
  });
}

// notificationKeys.all is a prefix of notificationKeys.manage, so one
// invalidation refreshes both the bell and the management list.
export function useCreateNotification() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createNotification,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: notificationKeys.all });
    },
  });
}

export function useUpdateNotification() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: UpdateNotificationPayload;
    }) => updateNotification(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: notificationKeys.all });
    },
  });
}

export function useDeleteNotification() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: deleteNotification,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: notificationKeys.all });
    },
  });
}
