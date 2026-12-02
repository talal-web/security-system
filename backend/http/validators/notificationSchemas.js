// http/validators/notificationSchemas.js
//
// Request-shape validation for developer-managed notifications.

import { z } from "zod";

import { NOTIFICATION_ROLES } from "../../src/models/Notification.js";

export const MIN_VALIDITY_HOURS = 1;
export const MAX_VALIDITY_HOURS = 30 * 24; // 30 days

const title = z
  .string({ message: "Title is required" })
  .trim()
  .min(1, "Title is required")
  .max(200, "Title is too long");

const message = z
  .string({ message: "Message is required" })
  .trim()
  .min(1, "Message is required")
  .max(500, "Message is too long");

// Internal paths only, so a notification cannot send people to another site.
const href = z
  .string()
  .trim()
  .max(300, "Link is too long")
  .refine((value) => value === "" || /^\/(?!\/)/.test(value), {
    message: "Link must be an internal path starting with /",
  });

const recipientRoles = z
  .array(z.enum(NOTIFICATION_ROLES, { message: "Invalid recipient role" }), {
    message: "Recipient roles are required",
  })
  .min(1, "Select at least one recipient role")
  .transform((roles) => [...new Set(roles)]);

// How long the notification stays visible, counted from the moment it is
// saved. Between 1 hour and 30 days.
const validFor = z
  .object(
    {
      value: z.coerce
        .number({ message: "Validity must be a number" })
        .int("Validity must be a whole number")
        .positive("Validity must be greater than zero"),
      unit: z.enum(["hours", "days"], {
        message: "Validity unit must be hours or days",
      }),
    },
    { message: "Validity is required" },
  )
  .refine(
    ({ value, unit }) => {
      const hours = unit === "days" ? value * 24 : value;
      return hours >= MIN_VALIDITY_HOURS && hours <= MAX_VALIDITY_HOURS;
    },
    { message: "Validity must be between 1 hour and 30 days" },
  );

export const createNotificationSchema = z.object({
  title,
  message,
  href: href.optional().default(""),
  recipientRoles,
  validFor,
});

export const updateNotificationSchema = z
  .object({
    title: title.optional(),
    message: message.optional(),
    href: href.optional(),
    recipientRoles: recipientRoles.optional(),
    validFor: validFor.optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: "Nothing to update",
  });
