import React, { useState, useEffect } from 'react';
import { AlertCircle } from 'lucide-react';
import { Dialog, Input, Button, Badge } from '@/components/ui';
import { ApiError } from '@/lib/api';
import {
  institutionsService,
  InstitutionItem,
} from '@/services/institutions.service';

export interface CreateInstitutionDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (created: InstitutionItem) => void;
}

export const CreateInstitutionDialog: React.FC<CreateInstitutionDialogProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [slug, setSlug] = useState('');
  const [emailDomain, setEmailDomain] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [country, setCountry] = useState('India');
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setName('');
      setCode('');
      setSlug('');
      setEmailDomain('');
      setCity('');
      setState('');
      setCountry('India');
      setTimezone('Asia/Kolkata');
      setError(null);
    }
  }, [isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedCode = code.trim().toUpperCase();
    const trimmedSlug = slug.trim().toLowerCase();

    if (trimmedName.length < 2) {
      setError('Institution name must be at least 2 characters.');
      return;
    }
    if (trimmedCode.length < 2 || trimmedCode.length > 32) {
      setError('Institution code must be between 2 and 32 characters.');
      return;
    }
    if (trimmedSlug && !/^[a-z0-9-]+$/.test(trimmedSlug)) {
      setError('Slug must consist of lowercase letters, numbers, and hyphens only.');
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      const created = await institutionsService.create({
        name: trimmedName,
        code: trimmedCode,
        ...(trimmedSlug ? { slug: trimmedSlug } : {}),
        ...(emailDomain.trim() ? { emailDomain: emailDomain.trim() } : {}),
        ...(city.trim() ? { city: city.trim() } : {}),
        ...(state.trim() ? { state: state.trim() } : {}),
        ...(country.trim() ? { country: country.trim() } : {}),
        ...(timezone.trim() ? { timezone: timezone.trim() } : {}),
      });
      onSuccess(created);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof ApiError ? err.message : 'Failed to create institution.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title="Provision New Institution"
      description="Create an isolated tenant with default Institution Admin, Teacher, and Student roles."
      maxWidth="md"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="create-institution-form"
            variant="primary"
            size="sm"
            isLoading={isSubmitting}
          >
            Create Institution
          </Button>
        </>
      }
    >
      <form id="create-institution-form" onSubmit={handleSubmit} className="flex flex-col gap-3.5">
        {error && (
          <div className="p-3 rounded-lg bg-semantic-danger-subtle border border-semantic-danger-border text-semantic-danger-text text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-semantic-danger" />
            <span>{error}</span>
          </div>
        )}

        <Input
          label="Institution Name *"
          placeholder="e.g. Horizon Institute of Technology"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Institution Code *"
            placeholder="e.g. HIT"
            helperText="Uppercase 2–32 chars"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            required
          />
          <Input
            label="URL Slug (Optional)"
            placeholder="e.g. horizon-tech"
            helperText="Lowercase letters, numbers, hyphens"
            value={slug}
            onChange={(e) => setSlug(e.target.value.toLowerCase())}
          />
        </div>

        <Input
          label="Official Email Domain (Optional)"
          placeholder="e.g. horizon.edu"
          value={emailDomain}
          onChange={(e) => setEmailDomain(e.target.value)}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="City"
            placeholder="Bangalore"
            value={city}
            onChange={(e) => setCity(e.target.value)}
          />
          <Input
            label="State"
            placeholder="Karnataka"
            value={state}
            onChange={(e) => setState(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Country"
            value={country}
            onChange={(e) => setCountry(e.target.value)}
          />
          <Input
            label="Timezone"
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
          />
        </div>
      </form>
    </Dialog>
  );
};

export interface EditInstitutionDialogProps {
  institution: InstitutionItem | null;
  onClose: () => void;
  onSuccess: (updated: InstitutionItem) => void;
}

export const EditInstitutionDialog: React.FC<EditInstitutionDialogProps> = ({
  institution,
  onClose,
  onSuccess,
}) => {
  const [name, setName] = useState('');
  const [emailDomain, setEmailDomain] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [country, setCountry] = useState('');
  const [timezone, setTimezone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (institution) {
      setName(institution.name);
      setEmailDomain(institution.emailDomain || '');
      setCity(institution.city || '');
      setState(institution.state || '');
      setCountry(institution.country || 'India');
      setTimezone(institution.timezone || 'Asia/Kolkata');
      setError(null);
    }
  }, [institution]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!institution) return;

    if (name.trim().length < 2) {
      setError('Institution name must be at least 2 characters.');
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      const updated = await institutionsService.update(institution.id, {
        name: name.trim(),
        emailDomain: emailDomain.trim(),
        city: city.trim(),
        state: state.trim(),
        country: country.trim() || undefined,
        timezone: timezone.trim() || undefined,
      });
      onSuccess(updated);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof ApiError ? err.message : 'Failed to update institution.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog
      isOpen={Boolean(institution)}
      onClose={onClose}
      title="Edit Institution Profile"
      description={institution ? `Code: ${institution.code} • Slug: ${institution.slug}` : undefined}
      maxWidth="md"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="edit-institution-form"
            variant="primary"
            size="sm"
            isLoading={isSubmitting}
          >
            Save Changes
          </Button>
        </>
      }
    >
      <form id="edit-institution-form" onSubmit={handleSubmit} className="flex flex-col gap-3.5">
        {error && (
          <div className="p-3 rounded-lg bg-semantic-danger-subtle border border-semantic-danger-border text-semantic-danger-text text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-semantic-danger" />
            <span>{error}</span>
          </div>
        )}

        <Input
          label="Institution Name *"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />

        <Input
          label="Email Domain"
          placeholder="e.g. apex.edu"
          value={emailDomain}
          onChange={(e) => setEmailDomain(e.target.value)}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input label="City" value={city} onChange={(e) => setCity(e.target.value)} />
          <Input label="State" value={state} onChange={(e) => setState(e.target.value)} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input label="Country" value={country} onChange={(e) => setCountry(e.target.value)} />
          <Input label="Timezone" value={timezone} onChange={(e) => setTimezone(e.target.value)} />
        </div>
      </form>
    </Dialog>
  );
};

