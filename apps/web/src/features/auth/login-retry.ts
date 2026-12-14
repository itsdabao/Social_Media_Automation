const SECONDS_PER_MINUTE = 60;

// Reads a Retry-After header given in seconds. The HTTP-date form is not
// used by our API, so anything other than a positive whole number is ignored.
export function readRetryAfterSeconds(value: string | null): number | null {
  if (value === null || !/^\d+$/u.test(value)) {
    return null;
  }

  const seconds = Number(value);
  return seconds > 0 ? seconds : null;
}

export function describeLoginRetry(retryAfterSeconds: number | null): string {
  const prefix = "Bạn đã nhập sai quá nhiều lần.";
  if (retryAfterSeconds === null) {
    return `${prefix} Thử lại sau ít phút.`;
  }

  // Rounded up so the user never retries before the block has ended.
  const minutes = Math.ceil(retryAfterSeconds / SECONDS_PER_MINUTE);
  return `${prefix} Thử lại sau ${minutes} phút.`;
}
