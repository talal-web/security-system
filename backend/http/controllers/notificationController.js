// backend/http/controllers/notificationController.js

import {
  createNotification,
  updateNotification,
  deleteNotification,
  listManagedNotifications,
  listNotificationsForUser,
  markNotificationRead,
  markAllNotificationsRead,
} from "../../src/services/notification/NotificationService.js";

/**
 * GET /api/notifications
 * Active notifications addressed to the caller's role (developers see all).
 */
export const getNotifications = async (req, res) => {
  const result = await listNotificationsForUser({
    role: req.user.role,
    userId: req.user.id,
  });

  res.status(200).json({
    success: true,
    ...result,
  });
};

/**
 * GET /api/notifications/manage   (developer)
 */
export const getManagedNotifications = async (req, res) => {
  const data = await listManagedNotifications();

  res.status(200).json({
    success: true,
    count: data.length,
    data,
  });
};

/**
 * POST /api/notifications   (developer)
 */
export const createNotificationHandler = async (req, res) => {
  // Body is validated and normalized by createNotificationSchema.
  const notification = await createNotification({
    ...req.body,
    userId: req.user.id,
  });

  res.status(201).json({
    success: true,
    message: "Notification created",
    data: notification,
  });
};

/**
 * PATCH /api/notifications/:id   (developer)
 */
export const updateNotificationHandler = async (req, res) => {
  const notification = await updateNotification({
    id: req.params.id,
    userId: req.user.id,
    changes: req.body,
  });

  res.status(200).json({
    success: true,
    message: "Notification updated",
    data: notification,
  });
};

/**
 * DELETE /api/notifications/:id   (developer)
 */
export const deleteNotificationHandler = async (req, res) => {
  await deleteNotification(req.params.id);

  res.status(200).json({
    success: true,
    message: "Notification deleted",
  });
};

/**
 * PATCH /api/notifications/:id/read
 */
export const readNotification = async (req, res) => {
  await markNotificationRead({
    id: req.params.id,
    role: req.user.role,
    userId: req.user.id,
  });

  res.status(200).json({
    success: true,
    message: "Notification marked as read",
  });
};

/**
 * PATCH /api/notifications/read-all
 */
export const readAllNotifications = async (req, res) => {
  await markAllNotificationsRead({
    role: req.user.role,
    userId: req.user.id,
  });

  res.status(200).json({
    success: true,
    message: "All notifications marked as read",
  });
};
