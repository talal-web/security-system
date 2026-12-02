// backend/http/routes/notificationRoutes.js
//
// Developers create, edit and delete notifications. Every role can read the
// notifications addressed to it and mark them read.

import express from "express";

import {
  getNotifications,
  getManagedNotifications,
  createNotificationHandler,
  updateNotificationHandler,
  deleteNotificationHandler,
  readNotification,
  readAllNotifications,
} from "../controllers/notificationController.js";

import { authorizeRoles } from "../middlewares/roleMiddleware.js";
import { validate } from "../validators/validate.js";
import {
  createNotificationSchema,
  updateNotificationSchema,
} from "../validators/notificationSchemas.js";

const router = express.Router();

const everyRole = authorizeRoles("developer", "admin", "clerk", "supervisor");
const developerOnly = authorizeRoles("developer");

// Read: every role (each sees only what is addressed to it)
router.get("/", everyRole, getNotifications);
router.patch("/read-all", everyRole, readAllNotifications);
router.patch("/:id/read", everyRole, readNotification);

// Manage: developers only. "/manage" is declared before "/:id" routes.
router.get("/manage", developerOnly, getManagedNotifications);
router.post("/", developerOnly, validate(createNotificationSchema), createNotificationHandler);
router.patch("/:id", developerOnly, validate(updateNotificationSchema), updateNotificationHandler);
router.delete("/:id", developerOnly, deleteNotificationHandler);

export default router;