export interface InstitutionStatusDialogProps {
  institution: InstitutionItem | null;
  onClose: () => void;
  onSuccess: (updated: InstitutionItem) => void;
}

export const InstitutionStatusDialog: React.FC<InstitutionStatusDialogProps> = ({
  institution,
  onClose,
  onSuccess,
}) => {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (institution) {
      setReason('');
      setError(null);
    }
  }, [institution]);

  if (!institution) return null;

  const targetActive = !institution.isActive;

  const handleConfirm = async () => {
    setError(null);
    setIsSubmitting(true);
    try {
      const updated = await institutionsService.setStatus(
        institution.id,
        targetActive,
        reason
      );
      onSuccess(updated);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof ApiError ? err.message : 'Failed to update institution status.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog
      isOpen={Boolean(institution)}
      onClose={onClose}
      title={targetActive ? 'Activate Institution' : 'Suspend Institution'}
      description={`Tenant: ${institution.name} (${institution.code})`}
      maxWidth="sm"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            variant={targetActive ? 'primary' : 'destructive'}
            size="sm"
            isLoading={isSubmitting}
            onClick={handleConfirm}
          >
            {targetActive ? 'Confirm Activation' : 'Confirm Suspension'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3.5 text-xs">
        {error && (
          <div className="p-3 rounded-lg bg-semantic-danger-subtle border border-semantic-danger-border text-semantic-danger-text flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-semantic-danger" />
            <span>{error}</span>
          </div>
        )}

        <div className="p-3 rounded-lg bg-surface-subtle border border-border flex items-center justify-between">
          <span className="text-text-secondary">Current Status</span>
          <Badge variant={institution.isActive ? 'success' : 'danger'} size="sm" dot>
            {institution.isActive ? 'ACTIVE' : 'SUSPENDED'}
          </Badge>
        </div>

        <p className="text-text-secondary leading-relaxed">
          {targetActive
            ? 'Activating this institution restores tenant API access for its active members.'
            : 'Suspending this institution immediately blocks tenant-scoped access for all non-Super-Admin members.'}
        </p>

        <Input
          label="Audit Reason (Optional)"
          placeholder={targetActive ? 'e.g. Compliance review passed' : 'e.g. Maintenance / Billing hold'}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </div>
    </Dialog>
  );
};
