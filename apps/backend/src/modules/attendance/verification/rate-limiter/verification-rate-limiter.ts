import { Request, Response, NextFunction } from 'express';
import { AppError } from '../../../../middleware/error-handler';

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

export class InMemoryRateLimiter {
  private store = new Map<string, RateLimitEntry>();
  private cleanupInterval: NodeJS.Timeout;

  constructor(
    private maxRequests: number,
    private windowMs: number,
    private keyPrefix: string = 'rl'
  ) {
    // Run cleanup every 60 seconds
    this.cleanupInterval = setInterval(() => this.cleanup(), 60000);
    if (this.cleanupInterval.unref) {
      this.cleanupInterval.unref();
    }
  }

  private cleanup() {
    const now = Date.now();
    for (const [key, entry] of this.store.entries()) {
      if (entry.resetAt <= now) {
        this.store.delete(key);
      }
    }
  }

  isRateLimited(key: string): { limited: boolean; remaining: number; resetInMs: number } {
    const now = Date.now();
    const fullKey = `${this.keyPrefix}:${key}`;
    const entry = this.store.get(fullKey);

    if (!entry || entry.resetAt <= now) {
      this.store.set(fullKey, { count: 1, resetAt: now + this.windowMs });
      return { limited: false, remaining: this.maxRequests - 1, resetInMs: this.windowMs };
    }

    if (entry.count >= this.maxRequests) {
      return { limited: true, remaining: 0, resetInMs: entry.resetAt - now };
    }

    entry.count += 1;
    return {
      limited: false,
      remaining: this.maxRequests - entry.count,
      resetInMs: entry.resetAt - now,
    };
  }

  recordFailure(key: string): void {
    const now = Date.now();
    const fullKey = `${this.keyPrefix}:fail:${key}`;
    const entry = this.store.get(fullKey);

    if (!entry || entry.resetAt <= now) {
      this.store.set(fullKey, { count: 1, resetAt: now + this.windowMs });
    } else {
      entry.count += 1;
    }
  }

  isFailedThrottled(key: string, maxFailures: number = 5): boolean {
    const now = Date.now();
    const fullKey = `${this.keyPrefix}:fail:${key}`;
    const entry = this.store.get(fullKey);
    if (!entry || entry.resetAt <= now) {
      return false;
    }
    return entry.count >= maxFailures;
  }

  reset(key: string): void {
    this.store.delete(`${this.keyPrefix}:${key}`);
    this.store.delete(`${this.keyPrefix}:fail:${key}`);
  }

  clearAll(): void {
    this.store.clear();
  }

  middleware(keyExtractor?: (req: Request) => string) {
    return (req: Request, _res: Response, next: NextFunction): void => {
      const key =
        keyExtractor?.(req) ??
        `${req.ip || 'ip'}_${req.context?.membershipId || req.user?.sub || 'anon'}`;
      const status = this.isRateLimited(key);

      if (status.limited) {
        throw new AppError(
          `Too many requests. Please retry in ${Math.ceil(status.resetInMs / 1000)} seconds.`,
          429,
          true,
          'RATE_LIMIT_EXCEEDED'
        );
      }

      next();
    };
  }
}

// 1. Throttles rapid QR challenge generation (max 10 requests per 10 seconds per session/user)
export const qrGenerationRateLimiter = new InMemoryRateLimiter(10, 10000, 'qr_gen');

// 2. Throttles verification attempts (max 20 requests per 60 seconds per user/IP)
export const verificationRateLimiter = new InMemoryRateLimiter(20, 60000, 'verify');

// 3. Failed attempt tracker (max 5 consecutive failures per 60 seconds)
export const failedVerificationTracker = new InMemoryRateLimiter(5, 60000, 'fail_tracker');
