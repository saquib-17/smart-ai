import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ShieldAlert,
  Building2,
  GraduationCap,
  UserCheck,
  ArrowRight,
  Sparkles,
  Server,
  Layers,
  CheckCircle2,
  LogIn,
  LogOut,
  User,
} from 'lucide-react';
import { Badge, Button, SectionHeader } from '@/components/ui';
import { BrandIdentity } from '@/components/shell/BrandIdentity';
import { useAuth } from '@/context/AuthContext';

export const PortalGateway: React.FC = () => {
  const navigate = useNavigate();
  const { user, isAuthenticated, activeMembership, logout, defaultPortalPath } = useAuth();

  const portals = [
    {
      id: 'super-admin',
      title: 'Super Admin Portal',
      role: 'Platform Operations & SaaS Governance',
      description:
        'Platform-level multi-tenant management, institution provisioning, global audit telemetry, and tenant isolation policies.',
      icon: ShieldAlert,
      badge: 'Super Admin',
      badgeColor: 'primary' as const,
      route: '/super-admin',
      highlights: ['Multi-Tenant Provisioning', 'Platform Health & Logs', 'Global System Metrics'],
    },
    {
      id: 'institution',
      title: 'Institution Admin Console',
      role: 'Academic Operations & Institutional Intelligence',
      description:
        'Manage academic hierarchies, departments, courses, faculty assignments, student rosters, and institutional attendance compliance.',
      icon: Building2,
      badge: 'Institution Admin',
      badgeColor: 'info' as const,
      route: '/institution',
      highlights: ['Faculties & Programs', 'Staff & Student Rosters', 'Attendance Policy & Export'],
    },
    {
      id: 'teacher',
      title: 'Faculty Cockpit',
      role: 'Classroom Productivity & Attendance Engine',
      description:
        'Fast-action teaching workflow: initiate dynamic QR sessions, enforce GPS geofencing and facial verification, and track attendance live.',
      icon: GraduationCap,
      badge: 'Teacher Portal',
      badgeColor: 'success' as const,
      route: '/teacher',
      highlights: ['Multi-Factor Session Launcher', 'Live Presence Ticker', 'Course Attendance Rosters'],
    },
    {
      id: 'student',
      title: 'Student Portal',
      role: 'Personal Academic Experience & Attendance Check-in',
      description:
        'Approachable student portal: check into active sessions, view subject-wise attendance rings, track history, and file correction requests.',
      icon: UserCheck,
      badge: 'Student Portal',
      badgeColor: 'warning' as const,
      route: '/student',
      highlights: ['One-Tap Session Check-in', 'Subject Attendance Rings', 'Correction Dispute Requests'],
    },
  ];

  return (
    <div className="min-h-screen bg-background text-text-primary flex flex-col items-center justify-between p-4 sm:p-8">
      {/* Top Bar */}
      <header className="w-full max-w-6xl flex items-center justify-between pb-6 border-b border-border/80">
        <BrandIdentity edition="Academic SaaS Platform" />
        <div className="flex items-center gap-3">
          {isAuthenticated ? (
            <div className="flex items-center gap-2.5">
              <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-surface border border-border text-xs">
                <User className="w-3.5 h-3.5 text-primary" />
                <span className="font-semibold text-text-primary">
                  {user?.firstName} {user?.lastName}
                </span>
                <span className="text-text-muted">
                  ({user?.isSuperAdmin ? 'Super Admin' : activeMembership?.roleName || 'User'})
                </span>
              </div>
              {defaultPortalPath !== '/' && (
                <Button
                  variant="primary"
                  size="xs"
                  onClick={() => navigate(defaultPortalPath)}
                >
                  Go to Portal
                </Button>
              )}
              <Button
                variant="outline"
                size="xs"
                onClick={() => logout()}
                leftIcon={<LogOut className="w-3.5 h-3.5" />}
              >
                Sign Out
              </Button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate('/register')}
              >
                Create Account
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => navigate('/login')}
                leftIcon={<LogIn className="w-3.5 h-3.5" />}
              >
                Sign In to SmartAI
              </Button>
            </div>
          )}
        </div>
      </header>

      {/* Main Hero & Portal Grid */}
      <main className="w-full max-w-6xl my-auto py-10 flex flex-col items-center">
        {isAuthenticated && !user?.isSuperAdmin && !activeMembership && (
          <div className="w-full mb-8 p-4 rounded-xl bg-semantic-warning-subtle border border-semantic-warning-border text-semantic-warning-text text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="font-bold text-sm">No Active Institution Membership Assigned</p>
              <p className="mt-0.5 text-text-secondary">
                Your account (<strong>{user?.email}</strong>) is registered and signed in, but an Institution Admin must assign you a role before you can open a portal. To preview the role dashboards right away, sign out and use one of the demo accounts on the Sign In page.
              </p>
            </div>
            <Button
              variant="outline"
              size="xs"
              className="shrink-0"
              onClick={async () => {
                await logout();
                navigate('/login');
              }}
            >
              Switch to Demo Account
            </Button>
          </div>
        )}

        {/* Title & Direction Announcement */}
        <div className="text-center max-w-2xl mb-12">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary-subtle text-primary border border-primary-muted/50 text-xs font-semibold mb-4">
            <Sparkles className="w-3.5 h-3.5" /> Distinctive Academic SaaS Identity
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-text-primary">
            Next-Gen Multi-Modal Attendance Platform
          </h1>
          <p className="text-sm text-text-secondary mt-3 leading-relaxed">
            SmartAI 2.0 unifies multi-tenant governance, academic hierarchy, and biometric
            verification into four purposefully crafted user experiences.
          </p>
        </div>

        {/* 4 Portals Cards */}
        <div className="w-full grid grid-cols-1 md:grid-cols-2 gap-5 mb-10">
          {portals.map((p) => {
            const Icon = p.icon;
            return (
              <div
                key={p.id}
                onClick={() => navigate(p.route)}
                className="group p-6 rounded-xl bg-surface border border-border shadow-card hover:border-border-strong hover:shadow-elevated transition-all flex flex-col justify-between cursor-pointer"
              >
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <div className="w-10 h-10 rounded-lg bg-surface-subtle border border-border flex items-center justify-center text-text-primary group-hover:text-primary group-hover:bg-primary-subtle group-hover:border-primary-muted transition-colors">
                      <Icon className="w-5 h-5" />
                    </div>
                    <Badge variant={p.badgeColor} size="md">
                      {p.badge}
                    </Badge>
                  </div>

                  <h2 className="text-lg font-bold text-text-primary group-hover:text-primary transition-colors">
                    {p.title}
                  </h2>
                  <p className="text-xs font-semibold text-text-secondary mt-0.5 mb-2">
                    {p.role}
                  </p>
                  <p className="text-xs text-text-secondary leading-relaxed mb-4">
                    {p.description}
                  </p>

                  <div className="flex flex-wrap gap-1.5 pt-3 border-t border-border/70">
                    {p.highlights.map((h, i) => (
                      <span
                        key={i}
                        className="text-[10px] font-medium px-2 py-0.5 rounded bg-surface-subtle text-text-secondary border border-border"
                      >
                        {h}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-6 pt-3 flex items-center justify-between text-xs font-semibold text-primary">
                  <span>Enter Application Shell</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </div>
              </div>
            );
          })}
        </div>

        {/* System Architecture Indicators */}
        <div className="w-full rounded-xl bg-surface border border-border p-5 shadow-subtle">
          <SectionHeader
            title="Design System & Core Architecture Specifications"
            subtitle="Stage 2: Full Authentication Integration Active"
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs mt-3">
            <div className="p-3 rounded-lg bg-surface-subtle border border-border flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-semantic-success shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-text-primary">RBAC Route Guards</p>
                <p className="text-text-secondary text-[11px] mt-0.5">
                  Universal route protection with 403 barriers and silent token refresh.
                </p>
              </div>
            </div>
            <div className="p-3 rounded-lg bg-surface-subtle border border-border flex items-start gap-2.5">
              <Server className="w-4 h-4 text-primary shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-text-primary">Multi-Tenant Context</p>
                <p className="text-text-secondary text-[11px] mt-0.5">
                  Automatic x-institution-id header injection and tenant switching.
                </p>
              </div>
            </div>
            <div className="p-3 rounded-lg bg-surface-subtle border border-border flex items-start gap-2.5">
              <Layers className="w-4 h-4 text-semantic-info shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-text-primary">Rotating Refresh Tokens</p>
                <p className="text-text-secondary text-[11px] mt-0.5">
                  Argon2id hashing, opaque tokens, and single-use replay protection.
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="w-full max-w-6xl pt-6 border-t border-border/80 flex flex-col sm:flex-row items-center justify-between text-xs text-text-secondary gap-2">
        <span>SmartAI 2.0 — Enterprise Academic Attendance Architecture</span>
        <span>Node.js Modular Monolith & Python AI Service</span>
      </footer>
    </div>
  );
};
