// backend/src/services/notification/NotificationService.js
//
// Custom notifications. Developers create, edit and delete them; every role
// can read the ones addressed to it and mark them read.

import mongoose from "mongoose";

import Notification from "../../models/Notification.js";
import ApiError from "../../utils/ApiError.js";

const LIST_LIMIT = 50;
const MANAGE_LIMIT = 200;

// Read state resets at local midnight. Asia/Karachi is UTC+5 with no DST.
const DAY_TIMEZONE = "Asia/Karachi";

function startOfToday(now = new Date()) {
  const ymd = new Intl.DateTimeFormat("en-CA", {
    timeZone: DAY_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now); // YYYY-MM-DD

  return new Date(`${ymd}T00:00:00+05:00`);
}

// Matches notifications the user has read today.
function readTodayFilter(userObjectId, since) {
  return {
    readBy: { $elemMatch: { user: userObjectId, readAt: { $gte: since } } },
  };
}

// Active (not expired) notifications a role may see. Developers see all of
// them; other roles see only the ones that list their role.
function visibleFilter(role, now = new Date()) {
  const filter = { expiresAt: { $gt: now } };
  if (role !== "developer") filter.recipientRoles = role;
  return filter;
}

function expiryFromValidity({ value, unit }, now = new Date()) {
  const hours = unit === "days" ? value * 24 : value;
  return new Date(now.getTime() + hours * 60 * 60 * 1000);
}

function assertValidId(id) {
  if (!mongoose.isValidObjectId(id)) {
    throw new ApiError(400, "Invalid notification ID");
  }
}

/**
 * Create a notification. The creator has just written it, so it starts out
 * as read for them.
 */
export async function createNotification({
  title,
  message,
  href = "",
  recipientRoles,
  validFor,
  userId,
}) {
  const now = new Date();

  return Notification.create({
    title,
    message,
    href,
    recipientRoles,
    expiresAt: expiryFromValidity(validFor, now),
    createdBy: userId,
    readBy: [{ user: userId, readAt: now }],
  });
}

/**
 * Edit a notification. Any change makes it unread again for everyone except
 * the developer who made the edit. A new validity is counted from now.
 */
export async function updateNotification({ id, userId, changes }) {
  assertValidId(id);

  const now = new Date();
  const $set = { updatedBy: userId, readBy: [{ user: userId, readAt: now }] };

  for (const field of ["title", "message", "href", "recipientRoles"]) {
    if (changes[field] !== undefined) $set[field] = changes[field];
  }
  if (changes.validFor !== undefined) {
    $set.expiresAt = expiryFromValidity(changes.validFor, now);
  }

  // An expired notification can no longer be edited (it is about to be
  // removed); create a new one instead.
  const updated = await Notification.findOneAndUpdate(
    { _id: id, expiresAt: { $gt: now } },
    { $set },
    { new: true, runValidators: true },
  ).lean();

  if (!updated) throw new ApiError(404, "Notification not found or expired");

  return updated;
}

export async function deleteNotification(id) {
  assertValidId(id);

  const result = await Notification.deleteOne({ _id: id });

  if (result.deletedCount === 0) {
    throw new ApiError(404, "Notification not found");
  }
}

/**
 * Every notification, including expired ones that have not been cleaned up
 * yet, for the developer management page.
 */
export async function listManagedNotifications() {
  const now = new Date();

  // Records from the old invoice-notification system have no expiresAt and
  // are ignored here until they are cleaned out of the database.
  const docs = await Notification.find({ expiresAt: { $exists: true } })
    .sort({ createdAt: -1 })
    .limit(MANAGE_LIMIT)
    .select("-readBy -__v")
    .lean();

  return docs.map((doc) => ({ ...doc, isExpired: doc.expiresAt <= now }));
}

/**
 * Active notifications for the caller, newest first, with a per-user
 * `isRead` flag and the total unread count.
 */
export async function listNotificationsForUser({ role, userId }) {
  const userObjectId = new mongoose.Types.ObjectId(userId);
  const since = startOfToday();
  const visible = visibleFilter(role);

  const docs = await Notification.find(visible)
    .sort({ createdAt: -1 })
    .limit(LIST_LIMIT)
    .lean();

  const items = docs.map((doc) => ({
    _id: doc._id,
    title: doc.title,
    message: doc.message,
    href: doc.href,
    recipientRoles: doc.recipientRoles,
    expiresAt: doc.expiresAt,
    createdAt: doc.createdAt,
    isRead: doc.readBy.some(
      (entry) =>
        String(entry.user) === String(userId) && entry.readAt >= since,
    ),
  }));

  const unreadCount = await Notification.countDocuments({
    ...visible,
    $nor: [readTodayFilter(userObjectId, since)],
  });

  return { items, unreadCount };
}

export async function markNotificationRead({ id, role, userId }) {
  assertValidId(id);

  const userObjectId = new mongoose.Types.ObjectId(userId);
  const visible = { _id: id, ...visibleFilter(role) };

  const result = await Notification.updateOne(visible, {
    $pull: { readBy: { user: userObjectId } },
  });

  if (result.matchedCount === 0) {
    throw new ApiError(404, "Notification not found");
  }

  await Notification.updateOne(visible, {
    $push: { readBy: { user: userObjectId, readAt: new Date() } },
  });
}

export async function markAllNotificationsRead({ role, userId }) {
  const userObjectId = new mongoose.Types.ObjectId(userId);
  const since = startOfToday();
  const unreadFilter = {
    ...visibleFilter(role),
    $nor: [readTodayFilter(userObjectId, since)],
  };

  await Notification.updateMany(unreadFilter, {
    $pull: { readBy: { user: userObjectId } },
  });

  await Notification.updateMany(unreadFilter, {
    $push: { readBy: { user: userObjectId, readAt: new Date() } },
  });
}
