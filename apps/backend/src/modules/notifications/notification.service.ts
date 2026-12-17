import { Prisma, Notification, NotificationType, NotificationChannel, NotificationDeliveryStatus } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { AppError } from '../../middleware/error-handler';
import { notificationRepository, NotificationFilterOptions } from './notification.repository';

// Prohibited keys for notification metadata to respect database trigger trg_check_notification_integrity
const FORBIDDEN_METADATA_STEMS = [
  'password',
  'secret',
  'token',
  'templateciphertext',
  'biometricvector',
  'facialembedding',
  'encryptionnonce',
  'authenticationtag',
  'authtag',
];

export function sanitizeMetadata(data: any): any {
  if (!data || typeof data !== 'object') return data;
  if (Array.isArray(data)) return data.map(sanitizeMetadata);

  const clean: Record<string, any> = {};
  for (const [key, val] of Object.entries(data)) {
    const norm = key.toLowerCase().replace(/[_\-\s]/g, '');
    const isForbidden = FORBIDDEN_METADATA_STEMS.some((stem) => norm.includes(stem));
    if (!isForbidden) {
      clean[key] = sanitizeMetadata(val);
    }
  }
  return clean;
}

export class NotificationService {
  /**
   * List notifications for authenticated recipient.
   */
  async listUserNotifications(
    institutionId: string,
    recipientMembershipId: string,
    filters: NotificationFilterOptions
  ) {
    return notificationRepository.findMany(institutionId, recipientMembershipId, filters);
  }

  /**
   * Get single notification by ID (verifying ownership).
   */
  async getNotificationById(
    institutionId: string,
    id: string,
    recipientMembershipId: string
  ): Promise<Notification> {
    const notification = await notificationRepository.findById(institutionId, id);
    if (!notification) {
      throw AppError.notFound('Notification not found', 'NOTIFICATION_NOT_FOUND');
    }

    if (notification.recipientMembershipId !== recipientMembershipId) {
      throw AppError.forbidden('You can only access your own notifications', 'ACCESS_DENIED');
    }

    return notification;
  }

  /**
   * Get count of unread, non-expired notifications.
   */
  async getUnreadCount(institutionId: string, recipientMembershipId: string): Promise<number> {
    return notificationRepository.countUnread(institutionId, recipientMembershipId);
  }

  /**
   * Mark a single notification as read.
   */
  async markAsRead(
    institutionId: string,
    id: string,
    recipientMembershipId: string
  ): Promise<Notification> {
    const notification = await this.getNotificationById(institutionId, id, recipientMembershipId);
    if (notification.isRead) {
      return notification;
    }

    const updated = await notificationRepository.markAsRead(institutionId, id, recipientMembershipId);
    if (!updated) {
      throw AppError.notFound('Notification not found', 'NOTIFICATION_NOT_FOUND');
    }
    return updated;
  }

  /**
   * Mark all unread notifications as read.
   */
  async markAllAsRead(institutionId: string, recipientMembershipId: string): Promise<{ count: number }> {
    const count = await notificationRepository.markAllAsRead(institutionId, recipientMembershipId);
    return { count };
  }

  /**
   * Delete / dismiss a notification.
   */
  async deleteNotification(
    institutionId: string,
    id: string,
    recipientMembershipId: string
  ): Promise<void> {
    // Confirm ownership first
    await this.getNotificationById(institutionId, id, recipientMembershipId);

    const deleted = await notificationRepository.delete(institutionId, id, recipientMembershipId);
    if (!deleted) {
      throw AppError.notFound('Notification not found', 'NOTIFICATION_NOT_FOUND');
    }
  }

