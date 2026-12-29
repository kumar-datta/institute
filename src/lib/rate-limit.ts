/**
 * Slows down password guessing. Each login ID gets few attempts. An address
 * gets many, because a whole computer lab shares one.
 * The counts live in this process, so several servers would need a shared store.
 */
const WINDOW_MS = 5 * 60 * 1000;
const MAX_PER_ACCOUNT = 10;
const MAX_PER_IP = 600;
const PRUNE_ABOVE = 5000;

const buckets = new Map<string, { count: number; resetAt: number }>();

function allow(key: string, max: number): boolean {
  const now = Date.now();
  if (buckets.size > PRUNE_ABOVE) {
    for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
  }
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return true;
  }
  bucket.count += 1;
  return bucket.count <= max;
}

export const allowAccountAttempt = (loginId: string) =>
  allow(`account:${loginId.slice(0, 100)}`, MAX_PER_ACCOUNT);

export const allowIpAttempt = (ip: string) => allow(`ip:${ip}`, MAX_PER_IP);
