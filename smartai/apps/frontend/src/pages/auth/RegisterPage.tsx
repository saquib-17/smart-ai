import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { BrandIdentity } from '@/components/shell/BrandIdentity';
import { Button, Input, Badge } from '@/components/ui';
import { Lock, Mail, User, Phone, AlertCircle, ArrowRight, Sparkles } from 'lucide-react';

export const RegisterPage: React.FC = () => {
  const navigate = useNavigate();
  const { register, isLoading } = useAuth();

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const validatePassword = (value: string): string | null => {
    if (value.length < 8) return 'Password must be at least 8 characters long.';
    if (!/[A-Z]/.test(value)) return 'Password must contain at least one uppercase letter.';
    if (!/[a-z]/.test(value)) return 'Password must contain at least one lowercase letter.';
    if (!/[0-9]/.test(value)) return 'Password must contain at least one number.';
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!firstName.trim() || !lastName.trim() || !email.trim() || !password) {
      setErrorMessage('Please fill in all required fields.');
      return;
    }

    const passwordError = validatePassword(password);
    if (passwordError) {
      setErrorMessage(passwordError);
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }

    setErrorMessage(null);

    try {
      await register({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        password,
        ...(phone.trim() ? { phone: phone.trim() } : {}),
      });

      navigate('/login', {
        replace: true,
        state: {
          registeredEmail: email.trim(),
          registeredMessage: 'Account created successfully! Sign in with your new credentials.',
        },
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to register. Please try again.';
      setErrorMessage(msg);
    }
  };

  return (
    <div className="min-h-screen bg-background text-text-primary flex flex-col justify-between p-4 sm:p-8">
      <header className="w-full max-w-5xl mx-auto flex items-center justify-between pb-6 border-b border-border/80">
        <Link to="/" className="focus:outline-none">
          <BrandIdentity edition="Academic SaaS Platform" />
        </Link>
        <Badge variant="outline" size="sm">
          Account Registration
        </Badge>
      </header>

      <main className="w-full max-w-md mx-auto my-auto py-8">
        <div className="p-6 sm:p-8 rounded-2xl bg-surface border border-border shadow-modal flex flex-col gap-5">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-primary-subtle text-primary border border-primary-muted/50 text-xs font-semibold mb-3">
              <Sparkles className="w-3.5 h-3.5" /> Create SmartAI Account
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-text-primary">
              Register New User
            </h1>
            <p className="text-xs text-text-secondary mt-1">
              Create your account first, then sign in. Institution roles are granted by your administrator.
            </p>
          </div>

          {errorMessage && (
            <div className="p-3 rounded-lg bg-semantic-danger-subtle border border-semantic-danger-border text-semantic-danger-text text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-semantic-danger" />
              <div className="flex-1 font-medium leading-snug">{errorMessage}</div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="First Name"
                type="text"
                placeholder="Jane"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                leftIcon={<User className="w-4 h-4" />}
                autoFocus
                required
              />
              <Input
                label="Last Name"
                type="text"
                placeholder="Doe"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                leftIcon={<User className="w-4 h-4" />}
                required
              />
            </div>

            <Input
              label="Email Address"
              type="email"
              placeholder="name@gmail.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              leftIcon={<Mail className="w-4 h-4" />}
              autoComplete="email"
              required
            />

            <Input
              label="Phone (Optional)"
              type="tel"
              placeholder="+91 9876543210"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              leftIcon={<Phone className="w-4 h-4" />}
              autoComplete="tel"
            />

            <Input
              label="Password"
              type="password"
              placeholder="••••••••••••"
              helperText="Min 8 chars with uppercase, lowercase, and a number."
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              leftIcon={<Lock className="w-4 h-4" />}
              autoComplete="new-password"
              required
            />

            <Input
              label="Confirm Password"
              type="password"
              placeholder="••••••••••••"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              leftIcon={<Lock className="w-4 h-4" />}
              autoComplete="new-password"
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
              Create Account
            </Button>
          </form>

          <div className="pt-3 border-t border-border text-center text-xs text-text-secondary">
            Already have an account?{' '}
            <Link to="/login" className="font-semibold text-primary hover:underline">
              Sign in here
            </Link>
          </div>
        </div>
      </main>

      <footer className="w-full max-w-5xl mx-auto pt-6 border-t border-border/80 flex flex-col sm:flex-row items-center justify-between text-xs text-text-secondary gap-2">
        <span>SmartAI 2.0 — Enterprise Identity & Access Management</span>
        <span>Argon2id & Opaque Token Rotation Active</span>
      </footer>
    </div>
  );
};
