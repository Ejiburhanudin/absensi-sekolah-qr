export interface RateLimitOptions {
  limit: number;
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, RateLimitBucket>();
const maxBuckets = 5000;

export function getClientAddress(headers: Headers): string {
  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 100);

  const forwardedFor = headers.get("x-forwarded-for");
  if (forwardedFor) {
    const addresses = forwardedFor.split(",");
    const proxyAddress = addresses[addresses.length - 1]?.trim();
    if (proxyAddress) return proxyAddress.slice(0, 100);
  }

  return "unknown";
}

export function checkRateLimitByKey(
  key: string,
  options: RateLimitOptions,
  now = Date.now(),
): RateLimitResult {
  const normalizedKey = key.slice(0, 512) || "unknown";
  let bucket = buckets.get(normalizedKey);

  if (bucket && now < bucket.resetAt) {
    buckets.delete(normalizedKey);
    buckets.set(normalizedKey, bucket);
    if (bucket.count >= options.limit) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(
          1,
          Math.ceil((bucket.resetAt - now) / 1000),
        ),
      };
    }

    bucket.count += 1;
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (buckets.size >= maxBuckets) {
    for (const [bucketKey, value] of buckets) {
      if (now >= value.resetAt) buckets.delete(bucketKey);
    }
    if (buckets.size >= maxBuckets) {
      const oldestKey = buckets.keys().next().value;
      if (oldestKey) buckets.delete(oldestKey);
    }
  }

  bucket = { count: 1, resetAt: now + options.windowMs };
  buckets.set(normalizedKey, bucket);
  return { allowed: true, retryAfterSeconds: 0 };
}
