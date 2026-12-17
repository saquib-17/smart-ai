import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { BrandIdentity } from '@/components/shell/BrandIdentity';
import { Button, Input, Badge } from '@/components/ui';
import { ShieldCheck, Lock, Mail, AlertCircle, CheckCircle2, ArrowRight, UserCheck, Building2, GraduationCap, Sparkles } from 'lucide-react';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, isLoading } = useAuth();

  const routeState = location.state as {
    from?: { pathname: string };
    registeredEmail?: string;
    registeredMessage?: string;
  } | null;

  const [email, setEmail] = useState(routeState?.registeredEmail || '');
  const [password, setPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const successMessage = routeState?.registeredMessage || null;

  const demoAccounts = [
    {
      role: 'Super Admin',
      email: 'superadmin@smartai.internal',
      icon: ShieldCheck,
      badge: 'Platform',
      badgeColor: 'primary' as const,
    },
    {
      role: 'Institution Admin',
      email: 'admin.apex@smartai.internal',
      icon: Building2,
      badge: 'Apex Tech',
      badgeColor: 'info' as const,
    },
    {
      role: 'Faculty / Teacher',
      email: 'dr.sharma@smartai.internal',
      icon: GraduationCap,
      badge: 'Apex & Metro',
      badgeColor: 'success' as const,
    },
    {
      role: 'Student',
      email: 'aryan.verma@smartai.internal',
      icon: UserCheck,
      badge: 'Apex Tech',
      badgeColor: 'warning' as const,
    },
  ];

  const handleAutofill = (accEmail: string) => {
    setEmail(accEmail);
    setPassword('SmartAI@2026!');
    setErrorMessage(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setErrorMessage('Please enter both email and password.');
      return;
    }

    setErrorMessage(null);

    try {
      const result = await login(email.trim(), password);

      // Determine user's default portal path
      const resolvedMembership = result.activeMembership || result.memberships[0];
      const roleCode = resolvedMembership?.roleCode;
      const targetPortal = result.user.isSuperAdmin
        ? '/super-admin'
        : roleCode === 'INSTITUTION_ADMIN'
        ? '/institution'
        : roleCode === 'TEACHER'
        ? '/teacher'
        : roleCode === 'STUDENT'
        ? '/student'
        : '/';

      const fromPath = (location.state as { from?: { pathname: string } })?.from?.pathname;
      if (
        fromPath &&
        fromPath !== '/login' &&
        targetPortal !== '/' &&
        fromPath.startsWith(targetPortal)
      ) {
        navigate(fromPath, { replace: true });
        return;
      }

      navigate(targetPortal, { replace: true });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Invalid credentials or connection error.';
      setErrorMessage(msg);
    }
  };

  return (
    <div className="min-h-screen bg-background text-text-primary flex flex-col justify-between p-4 sm:p-8">
      {/* Top Header */}
      <header className="w-full max-w-5xl mx-auto flex items-center justify-between pb-6 border-b border-border/80">
        <BrandIdentity edition="Academic SaaS Platform" />
        <Badge variant="outline" size="sm">
          Stage 2: Auth Integration
        </Badge>
      </header>

      {/* Main Login Card Container */}
      <main className="w-full max-w-md mx-auto my-auto py-8">
        <div className="p-6 sm:p-8 rounded-2xl bg-surface border border-border shadow-modal flex flex-col gap-5">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-primary-subtle text-primary border border-primary-muted/50 text-xs font-semibold mb-3">
              <Sparkles className="w-3.5 h-3.5" /> Multi-Tenant Authentication
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-text-primary">
              Sign In to SmartAI 2.0
            </h1>
            <p className="text-xs text-text-secondary mt-1">
              Enter your institutional credentials to access your authorized portal.
            </p>
          </div>

          {/* Success Banner after Registration */}
          {successMessage && !errorMessage && (
            <div className="p-3 rounded-lg bg-semantic-success-subtle border border-semantic-success-border text-semantic-success-text text-xs flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-semantic-success" />
              <div className="flex-1 font-medium leading-snug">{successMessage}</div>
            </div>
          )}

          {/* Error Banner */}
          {errorMessage && (
            <div className="p-3 rounded-lg bg-semantic-danger-subtle border border-semantic-danger-border text-semantic-danger-text text-xs flex items-start gap-2.5 animate-fadeIn">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-semantic-danger" />
              <div className="flex-1 font-medium leading-snug">{errorMessage}</div>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <Input
              label="Email Address"
              type="email"
              placeholder="name@university.edu"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              leftIcon={<Mail className="w-4 h-4" />}
              autoComplete="email"
              autoFocus
              required
            />

            <Input
              label="Password"
              type="password"
              placeholder="••••••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              leftIcon={<Lock className="w-4 h-4" />}
              autoComplete="current-password"
              required
            />

            <Button
              type="submit"
              variant="primary"
              size="md"
              isLoading={isLoading}
              className="w-full justify-center mt-2 font-semibold shadow-card"
              rightIcon={<ArrowRight className="w-4 h-4" />}
            >
              Sign In to Portal
            </Button>
          </form>

          <div className="text-center text-xs text-text-secondary">
            New to SmartAI 2.0?{' '}
            <Link to="/register" className="font-semibold text-primary hover:underline">
              Create an account
            </Link>
          </div>

          {/* Demo Credentials Quick-Select Panel */}
          <div className="pt-4 border-t border-border flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-text-muted uppercase tracking-wider">
                Demo Accounts (Default Pass: SmartAI@2026!)
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {demoAccounts.map((acc, idx) => {
                const Icon = acc.icon;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleAutofill(acc.email)}
                    className="flex flex-col p-2.5 rounded-lg border border-border bg-surface-subtle hover:bg-surface hover:border-primary/40 transition-all text-left group cursor-pointer"
                  >
                    <div className="flex items-center justify-between w-full mb-1">
                      <Icon className="w-3.5 h-3.5 text-text-secondary group-hover:text-primary transition-colors" />
                      <Badge variant={acc.badgeColor} size="sm">
                        {acc.badge}
                      </Badge>
                    </div>
                    <span className="text-xs font-bold text-text-primary group-hover:text-primary transition-colors truncate">
                      {acc.role}
                    </span>
                    <span className="text-[10px] text-text-muted font-mono truncate">
                      {acc.email}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="w-full max-w-5xl mx-auto pt-6 border-t border-border/80 flex flex-col sm:flex-row items-center justify-between text-xs text-text-secondary gap-2">
        <span>SmartAI 2.0 — Enterprise Identity & Access Management</span>
        <span>Argon2id & Opaque Token Rotation Active</span>
      </footer>
    </div>
  );
};
