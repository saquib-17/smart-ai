import { Prisma, Notification, NotificationDeliveryStatus, NotificationType, NotificationChannel } from '@prisma/client';
import { prisma } from '../../lib/prisma';

export interface CreateNotificationInput {
  institutionId: string;
  recipientMembershipId: string;
  title: string;
  message: string;
  type: NotificationType;
  channel?: NotificationChannel;
  deliveryStatus?: NotificationDeliveryStatus;
  expiresAt?: Date | null;
  metadata?: Prisma.InputJsonValue;
}

export interface NotificationFilterOptions {
  isRead?: boolean;
  type?: NotificationType;
  channel?: NotificationChannel;
  includeExpired?: boolean;
  page?: number;
  limit?: number;
}

export class NotificationRepository {
  /**
   * Create a new notification record.
   */
  async create(data: CreateNotificationInput, tx?: Prisma.TransactionClient): Promise<Notification> {
    const client = tx ?? prisma;
    return client.notification.create({
      data: {
        institutionId: data.institutionId,
        recipientMembershipId: data.recipientMembershipId,
        title: data.title,
        message: data.message,
        type: data.type,
        channel: data.channel ?? NotificationChannel.IN_APP,
        deliveryStatus: data.deliveryStatus ?? NotificationDeliveryStatus.SENT,
        isRead: false,
        readAt: null,
        expiresAt: data.expiresAt ?? null,
        metadata: data.metadata ?? Prisma.JsonNull,
      },
    });
  }

  /**
   * Find notification by ID within an institution and optionally for a specific recipient.
   */
  async findById(
    institutionId: string,
    id: string,
    recipientMembershipId?: string,
    tx?: Prisma.TransactionClient
  ): Promise<Notification | null> {
    const client = tx ?? prisma;
    return client.notification.findFirst({
      where: {
        id,
        institutionId,
        ...(recipientMembershipId ? { recipientMembershipId } : {}),
      },
    });
  }

  /**
   * List paginated notifications for a recipient in an institution.
   */
  async findMany(
    institutionId: string,
    recipientMembershipId: string,
    filters: NotificationFilterOptions = {},
    tx?: Prisma.TransactionClient
  ): Promise<{ notifications: Notification[]; total: number; page: number; limit: number; totalPages: number }> {
    const client = tx ?? prisma;
    const page = Math.max(1, filters.page ?? 1);
    const limit = Math.min(100, Math.max(1, filters.limit ?? 20));
    const skip = (page - 1) * limit;

    const where: Prisma.NotificationWhereInput = {
      institutionId,
      recipientMembershipId,
      ...(filters.isRead !== undefined ? { isRead: filters.isRead } : {}),
      ...(filters.type ? { type: filters.type } : {}),
      ...(filters.channel ? { channel: filters.channel } : {}),
      ...(!filters.includeExpired
        ? {
            OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
          }
        : {}),
    };

    const [notifications, total] = await Promise.all([
      client.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      client.notification.count({ where }),
    ]);

    return {
      notifications,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Count unread and non-expired notifications for a recipient.
   */
  async countUnread(
    institutionId: string,
    recipientMembershipId: string,
    tx?: Prisma.TransactionClient
  ): Promise<number> {
    const client = tx ?? prisma;
    return client.notification.count({
      where: {
        institutionId,
        recipientMembershipId,
        isRead: false,
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
    });
  }

  /**
   * Mark a single notification as read.
   */
  async markAsRead(
    institutionId: string,
    id: string,
    recipientMembershipId: string,
    tx?: Prisma.TransactionClient
  ): Promise<Notification | null> {
    const client = tx ?? prisma;
    // We only update if it belongs to the recipient and is currently unread
    const existing = await client.notification.findFirst({
      where: { id, institutionId, recipientMembershipId },
    });
    if (!existing) return null;
    if (existing.isRead) return existing;

    return client.notification.update({
      where: { id },
      data: {
        isRead: true,
        readAt: new Date(),
        deliveryStatus: NotificationDeliveryStatus.SENT,
      },
    });
  }

  /**
   * Mark all unread non-expired notifications as read for a recipient.
   */
  async markAllAsRead(
    institutionId: string,
    recipientMembershipId: string,
    tx?: Prisma.TransactionClient
  ): Promise<number> {
    const client = tx ?? prisma;
    const now = new Date();
    const result = await client.notification.updateMany({
      where: {
        institutionId,
        recipientMembershipId,
        isRead: false,
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      data: {
        isRead: true,
        readAt: now,
        deliveryStatus: NotificationDeliveryStatus.SENT,
      },
    });
    return result.count;
  }

  /**
   * Delete / dismiss a notification.
   */
  async delete(
    institutionId: string,
    id: string,
    recipientMembershipId: string,
    tx?: Prisma.TransactionClient
  ): Promise<boolean> {
    const client = tx ?? prisma;
    const existing = await client.notification.findFirst({
      where: { id, institutionId, recipientMembershipId },
    });
    if (!existing) return false;

    await client.notification.delete({
      where: { id },
    });
    return true;
  }

  /**
   * Check for duplicate notification by type and metadata match.
   */
  async findRecentMatching(
    institutionId: string,
    recipientMembershipId: string,
    type: NotificationType,
    metadataKey: string,
    metadataValue: string,
    windowMinutes: number = 60,
    tx?: Prisma.TransactionClient
  ): Promise<Notification | null> {
    const client = tx ?? prisma;
    const since = new Date(Date.now() - windowMinutes * 60 * 1000);

    return client.notification.findFirst({
      where: {
        institutionId,
        recipientMembershipId,
        type,
        createdAt: { gte: since },
        metadata: {
          path: [metadataKey],
          equals: metadataValue,
        },
      },
    });
  }
}

export const notificationRepository = new NotificationRepository();
