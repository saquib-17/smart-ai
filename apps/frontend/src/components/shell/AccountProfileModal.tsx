import React from 'react';
import { Building2, Mail, Phone, ShieldCheck, UserCheck } from 'lucide-react';
import { Dialog, Badge, Avatar, Button } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';

export interface AccountProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AccountProfileModal: React.FC<AccountProfileModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { user, activeMembership, memberships } = useAuth();

  if (!user) return null;

  const fullName = `${user.firstName} ${user.lastName}`.trim();

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title="Account & Tenant Profile"
      description="Authenticated identity and active institutional membership details"
      maxWidth="md"
      footer={
        <Button variant="outline" size="sm" onClick={onClose}>
          Close
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        {/* Identity Summary */}
        <div className="flex items-center gap-3.5 p-3.5 rounded-xl bg-surface-subtle border border-border">
          <Avatar name={fullName} size="lg" status="online" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-sm font-bold text-text-primary truncate">{fullName}</h4>
              <Badge variant={user.isSuperAdmin ? 'primary' : 'success'} size="sm" dot>
                {user.isSuperAdmin ? 'Super Admin' : user.status}
              </Badge>
            </div>
            <p className="text-xs text-text-secondary flex items-center gap-1.5 mt-1 truncate">
              <Mail className="w-3.5 h-3.5 text-text-muted shrink-0" />
              <span className="truncate">{user.email}</span>
            </p>
            {user.phone && (
              <p className="text-xs text-text-secondary flex items-center gap-1.5 mt-0.5">
                <Phone className="w-3.5 h-3.5 text-text-muted shrink-0" />
                <span>{user.phone}</span>
              </p>
            )}
          </div>
        </div>

        {/* Active Institution Context */}
        <div className="flex flex-col gap-2">
          <span className="text-[11px] font-bold text-text-muted uppercase tracking-wider">
            Active Institution Context
          </span>

          {activeMembership ? (
            <div className="p-3.5 rounded-xl bg-surface border border-border flex flex-col gap-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-text-primary flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-primary" />
                  {activeMembership.institutionName}
                </span>
                <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-surface-subtle border border-border text-text-secondary">
                  {activeMembership.institutionCode}
                </span>
              </div>
              <div className="flex items-center justify-between text-text-secondary">
                <span className="flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-text-muted" />
                  Role: <strong className="text-text-primary">{activeMembership.roleName}</strong>
                </span>
                {activeMembership.memberNumber && (
                  <span className="font-mono text-[11px]">#{activeMembership.memberNumber}</span>
                )}
              </div>
              <div className="pt-2 border-t border-border/70 flex items-center justify-between text-[11px] text-text-muted">
                <span className="flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-semantic-success" />
                  Granted Permissions
                </span>
                <span className="font-semibold text-text-primary">
                  {activeMembership.permissions.length}
                </span>
              </div>
            </div>
          ) : (
            <div className="p-3.5 rounded-xl bg-surface-subtle border border-border text-xs text-text-secondary">
              {user.isSuperAdmin
                ? 'Operating in Global Super Admin scope across all platform institutions.'
                : 'No active institution membership is currently bound to this account.'}
            </div>
          )}
        </div>

        {/* All Memberships Summary */}
        {memberships.length > 1 && (
          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] font-bold text-text-muted uppercase tracking-wider">
              All Active Memberships ({memberships.length})
            </span>
            <div className="flex flex-col gap-1.5">
              {memberships.map((m) => (
                <div
                  key={m.id}
                  className="px-3 py-2 rounded-lg bg-surface-subtle border border-border flex items-center justify-between text-xs"
                >
                  <span className="font-medium text-text-primary truncate">{m.institutionName}</span>
                  <Badge variant="outline" size="sm">
                    {m.roleName}
                  </Badge>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
};
