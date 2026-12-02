"use client";

import { useState } from "react";
import { Clock3, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import ConfirmationModal from "@/components/ui/ConfirmationModal";
import Modal from "@/components/ui/Modal";
import {
  useCreateNotification,
  useDeleteNotification,
  useManagedNotifications,
  useUpdateNotification,
} from "@/hooks/notifications/useNotifications";
import {
  MAX_VALIDITY_HOURS,
  MIN_VALIDITY_HOURS,
  type ManagedNotification,
  type ValidityUnit,
} from "@/types/notification";
import type { UserRole } from "@/types/user";

const ROLES: { value: UserRole; label: string }[] = [
  { value: "admin", label: "Admin" },
  { value: "clerk", label: "Clerk" },
  { value: "supervisor", label: "Supervisor" },
  { value: "developer", label: "Developer" },
];

const fieldClass =
  "mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal text-slate-900 shadow-card placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-3 focus:ring-blue-500/15";

const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

const roleLabel = (role: UserRole) =>
  ROLES.find((item) => item.value === role)?.label ?? role;

/** Remaining time, as the starting value for the validity field when editing. */
function remainingValidity(iso: string): { value: number; unit: ValidityUnit } {
  const hours = Math.ceil((new Date(iso).getTime() - Date.now()) / 3_600_000);
  const clamped = Math.min(Math.max(hours, MIN_VALIDITY_HOURS), MAX_VALIDITY_HOURS);

  return clamped % 24 === 0
    ? { value: clamped / 24, unit: "days" }
    : { value: clamped, unit: "hours" };
}

/**
 * Developer's notification list: create, edit and delete notifications and
 * choose who sees them and for how long.
 */
export default function NotificationManager() {
  const notifications = useManagedNotifications();
  const deleteMutation = useDeleteNotification();

  // `undefined` = dialog closed, `null` = creating, a record = editing.
  const [editing, setEditing] = useState<ManagedNotification | null | undefined>(
    undefined,
  );

  // The notification waiting for delete confirmation, if any.
  const [toDelete, setToDelete] = useState<ManagedNotification | null>(null);

  const confirmDelete = () => {
    if (!toDelete) return;

    deleteMutation.mutate(toDelete._id, {
      onSuccess: () => {
        toast.success("Notification deleted.");
        setToDelete(null);
      },
      onError: (cause) => {
        toast.error(cause.message);
        setToDelete(null);
      },
    });
  };

  return (
    <section>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Notifications
          </h2>
          <p className="text-sm text-slate-500">
            Messages shown in the bell until they expire.
          </p>
        </div>

        <Button onClick={() => setEditing(null)}>
          <Plus /> New notification
        </Button>
      </div>

      {notifications.isLoading && (
        <p className="text-sm text-slate-500">Loading notifications...</p>
      )}

      {notifications.isError && (
        <p className="text-sm text-red-600">{notifications.error.message}</p>
      )}

      {notifications.isSuccess && notifications.data.length === 0 && (
        <p className="rounded-xl border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-500">
          No notifications yet. Create one to show a message in the bell.
        </p>
      )}

      {notifications.isSuccess && notifications.data.length > 0 && (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {notifications.data.map((item) => (
            <li
              key={item._id}
              className="flex flex-wrap items-start justify-between gap-3 px-4 py-3"
            >
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-900">
                  {item.title}
                  <Badge tone={item.isExpired ? "neutral" : "success"} dot>
                    {item.isExpired ? "Expired" : "Active"}
                  </Badge>
                </p>
                <p className="mt-0.5 whitespace-pre-line text-xs text-slate-600">
                  {item.message}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  To: {(item.recipientRoles ?? []).map(roleLabel).join(", ") || "—"}
                </p>
                <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                  <Clock3 className="size-3.5" />
                  {item.isExpired ? "Expired" : "Visible until"}{" "}
                  {formatDateTime(item.expiresAt)}
                </p>
              </div>

              <div className="flex gap-2">
                {!item.isExpired && (
                  <Button variant="secondary" size="sm" onClick={() => setEditing(item)}>
                    <Pencil /> Edit
                  </Button>
                )}
                <Button
                  variant="danger-soft"
                  size="sm"
                  onClick={() => setToDelete(item)}
                >
                  <Trash2 /> Delete
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <ConfirmationModal
        open={toDelete !== null}
        onCancel={() => setToDelete(null)}
        onConfirm={confirmDelete}
        isLoading={deleteMutation.isPending}
        title="Delete notification?"
        description={`"${toDelete?.title ?? ""}" will disappear for everyone who can see it. This cannot be undone.`}
        confirmText="Delete notification"
      />

      <Modal
        open={editing !== undefined}
        onClose={() => setEditing(undefined)}
        title={editing ? "Edit notification" : "New notification"}
      >
        {editing !== undefined && (
          <NotificationForm
            key={editing?._id ?? "new"}
            notification={editing}
            onClose={() => setEditing(undefined)}
          />
        )}
      </Modal>
    </section>
  );
}

function NotificationForm({
  notification,
  onClose,
}: {
  notification: ManagedNotification | null;
  onClose: () => void;
}) {
  const isEdit = notification !== null;
  const initialValidity = notification
    ? remainingValidity(notification.expiresAt)
    : { value: 24, unit: "hours" as ValidityUnit };

  const [title, setTitle] = useState(notification?.title ?? "");
  const [message, setMessage] = useState(notification?.message ?? "");
  const [href, setHref] = useState(notification?.href ?? "");
  const [roles, setRoles] = useState<UserRole[]>(
    notification?.recipientRoles ?? ["admin"],
  );
  const [validityValue, setValidityValue] = useState(String(initialValidity.value));
  const [validityUnit, setValidityUnit] = useState<ValidityUnit>(initialValidity.unit);
  const [error, setError] = useState("");

  const createMutation = useCreateNotification();
  const updateMutation = useUpdateNotification();
  const isPending = createMutation.isPending || updateMutation.isPending;

  const toggleRole = (role: UserRole) => {
    setError("");
    setRoles((current) =>
      current.includes(role)
        ? current.filter((item) => item !== role)
        : [...current, role],
    );
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();

    const value = Number(validityValue);
    const hours = validityUnit === "days" ? value * 24 : value;

    if (!title.trim()) return setError("Title is required.");
    if (!message.trim()) return setError("Message is required.");
    if (roles.length === 0) return setError("Select at least one recipient.");
    if (!Number.isInteger(value) || value <= 0) {
      return setError("Validity must be a whole number greater than zero.");
    }
    if (hours < MIN_VALIDITY_HOURS || hours > MAX_VALIDITY_HOURS) {
      return setError("Validity must be between 1 hour and 30 days.");
    }
    if (href.trim() && !/^\/(?!\/)/.test(href.trim())) {
      return setError("Link must be an internal path starting with /.");
    }

    const payload = {
      title: title.trim(),
      message: message.trim(),
      href: href.trim(),
      recipientRoles: roles,
      validFor: { value, unit: validityUnit },
    };

    const handlers = {
      onSuccess: () => {
        toast.success(isEdit ? "Notification updated." : "Notification created.");
        onClose();
      },
      onError: (cause: Error) => setError(cause.message),
    };

    if (isEdit) {
      updateMutation.mutate({ id: notification._id, payload }, handlers);
    } else {
      createMutation.mutate(payload, handlers);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block text-sm font-medium text-slate-700">
        Title
        <input
          value={title}
          onChange={(event) => {
            setTitle(event.target.value);
            setError("");
          }}
          maxLength={200}
          className={`${fieldClass} h-9`}
          placeholder="Short headline"
        />
      </label>

      <label className="block text-sm font-medium text-slate-700">
        Message
        <textarea
          value={message}
          onChange={(event) => {
            setMessage(event.target.value);
            setError("");
          }}
          maxLength={500}
          rows={3}
          className={`${fieldClass} py-2`}
          placeholder="What should people know?"
        />
      </label>

      <fieldset>
        <legend className="text-sm font-medium text-slate-700">Send to</legend>
        <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-2">
          {ROLES.map((role) => (
            <label
              key={role.value}
              className="flex items-center gap-2 text-sm text-slate-700"
            >
              <input
                type="checkbox"
                checked={roles.includes(role.value)}
                onChange={() => toggleRole(role.value)}
                className="size-4 rounded border-slate-300"
              />
              {role.label}
            </label>
          ))}
        </div>
        <p className="mt-1 text-xs text-slate-500">
          Developers can always see every notification.
        </p>
      </fieldset>

      <div>
        <p className="text-sm font-medium text-slate-700">
          {isEdit ? "Visible for (from now)" : "Visible for"}
        </p>
        <div className="mt-1.5 flex gap-2">
          <input
            type="number"
            min={1}
            step={1}
            value={validityValue}
            onChange={(event) => {
              setValidityValue(event.target.value);
              setError("");
            }}
            aria-label="Validity amount"
            className={`${fieldClass} mt-0 h-9 w-24`}
          />
          <select
            value={validityUnit}
            onChange={(event) => {
              setValidityUnit(event.target.value as ValidityUnit);
              setError("");
            }}
            aria-label="Validity unit"
            className={`${fieldClass} mt-0 h-9 w-32`}
          >
            <option value="hours">Hours</option>
            <option value="days">Days</option>
          </select>
        </div>
        <p className="mt-1 text-xs text-slate-500">From 1 hour up to 30 days.</p>
      </div>

      <label className="block text-sm font-medium text-slate-700">
        Link (optional)
        <input
          value={href}
          onChange={(event) => {
            setHref(event.target.value);
            setError("");
          }}
          maxLength={300}
          className={`${fieldClass} h-9`}
          placeholder="/payroll"
        />
      </label>

      {isEdit && (
        <p className="text-xs text-slate-500">
          Saving marks this notification as unread again for everyone.
        </p>
      )}

      {error && <p className="text-sm text-red-600">{error}</p>}

      <Button type="submit" disabled={isPending} className="w-full">
        {isPending ? "Saving..." : isEdit ? "Save changes" : "Create notification"}
      </Button>
    </form>
  );
}
