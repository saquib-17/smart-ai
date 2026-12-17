import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldCheck,
  AlertCircle,
  Trash2,
  CheckCircle2,
  Ban,
} from 'lucide-react';
import { Dialog, Button, Badge, Input, LoadingState } from '@/components/ui';
import { ApiError } from '@/lib/api';
import {
  biometricsService,
  BiometricConsentStatusResponse,
  BiometricProfileMetadata,
} from '@/services/biometrics.service';
import { WebcamCapture } from './WebcamCapture';

export interface BiometricEnrollmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUpdated: () => void;
}

export const BiometricEnrollmentModal: React.FC<BiometricEnrollmentModalProps> = ({
  isOpen,
  onClose,
  onUpdated,
}) => {
  const [consent, setConsent] = useState<BiometricConsentStatusResponse | null>(null);
  const [profile, setProfile] = useState<BiometricProfileMetadata | null>(null);
  const [faceImage, setFaceImage] = useState<string | null>(null);
  const [withdrawReason, setWithdrawReason] = useState('');

  const [isLoading, setIsLoading] = useState(false);
  const [isMutating, setIsMutating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadBiometricState = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [consentRes, profileRes] = await Promise.all([
        biometricsService.getConsentStatus(),
        biometricsService.getProfile(),
      ]);
      setConsent(consentRes);
      setProfile(profileRes);
    } catch (err: unknown) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Unable to load biometric consent and profile state.'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      setFaceImage(null);
      setWithdrawReason('');
      setSuccessMsg(null);
      loadBiometricState();
    }
  }, [isOpen, loadBiometricState]);

  const handleGrantConsent = async () => {
    setIsMutating(true);
    setError(null);
    setSuccessMsg(null);
    try {
      await biometricsService.grantConsent();
      setSuccessMsg('Biometric consent granted.');
      await loadBiometricState();
      onUpdated();
    } catch (err: unknown) {
      setError(err instanceof ApiError ? err.message : 'Failed to grant consent.');
    } finally {
      setIsMutating(false);
    }
  };

  const handleWithdrawConsent = async () => {
    setIsMutating(true);
    setError(null);
    setSuccessMsg(null);
    try {
      await biometricsService.withdrawConsent(withdrawReason);
      setFaceImage(null);
      setSuccessMsg('Biometric consent withdrawn and active profile revoked.');
      await loadBiometricState();
      onUpdated();
    } catch (err: unknown) {
      setError(err instanceof ApiError ? err.message : 'Failed to withdraw consent.');
    } finally {
      setIsMutating(false);
    }
  };

  const handleEnroll = async () => {
    if (!faceImage) {
      setError('Capture a face snapshot before enrolling.');
      return;
    }
    setIsMutating(true);
    setError(null);
    setSuccessMsg(null);
    try {
      await biometricsService.enrollProfile(faceImage, Boolean(profile));
      setFaceImage(null);
      setSuccessMsg(
        profile
          ? 'Biometric profile replaced and encrypted successfully.'
          : 'Biometric face template enrolled and encrypted successfully.'
      );
      await loadBiometricState();
      onUpdated();
    } catch (err: unknown) {
      setError(err instanceof ApiError ? err.message : 'Face enrollment failed.');
    } finally {
      setIsMutating(false);
    }
  };

  const handleDeleteProfile = async () => {
    setIsMutating(true);
    setError(null);
    setSuccessMsg(null);
    try {
      await biometricsService.deleteProfile();
      setSuccessMsg('Biometric profile deleted.');
      await loadBiometricState();
      onUpdated();
    } catch (err: unknown) {
      setError(err instanceof ApiError ? err.message : 'Failed to delete biometric profile.');
    } finally {
      setIsMutating(false);
    }
  };

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title="Biometric Consent & Face Enrollment"
      description="Manage explicit biometric consent and AES-256-GCM encrypted face template."
      maxWidth="md"
      footer={
        <Button variant="outline" size="sm" onClick={onClose}>
          Close
        </Button>
      }
    >
      {isLoading ? (
        <LoadingState message="Checking biometric consent & profile..." />
      ) : (
        <div className="flex flex-col gap-4 text-xs">
          {error && (
            <div className="p-3 rounded-lg bg-semantic-danger-subtle border border-semantic-danger-border text-semantic-danger-text flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-semantic-danger" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-lg bg-semantic-success-subtle border border-semantic-success-border text-semantic-success-text flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-semantic-success" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Consent Section */}
          <div className="p-3.5 rounded-xl bg-surface-subtle border border-border flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <span className="font-bold text-text-primary flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-primary" /> Biometric Consent Status
              </span>
              <Badge variant={consent?.hasActiveConsent ? 'success' : 'warning'} size="sm" dot>
                {consent?.hasActiveConsent ? 'GRANTED' : 'NOT GRANTED'}
              </Badge>
            </div>
            <p className="text-text-secondary leading-relaxed">
              Your facial embedding is encrypted using tenant-isolated AES-256-GCM before persistence. Raw face images are never stored on disk or in the database.
            </p>

            {consent?.hasActiveConsent ? (
              <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2 pt-1">
                <div className="flex-1">
                  <Input
                    placeholder="Optional reason for withdrawal..."
                    value={withdrawReason}
                    onChange={(e) => setWithdrawReason(e.target.value)}
                  />
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  isLoading={isMutating}
                  onClick={handleWithdrawConsent}
                  leftIcon={<Ban className="w-3.5 h-3.5 text-semantic-danger" />}
                >
                  Withdraw Consent
                </Button>
              </div>
            ) : (
              <Button
                variant="primary"
                size="sm"
                isLoading={isMutating}
                onClick={handleGrantConsent}
                leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
              >
                Grant Explicit Biometric Consent
              </Button>
            )}
          </div>

          {/* Profile Enrollment Section */}
          <div className="p-3.5 rounded-xl bg-surface border border-border flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-text-primary">Encrypted Face Profile</span>
              <Badge variant={profile ? 'success' : 'default'} size="sm" dot>
                {profile ? `${profile.status} (${profile.modelName} • ${profile.modelVersion})` : 'Not Enrolled'}
              </Badge>
            </div>

            {profile && (
              <div className="flex items-center justify-between p-2.5 rounded-lg bg-surface-subtle border border-border text-[11px] text-text-secondary">
                <span>
                  Enrolled on {new Date(profile.enrolledAt).toLocaleDateString()} • Model:{' '}
                  <strong className="text-text-primary">{profile.modelName}</strong>
                </span>
                <Button
                  variant="ghost"
                  size="xs"
                  isLoading={isMutating}
                  onClick={handleDeleteProfile}
                  leftIcon={<Trash2 className="w-3 h-3 text-semantic-danger" />}
                >
                  Delete
                </Button>
              </div>
            )}

            {consent?.hasActiveConsent ? (
              <div className="flex flex-col items-center gap-3 pt-1">
                <WebcamCapture
                  capturedImage={faceImage}
                  onCapture={setFaceImage}
                  label={
                    profile
                      ? 'Capture a clear photo to replace your existing face template'
                      : 'Capture a clear front-facing photo for biometric enrollment'
                  }
                />
                {faceImage && (
                  <Button
                    variant="primary"
                    size="sm"
                    isLoading={isMutating}
                    onClick={handleEnroll}
                  >
                    {profile ? 'Replace Face Template' : 'Enroll Face Template'}
                  </Button>
                )}
              </div>
            ) : (
              <p className="text-text-muted italic">
                Grant biometric consent above to enroll or update your face template.
              </p>
            )}
          </div>
        </div>
      )}
    </Dialog>
  );
};
