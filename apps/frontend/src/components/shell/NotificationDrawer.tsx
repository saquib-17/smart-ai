import React from 'react';
import {
  X,
  Bell,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Clock,
  BookOpen,
  Megaphone,
  Settings,
} from 'lucide-react';
import { Button, Badge, LoadingState, EmptyState, ErrorState } from '@/components/ui';
import { NotificationItem, NotificationType } from '@/services/notifications.service';

export interface NotificationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  notifications: NotificationItem[];
  unreadCount: number;
  isLoading: boolean;
  isMarkingAll: boolean;
  error: string | null;
  canReceiveNotifications: boolean;
  onRetry: () => void;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
}

const TYPE_META: Record<
  NotificationType,
  { icon: React.ComponentType<{ className?: string }>; tone: 'info' | 'success' | 'warning' | 'primary' }
> = {
  ATTENDANCE: { icon: Clock, tone: 'primary' },
  ATTENDANCE_CORRECTION: { icon: CheckCircle2, tone: 'info' },
  ACADEMIC: { icon: BookOpen, tone: 'info' },
  SYSTEM: { icon: Settings, tone: 'warning' },
  SECURITY: { icon: ShieldCheck, tone: 'warning' },
  ANNOUNCEMENT: { icon: Megaphone, tone: 'success' },
};

function formatRelativeTime(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  const diffSeconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSeconds < 60) return 'Just now';
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  return date.toLocaleDateString();
}

export const NotificationDrawer: React.FC<NotificationDrawerProps> = ({
  isOpen,
  onClose,
  notifications,
  unreadCount,
  isLoading,
  isMarkingAll,
  error,
  canReceiveNotifications,
  onRetry,
  onMarkRead,
  onMarkAllRead,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      <div
        className="fixed inset-0 bg-text-primary/30 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
      />

      <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
        <div className="w-screen max-w-sm bg-surface border-l border-border shadow-modal flex flex-col">
          {/* Header */}
          <div className="p-4 border-b border-border flex items-center justify-between bg-surface-highlight">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-primary" />
              <h3 className="text-sm font-bold text-text-primary">Notifications</h3>
              {unreadCount > 0 && (
                <Badge variant="primary" size="sm">
                  {unreadCount} Unread
                </Badge>
              )}
            </div>
            <Button
              variant="ghost"
              size="xs"
              onClick={onClose}
              aria-label="Close notifications"
            >
              <X className="w-4 h-4" />
            </Button>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-2.5">
            {!canReceiveNotifications ? (
              <EmptyState
                icon={Bell}
                title="Institution Context Required"
                description="In-app notifications are scoped to an active institution membership. Switch to an institution account to view institutional alerts."
              />
            ) : isLoading ? (
              <LoadingState variant="skeleton" rows={4} />
            ) : error ? (
              <ErrorState
                title="Could not load notifications"
                message={error}
                onRetry={onRetry}
              />
            ) : notifications.length === 0 ? (
              <EmptyState
                icon={Bell}
                title="You're all caught up"
                description="No notifications have been delivered to your account yet."
              />
            ) : (
              notifications.map((item) => {
                const meta = TYPE_META[item.type] || {
                  icon: AlertTriangle,
                  tone: 'primary' as const,
                };
                const Icon = meta.icon;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (!item.isRead) {
                        onMarkRead(item.id);
                      }
                    }}
                    className={`w-full text-left p-3 rounded-lg border transition-all ${
                      !item.isRead
                        ? 'bg-primary-subtle/30 border-primary-muted/50 hover:border-primary/50 cursor-pointer'
                        : 'bg-surface border-border hover:bg-surface-subtle cursor-default'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={`w-7 h-7 rounded-md border flex items-center justify-center shrink-0 mt-0.5 ${
                          meta.tone === 'success'
                            ? 'bg-semantic-success-subtle text-semantic-success-text border-semantic-success-border'
                            : meta.tone === 'warning'
                            ? 'bg-semantic-warning-subtle text-semantic-warning-text border-semantic-warning-border'
                            : 'bg-primary-subtle text-primary border-primary-muted/40'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1">
                          <p className="text-xs font-semibold text-text-primary truncate flex items-center gap-1.5">
                            {!item.isRead && (
                              <span
                                className="w-1.5 h-1.5 rounded-full bg-primary shrink-0"
                                aria-label="Unread"
                              />
                            )}
                            <span className="truncate">{item.title}</span>
                          </p>
                          <span className="text-[10px] text-text-muted shrink-0">
                            {formatRelativeTime(item.createdAt)}
                          </span>
                        </div>
                        <p className="text-xs text-text-secondary mt-1 leading-snug">
                          {item.message}
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Footer */}
          <div className="p-3 border-t border-border bg-surface-subtle flex items-center justify-between">
            <Button
              variant="ghost"
              size="xs"
              disabled={!canReceiveNotifications || unreadCount === 0 || isMarkingAll}
              isLoading={isMarkingAll}
              onClick={onMarkAllRead}
              leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
              className="text-text-secondary hover:text-text-primary text-xs"
            >
              Mark all as read
            </Button>
            <span className="text-[10px] text-text-muted">IN_APP Feed</span>
          </div>
        </div>
      </div>
    </div>
  );
};
