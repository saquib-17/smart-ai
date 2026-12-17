import React, { useState, useEffect } from 'react';
import { ShellHeader } from './ShellHeader';
import { PortalSidebar } from './PortalSidebar';
import { SearchModal } from './SearchModal';
import { NotificationDrawer } from './NotificationDrawer';
import { AccountProfileModal } from './AccountProfileModal';
import { PORTAL_CONFIGS, PortalType } from '@/routes/portalConfig';
import { useNotifications } from '@/hooks/useNotifications';

export interface AppShellProps {
  portal: PortalType;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({ portal, children }) => {
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);

  const {
    notifications,
    unreadCount,
    isLoading: isNotificationsLoading,
    isMarkingAll,
    error: notificationsError,
    canReceiveNotifications,
    fetchNotifications,
    markRead,
    markAllRead,
  } = useNotifications();

  const portalConfig = PORTAL_CONFIGS[portal];

  // Global Cmd+K / Ctrl+K shortcut for quick navigation search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleOpenNotifications = () => {
    setIsNotificationsOpen(true);
    fetchNotifications();
  };

  return (
    <div className="min-h-screen bg-background text-text-primary flex flex-col font-sans">
      {/* Top Header */}
      <ShellHeader
        portalConfig={portalConfig}
        unreadCount={unreadCount}
        onOpenSearch={() => setIsSearchOpen(true)}
        onOpenNotifications={handleOpenNotifications}
        onOpenProfile={() => setIsProfileOpen(true)}
        onToggleMobileNav={() => setIsMobileNavOpen((prev) => !prev)}
      />

      {/* Main Layout Area */}
      <div className="flex-1 flex w-full relative">
        {/* Desktop Sidebar */}
        <div className="hidden lg:block shrink-0">
          <PortalSidebar
            portalConfig={portalConfig}
            className="sticky top-14 h-[calc(100vh-3.5rem)]"
          />
        </div>

        {/* Mobile Navigation Drawer Sheet */}
        {isMobileNavOpen && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <div
              className="fixed inset-0 bg-text-primary/40 backdrop-blur-[2px] transition-opacity"
              onClick={() => setIsMobileNavOpen(false)}
            />
            <div className="fixed inset-y-0 left-0 w-64 max-w-full bg-surface shadow-modal z-50">
              <PortalSidebar
                portalConfig={portalConfig}
                onCloseMobile={() => setIsMobileNavOpen(false)}
                className="h-full"
              />
            </div>
          </div>
        )}

        {/* Primary Content Container */}
        <main className="flex-1 flex flex-col min-w-0 p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto w-full">
          {children}
        </main>
      </div>

      {/* Quick Navigation Search Modal */}
      <SearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        portal={portal}
      />

      {/* Live Notifications Drawer */}
      <NotificationDrawer
        isOpen={isNotificationsOpen}
        onClose={() => setIsNotificationsOpen(false)}
        notifications={notifications}
        unreadCount={unreadCount}
        isLoading={isNotificationsLoading}
        isMarkingAll={isMarkingAll}
        error={notificationsError}
        canReceiveNotifications={canReceiveNotifications}
        onRetry={fetchNotifications}
        onMarkRead={markRead}
        onMarkAllRead={markAllRead}
      />

      {/* Authenticated Account & Tenant Profile Modal */}
      <AccountProfileModal
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
      />
    </div>
  );
};
