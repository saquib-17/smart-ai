import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/context/AuthContext';
import { ApiError } from '@/lib/api';
import {
  notificationsService,
  NotificationItem,
} from '@/services/notifications.service';

export function useNotifications() {
  const { isAuthenticated, activeMembership } = useAuth();
  const canReceiveNotifications = Boolean(isAuthenticated && activeMembership?.id);

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isMarkingAll, setIsMarkingAll] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const refreshUnreadCount = useCallback(async () => {
    if (!canReceiveNotifications) {
      setUnreadCount(0);
      return;
    }

    try {
      const count = await notificationsService.getUnreadCount();
      setUnreadCount(count);
    } catch {
      // Keep previous count if background poll fails silently
    }
  }, [canReceiveNotifications]);

  const fetchNotifications = useCallback(async () => {
    if (!canReceiveNotifications) {
      setNotifications([]);
      setUnreadCount(0);
      setError(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      const [items, count] = await Promise.all([
        notificationsService.list({ page: 1, limit: 25 }),
        notificationsService.getUnreadCount(),
      ]);
      setNotifications(items);
      setUnreadCount(count);
    } catch (err: unknown) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Unable to load notifications from server.';
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }, [canReceiveNotifications]);

  useEffect(() => {
    refreshUnreadCount();
  }, [refreshUnreadCount, activeMembership?.institutionId]);

  const markRead = useCallback(
    async (id: string) => {
      if (!canReceiveNotifications) return;

      const target = notifications.find((n) => n.id === id);
      if (!target || target.isRead) return;

      try {
        const updated = await notificationsService.markAsRead(id);
        setNotifications((prev) =>
          prev.map((item) => (item.id === id ? { ...item, ...updated, isRead: true } : item))
        );
        setUnreadCount((prev) => Math.max(0, prev - 1));
      } catch (err: unknown) {
        const msg =
          err instanceof ApiError ? err.message : 'Failed to mark notification as read.';
        setError(msg);
      }
    },
    [canReceiveNotifications, notifications]
  );

  const markAllRead = useCallback(async () => {
    if (!canReceiveNotifications || unreadCount === 0) return;

    setIsMarkingAll(true);
    try {
      await notificationsService.markAllAsRead();
      const nowIso = new Date().toISOString();
      setNotifications((prev) =>
        prev.map((item) =>
          item.isRead ? item : { ...item, isRead: true, readAt: nowIso }
        )
      );
      setUnreadCount(0);
    } catch (err: unknown) {
      const msg =
        err instanceof ApiError ? err.message : 'Failed to mark all notifications as read.';
      setError(msg);
    } finally {
      setIsMarkingAll(false);
    }
  }, [canReceiveNotifications, unreadCount]);

  return {
    notifications,
    unreadCount,
    isLoading,
    isMarkingAll,
    error,
    canReceiveNotifications,
    fetchNotifications,
    refreshUnreadCount,
    markRead,
    markAllRead,
  };
}
