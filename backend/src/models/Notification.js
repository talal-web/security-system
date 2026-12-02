// backend/src/models/Notification.js
//
// Custom in-app notification written by a developer. It is addressed to one
// or more roles and stays visible until expiresAt, then MongoDB removes it.
// Each user tracks their own read state through readBy, so one notification
// can be read by several people independently.

import mongoose from "mongoose";

const { Schema } = mongoose;

export const NOTIFICATION_ROLES = ["developer", "admin", "clerk", "supervisor"];

const notificationSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    message: { type: String, required: true, trim: true, maxlength: 500 },

    // Optional internal link (a path such as "/payroll").
    href: { type: String, trim: true, maxlength: 300, default: "" },

    // Roles that see this notification. Developers see every notification.
    recipientRoles: {
      type: [{ type: String, enum: NOTIFICATION_ROLES }],
      validate: {
        validator: (roles) => Array.isArray(roles) && roles.length > 0,
        message: "At least one recipient role is required",
      },
    },

    // The notification is hidden once this time passes, and a TTL index
    // deletes the document shortly after.
    expiresAt: { type: Date, required: true },

    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },

    // One entry per user who read it. A read only counts for the day it
    // happened, so notifications become unread again when a new day starts.
    readBy: {
      type: [
        new Schema(
          {
            user: { type: Schema.Types.ObjectId, ref: "User", required: true },
            readAt: { type: Date, required: true },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
  },
  { timestamps: true },
);

notificationSchema.index({ recipientRoles: 1, createdAt: -1 });
notificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const Notification =
  mongoose.models.Notification ||
  mongoose.model("Notification", notificationSchema);

export default Notification;
