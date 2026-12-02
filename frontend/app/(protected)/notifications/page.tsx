"use client";

import { Megaphone } from "lucide-react";

import ProtectedRoute from "@/components/authentication/ProtectedRoute";
import NotificationManager from "@/components/notifications/NotificationManager";
import { PageContainer, PageHeader } from "@/components/ui/PageHeader";

export default function NotificationsPage() {
  return (
    <ProtectedRoute allowedRoles={["developer"]}>
      <PageContainer className="max-w-5xl">
        <PageHeader
          icon={Megaphone}
          title="Notifications"
          description="Write messages for other roles and choose how long they stay visible."
        />

        <NotificationManager />
      </PageContainer>
    </ProtectedRoute>
  );
}
