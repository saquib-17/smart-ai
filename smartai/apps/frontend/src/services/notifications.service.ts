import { apiRequest } from '@/lib/api';

export type NotificationType =
  | 'ATTENDANCE'
  | 'ATTENDANCE_CORRECTION'
  | 'ACADEMIC'
  | 'SYSTEM'
  | 'SECURITY'
  | 'ANNOUNCEMENT';

export interface NotificationItem {
  id: string;
  institutionId: string;
  recipientMembershipId: string;
  title: string;
  message: string;
  type: NotificationType;
  deliveryStatus: 'PENDING' | 'SENT' | 'FAILED';
  channel: 'IN_APP' | 'EMAIL' | 'PUSH';
  isRead: boolean;
  readAt: string | null;
  expiresAt: string | null;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}

export interface ListNotificationsParams {
  page?: number;
  limit?: number;
  isRead?: boolean;
  type?: NotificationType;
}

export const notificationsService = {
  async list(params: ListNotificationsParams = {}): Promise<NotificationItem[]> {
    const query = new URLSearchParams();
    if (params.page) query.set('page', String(params.page));
    if (params.limit) query.set('limit', String(params.limit));
    if (params.isRead !== undefined) query.set('isRead', String(params.isRead));
    if (params.type) query.set('type', params.type);

    const qs = query.toString();
    return apiRequest<NotificationItem[]>(`/notifications${qs ? `?${qs}` : ''}`);
  },

  async getUnreadCount(): Promise<number> {
    const res = await apiRequest<{ unreadCount: number }>('/notifications/unread-count');
    return res.unreadCount ?? 0;
  },

  async markAsRead(id: string): Promise<NotificationItem> {
    return apiRequest<NotificationItem>(`/notifications/${id}/read`, {
      method: 'PATCH',
    });
  },

  async markAllAsRead(): Promise<{ count: number }> {
    return apiRequest<{ count: number }>('/notifications/read-all', {
      method: 'PATCH',
    });
  },
};
