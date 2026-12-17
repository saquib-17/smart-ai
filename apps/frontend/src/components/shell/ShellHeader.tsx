import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  Bell,
  Menu,
  Building2,
  ChevronDown,
  User,
  LogOut,
  ShieldCheck,
  Globe,
} from 'lucide-react';
import { Button, Avatar, Badge, Dropdown, DropdownItem } from '@/components/ui';
import { BrandIdentity } from './BrandIdentity';
import { PortalConfig } from '@/routes/portalConfig';
import { useAuth } from '@/context/AuthContext';

export interface ShellHeaderProps {
  portalConfig: PortalConfig;
  unreadCount: number;
  onOpenSearch: () => void;
  onOpenNotifications: () => void;
  onOpenProfile: () => void;
  onToggleMobileNav: () => void;
}

export const ShellHeader: React.FC<ShellHeaderProps> = ({
  portalConfig,
  unreadCount,
  onOpenSearch,
  onOpenNotifications,
  onOpenProfile,
  onToggleMobileNav,
}) => {
  const navigate = useNavigate();
  const { user, activeMembership, memberships, logout, switchInstitution } = useAuth();

  const institutionMenuItems: DropdownItem[] = memberships.map((m) => ({
    id: m.institutionId,
    label: `${m.institutionName} (${m.roleName})`,
    icon: <Building2 className="w-3.5 h-3.5" />,
    onClick: () => {
      switchInstitution(m.institutionId);
    },
  }));

  const userMenuItems: DropdownItem[] = [
    {
      id: 'profile',
      label: 'Personal Profile',
      icon: <User className="w-3.5 h-3.5" />,
      onClick: onOpenProfile,
    },
    {
      id: 'system',
      label: `Tenant: ${activeMembership?.institutionCode || (user?.isSuperAdmin ? 'Global Platform' : 'Unassigned')}`,
      icon: <ShieldCheck className="w-3.5 h-3.5 text-semantic-success" />,
      onClick: onOpenProfile,
    },
    {
      id: 'divider-1',
      label: '',
      divider: true,
    },
    {
      id: 'logout',
      label: 'Sign Out Session',
      icon: <LogOut className="w-3.5 h-3.5 text-semantic-danger" />,
      destructive: true,
      onClick: async () => {
        await logout();
        navigate('/login');
      },
    },
  ];

  const displayName = user
    ? `${user.firstName} ${user.lastName}`
    : portalConfig.title;

  const displaySubtitle = user
    ? user.isSuperAdmin
      ? 'Super Admin'
      : activeMembership?.roleName || 'Authenticated'
    : 'Guest';

  return (
    <header className="sticky top-0 z-30 w-full h-14 bg-surface border-b border-border flex items-center justify-between px-3 sm:px-6 shadow-subtle select-none">
      {/* Left side: Mobile trigger + Brand or Context */}
      <div className="flex items-center gap-3">
        <Button
          variant="ghost"
          size="xs"
          onClick={onToggleMobileNav}
          className="lg:hidden text-text-secondary hover:text-text-primary p-1.5"
          aria-label="Toggle navigation menu"
        >
          <Menu className="w-5 h-5" />
        </Button>

        <div className="lg:hidden">
          <BrandIdentity collapsed={false} />
        </div>

        {/* Portal-specific context badge & real tenant indicator */}
        <div className="hidden lg:flex items-center gap-2.5">
          <Badge
            variant={portalConfig.badgeColor}
            size="md"
            dot
            className="tracking-wide uppercase text-[10px] font-bold"
          >
            {activeMembership?.roleName || portalConfig.badge}
          </Badge>

          {memberships.length > 1 ? (
            <div className="flex items-center pl-2 border-l border-border">
              <Dropdown
                align="left"
                items={institutionMenuItems}
                trigger={
                  <button
                    type="button"
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold text-text-primary bg-surface-subtle hover:bg-surface-muted border border-border transition-colors group cursor-pointer"
                  >
                    <Building2 className="w-3.5 h-3.5 text-text-secondary group-hover:text-primary transition-colors" />
                    <span className="max-w-[200px] truncate">
                      {activeMembership?.institutionName || 'Select Institution'}
                    </span>
                    <ChevronDown className="w-3 h-3 text-text-muted" />
                  </button>
                }
              />
            </div>
          ) : activeMembership ? (
            <div className="flex items-center gap-1.5 pl-2 border-l border-border text-xs font-semibold text-text-primary">
              <Building2 className="w-3.5 h-3.5 text-text-secondary" />
              <span className="max-w-[220px] truncate">{activeMembership.institutionName}</span>
            </div>
          ) : user?.isSuperAdmin ? (
            <div className="flex items-center gap-1.5 pl-2 border-l border-border text-xs font-medium text-text-secondary">
              <Globe className="w-3.5 h-3.5 text-primary" />
              <span>Global Platform Scope</span>
            </div>
          ) : null}
        </div>
      </div>

      {/* Right side: Global Search, Notifications, User profile */}
      <div className="flex items-center gap-2">
        {/* Quick Navigation Search trigger */}
        <button
          type="button"
          onClick={onOpenSearch}
          className="flex items-center gap-2.5 h-8 px-2.5 sm:px-3 rounded-md bg-surface-subtle hover:bg-surface-muted border border-border text-text-secondary hover:text-text-primary text-xs transition-colors shadow-subtle cursor-pointer"
          title="Search navigation routes (Ctrl+K)"
        >
          <Search className="w-3.5 h-3.5 text-text-secondary" />
          <span className="hidden sm:inline-block font-normal">Jump to...</span>
          <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded bg-surface border border-border text-[10px] font-mono text-text-muted">
            ⌘K
          </kbd>
        </button>

        {/* Notifications button */}
        <div className="relative">
          <Button
            variant="outline"
            size="sm"
            onClick={onOpenNotifications}
            className="w-8 h-8 p-0 rounded-md relative text-text-secondary hover:text-text-primary"
            aria-label={unreadCount > 0 ? `View ${unreadCount} unread notifications` : 'View notifications'}
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-primary text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-surface tabular-nums">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </Button>
        </div>

        <div className="h-4 w-px bg-border mx-1" />

        {/* User profile dropdown */}
        <Dropdown
          align="right"
          items={userMenuItems}
          trigger={
            <div className="flex items-center gap-2 p-1 rounded-md hover:bg-surface-subtle transition-colors cursor-pointer group">
              <Avatar
                name={displayName}
                size="sm"
                status="online"
              />
              <div className="hidden xl:flex flex-col text-left leading-none">
                <span className="text-xs font-semibold text-text-primary group-hover:text-primary transition-colors">
                  {displayName}
                </span>
                <span className="text-[10px] text-text-muted mt-0.5">
                  {displaySubtitle}
                </span>
              </div>
              <ChevronDown className="w-3 h-3 text-text-muted group-hover:text-text-primary transition-colors hidden xl:block" />
            </div>
          }
        />
      </div>
    </header>
  );
};
