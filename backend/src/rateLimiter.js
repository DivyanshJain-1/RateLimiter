/**
 * Token Bucket Rate Limiter
 * ---------------------------------------------------------------
 * Each client (identified by IP here) gets a "bucket" that holds up to
 * `capacity` tokens. Every request costs 1 token. Tokens refill
 * continuously over time at `refillRatePerSec` tokens/second.
 *
 * Why token bucket over the naive "count requests in the last N seconds"
 * approach?
 *   - It allows short bursts (spend your full bucket at once) while still
 *     enforcing a strict long-run average rate — closer to how real
 *     traffic behaves than a hard fixed window.
 *   - It needs O(1) memory per client and O(1) time per request: we don't
 *     store a timestamp per request, just (tokens, lastRefillTimestamp).
 *   - It avoids the "boundary burst" bug of fixed-window counters, where
 *     a client can send 2x the allowed rate by timing requests around a
 *     window edge (e.g. limit=100/min, send 100 at 0:59 and 100 at 1:01).
 *
 * Production note: this implementation keeps buckets in an in-process
 * Map, which works for a single instance. To rate-limit across multiple
 * server instances (horizontal scaling), you'd move the bucket state to
 * Redis and do the refill/consume math atomically in a Lua script or
 * with Redis's INCR + EXPIRE — same algorithm, shared storage.
 */

class TokenBucketLimiter {
  constructor({ capacity, refillRatePerSec }) {
    this.capacity = capacity;
    this.refillRatePerSec = refillRatePerSec;
    this.buckets = new Map(); // key -> { tokens, lastRefill }

    // Periodically evict idle buckets so memory doesn't grow forever.
    setInterval(() => this._evictIdle(), 5 * 60 * 1000).unref();
  }

  _refill(bucket, now) {
    const elapsedSec = (now - bucket.lastRefill) / 1000;
    const refillAmount = elapsedSec * this.refillRatePerSec;
    bucket.tokens = Math.min(this.capacity, bucket.tokens + refillAmount);
    bucket.lastRefill = now;
  }

  /** Returns { allowed, remaining, retryAfterMs } */
  consume(key, cost = 1) {
    const now = Date.now();
    let bucket = this.buckets.get(key);

    if (!bucket) {
      bucket = { tokens: this.capacity, lastRefill: now };
      this.buckets.set(key, bucket);
    } else {
      this._refill(bucket, now);
    }

    if (bucket.tokens >= cost) {
      bucket.tokens -= cost;
      return { allowed: true, remaining: Math.floor(bucket.tokens), retryAfterMs: 0 };
    }

    const deficit = cost - bucket.tokens;
    const retryAfterMs = Math.ceil((deficit / this.refillRatePerSec) * 1000);
    return { allowed: false, remaining: 0, retryAfterMs };
  }

  _evictIdle() {
    const now = Date.now();
    const idleThresholdMs = 30 * 60 * 1000;
    for (const [key, bucket] of this.buckets) {
      if (now - bucket.lastRefill > idleThresholdMs) this.buckets.delete(key);
    }
  }
}

/**
 * Express middleware factory.
 * capacity: max burst size. refillRatePerSec: sustained requests/sec allowed.
 */
function rateLimit({ capacity, refillRatePerSec }) {
  const limiter = new TokenBucketLimiter({ capacity, refillRatePerSec });

  return (req, res, next) => {
    const key = req.ip;
    const result = limiter.consume(key, 1);

    res.set('X-RateLimit-Limit', String(capacity));
    res.set('X-RateLimit-Remaining', String(result.remaining));

    if (!result.allowed) {
      res.set('Retry-After', String(Math.ceil(result.retryAfterMs / 1000)));
      return res.status(429).json({
        error: 'Too many requests',
        retryAfterMs: result.retryAfterMs,
      });
    }
    next();
  };
}

module.exports = { rateLimit, TokenBucketLimiter };
