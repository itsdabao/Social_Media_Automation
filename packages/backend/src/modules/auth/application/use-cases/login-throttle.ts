export const DEFAULT_MAX_FAILED_ATTEMPTS = 5;

/**
 * Counts failed sign-in attempts per key and blocks a key once it reaches the
 * limit. Callers build the key from the normalized email and the client IP
 * ("email|ip"), so one attacker cannot lock out the same account for users on
 * other IPs.
 *
 * Known limitations at this step:
 * - Counters never expire, so a blocked key stays blocked until a successful
 *   sign-in, which a blocked key can never reach. A time window comes next.
 * - State lives in this process's memory, so each API replica counts on its
 *   own and the real limit is the threshold times the replica count.
 */
export class LoginThrottle {
  private readonly maxFailedAttempts: number;
  private readonly failedAttemptsByKey = new Map<string, number>();

  constructor(maxFailedAttempts: number = DEFAULT_MAX_FAILED_ATTEMPTS) {
    if (!Number.isInteger(maxFailedAttempts) || maxFailedAttempts < 1) {
      throw new RangeError("maxFailedAttempts must be a positive integer.");
    }
    this.maxFailedAttempts = maxFailedAttempts;
  }

  recordFailure(key: string): void {
    const previousFailures = this.failedAttemptsByKey.get(key) ?? 0;
    this.failedAttemptsByKey.set(key, previousFailures + 1);
  }

  isBlocked(key: string): boolean {
    const failedAttempts = this.failedAttemptsByKey.get(key) ?? 0;
    return failedAttempts >= this.maxFailedAttempts;
  }

  recordSuccess(key: string): void {
    this.failedAttemptsByKey.delete(key);
  }
}
