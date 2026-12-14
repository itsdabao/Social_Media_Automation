export const DEFAULT_MAX_FAILED_ATTEMPTS = 5;
export const DEFAULT_LOGIN_THROTTLE_WINDOW_MS = 15 * 60 * 1000;

const MS_PER_SECOND = 1000;

export interface LoginThrottleOptions {
  readonly maxFailedAttempts?: number;
  readonly windowMs?: number;
}

export type LoginAttemptDecision =
  | { readonly status: "allowed" }
  | { readonly status: "blocked"; readonly retryAfterSeconds: number };

interface FailureRecord {
  readonly failedAttempts: number;
  readonly lastFailureAt: Date;
}

/**
 * Counts failed sign-in attempts per key and blocks a key once it reaches the
 * limit. Callers build the key from the normalized email and the client IP
 * ("email|ip"), so one attacker cannot lock out the same account for users on
 * other IPs.
 *
 * Failures expire one window after the latest failure, not after the first.
 * A window fixed at the first failure would let an attacker spend the full
 * limit just before it ends and again just after, doubling the burst.
 *
 * Callers pass `now` so tests can move time without waiting.
 *
 * Known limitations at this step:
 * - Expired records are removed only when their key is checked again, so keys
 *   that never return stay in memory until the process restarts.
 * - State lives in this process's memory, so each API replica counts on its
 *   own and the real limit is the threshold times the replica count.
 */
export class LoginThrottle {
  private readonly maxFailedAttempts: number;
  private readonly windowMs: number;
  private readonly failuresByKey = new Map<string, FailureRecord>();

  constructor(options: LoginThrottleOptions = {}) {
    const maxFailedAttempts =
      options.maxFailedAttempts ?? DEFAULT_MAX_FAILED_ATTEMPTS;
    const windowMs = options.windowMs ?? DEFAULT_LOGIN_THROTTLE_WINDOW_MS;

    if (!Number.isInteger(maxFailedAttempts) || maxFailedAttempts < 1) {
      throw new RangeError("maxFailedAttempts must be a positive integer.");
    }
    if (!Number.isInteger(windowMs) || windowMs < 1) {
      throw new RangeError("windowMs must be a positive integer.");
    }

    this.maxFailedAttempts = maxFailedAttempts;
    this.windowMs = windowMs;
  }

  checkAttempt(key: string, now: Date): LoginAttemptDecision {
    const record = this.readActiveRecord(key, now);
    if (record === null || record.failedAttempts < this.maxFailedAttempts) {
      return { status: "allowed" };
    }

    const remainingMs = this.expiresAtMs(record) - now.getTime();
    // Round up: a client retrying half a second early would only be refused
    // again.
    const retryAfterSeconds = Math.ceil(remainingMs / MS_PER_SECOND);
    return { status: "blocked", retryAfterSeconds };
  }

  recordFailure(key: string, now: Date): void {
    const record = this.readActiveRecord(key, now);
    const previousFailures = record === null ? 0 : record.failedAttempts;

    this.failuresByKey.set(key, {
      failedAttempts: previousFailures + 1,
      lastFailureAt: now,
    });
  }

  recordSuccess(key: string): void {
    this.failuresByKey.delete(key);
  }

  // Returns the key's failures if they still count, removing them once their
  // window has passed.
  private readActiveRecord(key: string, now: Date): FailureRecord | null {
    const record = this.failuresByKey.get(key);
    if (record === undefined) {
      return null;
    }

    const hasExpired = now.getTime() >= this.expiresAtMs(record);
    if (hasExpired) {
      this.failuresByKey.delete(key);
      return null;
    }

    return record;
  }

  private expiresAtMs(record: FailureRecord): number {
    return record.lastFailureAt.getTime() + this.windowMs;
  }
}
