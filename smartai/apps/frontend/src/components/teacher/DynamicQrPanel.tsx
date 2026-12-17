import React, { useState, useEffect, useCallback } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { RotateCw, Copy, Check, ShieldOff, AlertCircle } from 'lucide-react';
import { Button, Badge, LoadingState } from '@/components/ui';
import { ApiError } from '@/lib/api';
import {
  teacherAttendanceService,
  QrChallengeResponse,
} from '@/services/teacherAttendance.service';

export interface DynamicQrPanelProps {
  sessionId: string;
  qrEnabled: boolean;
}

export const DynamicQrPanel: React.FC<DynamicQrPanelProps> = ({
  sessionId,
  qrEnabled,
}) => {
  const [challenge, setChallenge] = useState<QrChallengeResponse | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [autoRotate, setAutoRotate] = useState<boolean>(true);
  const [copied, setCopied] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const generateNewChallenge = useCallback(async () => {
    if (!qrEnabled || !sessionId) return;
    setIsLoading(true);
    setError(null);
    try {
      const res = await teacherAttendanceService.generateQrChallenge(sessionId, 60);
      setChallenge(res);
      const remaining = Math.max(
        0,
        Math.floor((new Date(res.expiresAt).getTime() - Date.now()) / 1000)
      );
      setSecondsLeft(remaining);
    } catch (err: unknown) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Failed to generate QR challenge.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [sessionId, qrEnabled]);

  useEffect(() => {
    if (qrEnabled && sessionId) {
      generateNewChallenge();
    }
  }, [qrEnabled, sessionId, generateNewChallenge]);

  useEffect(() => {
    if (!challenge) return;
    const timer = setInterval(() => {
      const remaining = Math.max(
        0,
        Math.floor((new Date(challenge.expiresAt).getTime() - Date.now()) / 1000)
      );
      setSecondsLeft(remaining);
      if (remaining <= 2 && autoRotate && !isLoading) {
        generateNewChallenge();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [challenge, autoRotate, isLoading, generateNewChallenge]);

  const handleCopyNonce = async () => {
    if (!challenge?.nonce) return;
    await navigator.clipboard.writeText(challenge.nonce);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleRevoke = async () => {
    if (!challenge) return;
    setIsLoading(true);
    try {
      const revoked = await teacherAttendanceService.revokeQrChallenge(
        challenge.id,
        'Revoked by faculty from classroom cockpit'
      );
      setChallenge(revoked);
      setAutoRotate(false);
      setSecondsLeft(0);
    } catch (err: unknown) {
      setError(err instanceof ApiError ? err.message : 'Failed to revoke QR challenge.');
    } finally {
      setIsLoading(false);
    }
  };

  if (!qrEnabled) {
    return (
      <div className="p-4 rounded-xl bg-surface-subtle border border-border text-center text-xs text-text-secondary">
        Dynamic QR is disabled for this session.
      </div>
    );
  }

  const qrPayload = challenge
    ? JSON.stringify({
        attendanceSessionId: challenge.attendanceSessionId,
        nonce: challenge.nonce,
      })
    : '';

  return (
    <div className="p-3.5 rounded-xl bg-surface border border-border shadow-subtle flex flex-col items-center gap-2.5 min-w-[200px]">
      {error ? (
        <div className="p-2.5 rounded-lg bg-semantic-danger-subtle border border-semantic-danger-border text-semantic-danger-text text-[11px] flex items-start gap-1.5 max-w-[210px]">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      ) : isLoading && !challenge ? (
        <div className="w-36 h-36 flex items-center justify-center">
          <LoadingState message="Issuing QR..." />
        </div>
      ) : challenge && challenge.status === 'ACTIVE' ? (
        <>
          <div className="p-2 rounded-lg bg-white border border-border">
            <QRCodeSVG value={qrPayload} size={136} level="M" />
          </div>

          <div className="flex items-center justify-between w-full text-[11px]">
            <Badge variant={secondsLeft <= 10 ? 'warning' : 'success'} size="sm" dot>
              {secondsLeft}s left
            </Badge>
            <label className="flex items-center gap-1 text-text-secondary cursor-pointer">
              <input
                type="checkbox"
                checked={autoRotate}
                onChange={(e) => setAutoRotate(e.target.checked)}
                className="accent-primary"
              />
              <span>Auto-rotate</span>
            </label>
          </div>

          <div className="flex items-center gap-1 w-full">
            <Button
              variant="outline"
              size="xs"
              className="flex-1 justify-center"
              onClick={handleCopyNonce}
              leftIcon={copied ? <Check className="w-3 h-3 text-semantic-success" /> : <Copy className="w-3 h-3" />}
            >
              {copied ? 'Copied' : 'Copy Nonce'}
            </Button>
            <Button
              variant="outline"
              size="xs"
              onClick={generateNewChallenge}
              isLoading={isLoading}
              aria-label="Refresh QR"
            >
              <RotateCw className="w-3 h-3" />
            </Button>
            <Button
              variant="ghost"
              size="xs"
              onClick={handleRevoke}
              aria-label="Revoke QR"
              title="Revoke active QR"
            >
              <ShieldOff className="w-3 h-3 text-semantic-danger" />
            </Button>
          </div>
        </>
      ) : (
        <div className="flex flex-col items-center gap-2 py-4">
          <Badge variant="danger" size="sm">
            {challenge?.status || 'INACTIVE'}
          </Badge>
          <Button
            variant="primary"
            size="xs"
            onClick={generateNewChallenge}
            leftIcon={<RotateCw className="w-3 h-3" />}
          >
            Generate New QR
          </Button>
        </div>
      )}
    </div>
  );
};
