import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { PortalRole } from '@/types/auth';
import { LoadingState, Button, Badge } from '@/components/ui';
import { ShieldAlert, ArrowLeft } from 'lucide-react';

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: PortalRole[];
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  allowedRoles,
}) => {
  const { isAuthenticated, isLoading, hasRole, defaultPortalPath, user, activeMembership } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-6">
        <LoadingState message="Validating authentication & tenant credentials..." />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Check RBAC permissions for requested portal
  if (allowedRoles && allowedRoles.length > 0) {
    const isAuthorized = allowedRoles.some((role) => hasRole(role));

    if (!isAuthorized) {
      return (
        <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6 text-center">
          <div className="w-full max-w-md p-6 rounded-2xl bg-surface border border-border shadow-modal flex flex-col items-center">
            <div className="w-12 h-12 rounded-xl bg-semantic-danger-subtle border border-semantic-danger-border flex items-center justify-center text-semantic-danger mb-4">
              <ShieldAlert className="w-6 h-6" />
            </div>

            <Badge variant="danger" size="md">
              Access Denied (403)
            </Badge>

            <h2 className="text-lg font-bold text-text-primary mt-3">
              Unauthorized Portal Access
            </h2>

            <p className="text-xs text-text-secondary mt-2 leading-relaxed">
              Your active membership (<strong>{activeMembership?.roleName || (user?.isSuperAdmin ? 'Super Admin' : 'Unknown')}</strong>) does not have authorization to view this portal.
            </p>

            <div className="w-full pt-4 mt-4 border-t border-border flex flex-col gap-2">
              <Button
                variant="primary"
                size="sm"
                className="w-full justify-center"
                onClick={() => {
                  window.location.href = defaultPortalPath;
                }}
                leftIcon={<ArrowLeft className="w-3.5 h-3.5" />}
              >
                Return to My Authorized Portal
              </Button>
            </div>
          </div>
        </div>
      );
    }
  }

  return <>{children}</>;
};