  /**
   * Reusable internal method to create and send a notification.
   */
  async sendNotification(
    input: {
      institutionId: string;
      recipientMembershipId: string;
      title: string;
      message: string;
      type: NotificationType;
      channel?: NotificationChannel;
      expiresAt?: Date | null;
      metadata?: Record<string, any>;
      dedupeKey?: string;
      dedupeValue?: string;
      dedupeWindowMinutes?: number;
    },
    tx?: Prisma.TransactionClient
  ): Promise<Notification | null> {
    const client = tx ?? prisma;

    // 1. Verify recipient belongs to the institution
    const membership = await client.institutionMembership.findFirst({
      where: {
        id: input.recipientMembershipId,
        institutionId: input.institutionId,
      },
    });

    if (!membership) {
      // Avoid failing transaction if recipient membership doesn't match; log and return null
      console.warn(
        `[NotificationService] Recipient membership ${input.recipientMembershipId} not found in institution ${input.institutionId}`
      );
      return null;
    }

    // 2. Check for deduplication if requested
    if (input.dedupeKey && input.dedupeValue) {
      const recent = await notificationRepository.findRecentMatching(
        input.institutionId,
        input.recipientMembershipId,
        input.type,
        input.dedupeKey,
        input.dedupeValue,
        input.dedupeWindowMinutes ?? 60,
        tx
      );
      if (recent) {
        return recent; // Duplicate prevented
      }
    }

    // 3. Sanitize metadata to avoid trigger violations
    const cleanMeta = input.metadata ? sanitizeMetadata(input.metadata) : undefined;

    // 4. Create notification
    return notificationRepository.create(
      {
        institutionId: input.institutionId,
        recipientMembershipId: input.recipientMembershipId,
        title: input.title,
        message: input.message,
        type: input.type,
        channel: input.channel ?? NotificationChannel.IN_APP,
        deliveryStatus: NotificationDeliveryStatus.SENT,
        expiresAt: input.expiresAt,
        metadata: cleanMeta,
      },
      tx
    );
  }

  // --- Domain Event Helpers ---

  async notifyAttendanceMarked(
    institutionId: string,
    studentMembershipId: string,
    sessionTitle: string,
    status: string,
    attendanceRecordId: string,
    tx?: Prisma.TransactionClient
  ) {
    return this.sendNotification(
      {
        institutionId,
        recipientMembershipId: studentMembershipId,
        title: 'Attendance Recorded',
        message: `Your attendance for "${sessionTitle}" was marked as ${status}.`,
        type: NotificationType.ATTENDANCE,
        metadata: { attendanceRecordId, status },
        dedupeKey: 'attendanceRecordId',
        dedupeValue: attendanceRecordId,
      },
      tx
    );
  }

  async notifyCorrectionRequested(
    institutionId: string,
    reviewerMembershipIds: string[],
    studentName: string,
    sessionTitle: string,
    requestId: string,
    tx?: Prisma.TransactionClient
  ) {
    const promises = reviewerMembershipIds.map((reviewerId) =>
      this.sendNotification(
        {
          institutionId,
          recipientMembershipId: reviewerId,
          title: 'Attendance Correction Requested',
          message: `${studentName} submitted an attendance correction request for "${sessionTitle}".`,
          type: NotificationType.ATTENDANCE_CORRECTION,
          metadata: { requestId },
          dedupeKey: 'requestId',
          dedupeValue: requestId,
        },
        tx
      )
    );
    return Promise.all(promises);
  }

  async notifyCorrectionDecision(
    institutionId: string,
    studentMembershipId: string,
    decision: 'APPROVED' | 'REJECTED',
    sessionTitle: string,
    remarks?: string | null,
    requestId?: string,
    tx?: Prisma.TransactionClient
  ) {
    const isApproved = decision === 'APPROVED';
    const title = isApproved ? 'Attendance Correction Approved' : 'Attendance Correction Rejected';
    const remarkText = remarks ? ` Remarks: ${remarks}` : '';
    const message = isApproved
      ? `Your correction request for "${sessionTitle}" was approved.${remarkText}`
      : `Your correction request for "${sessionTitle}" was rejected.${remarkText}`;

    return this.sendNotification(
      {
        institutionId,
        recipientMembershipId: studentMembershipId,
        title,
        message,
        type: NotificationType.ATTENDANCE_CORRECTION,
        metadata: { requestId, decision },
        dedupeKey: 'decisionRequestId',
        dedupeValue: `${requestId}_${decision}`,
      },
      tx
    );
  }

  async notifySecurityEvent(
    institutionId: string,
    recipientMembershipId: string,
    title: string,
    message: string,
    metadata?: Record<string, any>,
    tx?: Prisma.TransactionClient
  ) {
    return this.sendNotification(
      {
        institutionId,
        recipientMembershipId,
        title,
        message,
        type: NotificationType.SECURITY,
        metadata,
      },
      tx
    );
  }

  async notifyAcademicAnnouncement(
    institutionId: string,
    recipientMembershipIds: string[],
    title: string,
    message: string,
    tx?: Prisma.TransactionClient
  ) {
    const promises = recipientMembershipIds.map((id) =>
      this.sendNotification(
        {
          institutionId,
          recipientMembershipId: id,
          title,
          message,
          type: NotificationType.ACADEMIC,
        },
        tx
      )
    );
    return Promise.all(promises);
  }
}

export const notificationService = new NotificationService();
