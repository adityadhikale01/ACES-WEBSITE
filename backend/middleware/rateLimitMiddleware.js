/**
 * Lightweight dependency-free sliding-window rate limiter for sensitive public API endpoints.
 * Disabled automatically when NODE_ENV === 'test' so automated test suites are never throttled.
 */
export function createRateLimiter({ windowMs = 15 * 60 * 1000, max = 30, message } = {}) {
  const hits = new Map();

  // Periodic sweep prevents unbounded memory growth in long-running processes
  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits.entries()) {
      if (now > entry.resetAt) {
        hits.delete(key);
      }
    }
  }, Math.max(windowMs, 60 * 1000));

  if (typeof cleanupTimer.unref === 'function') {
    cleanupTimer.unref();
  }

  return (req, res, next) => {
    if (process.env.NODE_ENV === 'test') {
      return next();
    }

    const clientIp =
      req.ip ||
      req.headers['x-forwarded-for']?.toString().split(',')[0]?.trim() ||
      req.socket?.remoteAddress ||
      'unknown';
    const key = `${req.baseUrl}:${clientIp}`;
    const now = Date.now();

    let record = hits.get(key);
    if (!record || now > record.resetAt) {
      record = { count: 0, resetAt: now + windowMs };
    }

    record.count += 1;
    hits.set(key, record);

    const remaining = Math.max(0, max - record.count);
    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));

    if (record.count > max) {
      const retrySeconds = Math.max(1, Math.ceil((record.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retrySeconds));
      return res.status(429).json({
        success: false,
        message: message || 'Too many requests from this IP. Please wait a few minutes and try again.',
      });
    }

    next();
  };
}
