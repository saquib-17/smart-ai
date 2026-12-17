import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { BrandIdentity } from './BrandIdentity';
import { Button } from '@/components/ui';
import { PortalConfig } from '@/routes/portalConfig';

export interface PortalSidebarProps {
  portalConfig: PortalConfig;
  collapsed?: boolean;
  onCloseMobile?: () => void;
  className?: string;
}

export const PortalSidebar: React.FC<PortalSidebarProps> = ({
  portalConfig,
  collapsed = false,
  onCloseMobile,
  className,
}) => {
  const navigate = useNavigate();

  return (
    <aside
      className={cn(
        'h-full flex flex-col justify-between bg-surface border-r border-border select-none transition-all duration-200',
        collapsed ? 'w-16' : 'w-64',
        className
      )}
    >
      {/* Top Header / Brand */}
      <div className="flex flex-col">
        <div className="h-14 flex items-center px-4 border-b border-border">
          <NavLink to="/" className="flex items-center focus:outline-none">
            <BrandIdentity collapsed={collapsed} />
          </NavLink>
        </div>

        {/* Optional Portal Fast Action (e.g. Teacher "Launch Session", Student "Check In") */}
        {portalConfig.quickAction && !collapsed && (
          <div className="p-3 border-b border-border/70 bg-surface-subtle/50">
            <Button
              variant="primary"
              size="sm"
              className="w-full justify-center shadow-card font-semibold text-xs tracking-wide"
              leftIcon={<portalConfig.quickAction.icon className="w-3.5 h-3.5" />}
              onClick={() => {
                if (portalConfig.quickAction?.targetPath) {
                  navigate(portalConfig.quickAction.targetPath);
                }
                onCloseMobile?.();
              }}
            >
              {portalConfig.quickAction.label}
            </Button>
          </div>
        )}

        {/* Primary Navigation Links */}
        <nav className="p-3 flex flex-col gap-1 overflow-y-auto" aria-label="Portal Navigation">
          <span className="text-[10px] font-bold text-text-muted tracking-wider uppercase px-2.5 py-1 mb-0.5">
            {collapsed ? '•••' : 'Main Menu'}
          </span>

          {portalConfig.primaryNav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.id}
                to={item.path}
                end={item.path === portalConfig.basePath}
                onClick={onCloseMobile}
                className={({ isActive }: { isActive: boolean }) =>
                  cn(
                    'flex items-center gap-2.5 px-3 py-2 rounded-md text-xs font-medium transition-all group relative cursor-pointer',
                    isActive
                      ? 'bg-primary-subtle text-primary font-semibold border border-primary-muted/40 shadow-subtle'
                      : 'text-text-secondary hover:text-text-primary hover:bg-surface-subtle'
                  )
                }
              >
                <Icon
                  className={cn(
                    'w-4 h-4 shrink-0 transition-colors',
                    'group-hover:text-primary'
                  )}
                />
                {!collapsed && (
                  <div className="flex items-center justify-between flex-1 truncate">
                    <span className="truncate">{item.label}</span>
                    {item.badge && (
                      <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-surface border border-border text-text-secondary shrink-0">
                        {item.badge}
                      </span>
                    )}
                  </div>
                )}
              </NavLink>
            );
          })}
        </nav>
      </div>

      {/* Bottom Section: Secondary Nav & Portal Switcher */}
      <div className="p-3 border-t border-border flex flex-col gap-2 bg-surface-subtle/40">
        {portalConfig.secondaryNav && (
          <div className="flex flex-col gap-1 mb-1">
            {portalConfig.secondaryNav.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.id}
                  to={item.path}
                  onClick={onCloseMobile}
                  className="flex items-center gap-2.5 px-3 py-1.5 rounded-md text-xs font-medium text-text-secondary hover:text-text-primary hover:bg-surface-subtle transition-colors cursor-pointer"
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </NavLink>
              );
            })}
          </div>
        )}

        {/* Fast Switcher between portals for demo & architectural inspection */}
        {!collapsed && (
          <div className="pt-2 border-t border-border/80">
            <span className="text-[10px] font-bold text-text-muted uppercase tracking-wider block px-1 mb-1.5">
              Switch Portal View
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  navigate('/super-admin');
                  onCloseMobile?.();
                }}
                className={cn(
                  'px-2 py-1.5 text-[11px] font-medium rounded border text-left transition-colors cursor-pointer',
                  portalConfig.type === 'super-admin'
                    ? 'bg-primary-subtle text-primary border-primary-muted font-semibold'
                    : 'bg-surface text-text-secondary border-border hover:bg-surface-subtle'
                )}
              >
                Super Admin
              </button>
              <button
                type="button"
                onClick={() => {
                  navigate('/institution');
                  onCloseMobile?.();
                }}
                className={cn(
                  'px-2 py-1.5 text-[11px] font-medium rounded border text-left transition-colors cursor-pointer',
                  portalConfig.type === 'institution'
                    ? 'bg-primary-subtle text-primary border-primary-muted font-semibold'
                    : 'bg-surface text-text-secondary border-border hover:bg-surface-subtle'
                )}
              >
                Institution
              </button>
              <button
                type="button"
                onClick={() => {
                  navigate('/teacher');
                  onCloseMobile?.();
                }}
                className={cn(
                  'px-2 py-1.5 text-[11px] font-medium rounded border text-left transition-colors cursor-pointer',
                  portalConfig.type === 'teacher'
                    ? 'bg-primary-subtle text-primary border-primary-muted font-semibold'
                    : 'bg-surface text-text-secondary border-border hover:bg-surface-subtle'
                )}
              >
                Teacher
              </button>
              <button
                type="button"
                onClick={() => {
                  navigate('/student');
                  onCloseMobile?.();
                }}
                className={cn(
                  'px-2 py-1.5 text-[11px] font-medium rounded border text-left transition-colors cursor-pointer',
                  portalConfig.type === 'student'
                    ? 'bg-primary-subtle text-primary border-primary-muted font-semibold'
                    : 'bg-surface text-text-secondary border-border hover:bg-surface-subtle'
                )}
              >
                Student
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
