import { NextResponse } from 'next/server';

const buckets = new Map();
const MAX_BUCKETS = 5000;

function getClientIp(req) {
    const forwarded = req?.headers?.get?.('x-forwarded-for');
    if (forwarded) return forwarded.split(',')[0].trim();
    const realIp = req?.headers?.get?.('x-real-ip');
    if (realIp) return realIp.trim();
    return 'unknown';
}

/**
 * Lightweight sliding-window in-memory rate limiter for API routes.
 * Returns a 429 NextResponse if limit exceeded, or null if allowed.
 */
export function checkRateLimit(req, { key = 'default', limit = 15, windowMs = 15 * 60 * 1000 } = {}) {
    const ip = getClientIp(req);
    const bucketKey = `${key}:${ip}`;
    const now = Date.now();
    const windowStart = now - windowMs;

    // Periodic cleanup to cap memory footprint
    if (buckets.size > MAX_BUCKETS) {
        for (const [k, timestamps] of buckets.entries()) {
            const recent = timestamps.filter(ts => ts > windowStart);
            if (recent.length === 0) buckets.delete(k);
            else buckets.set(k, recent);
        }
    }

    const existing = buckets.get(bucketKey) || [];
    const recent = existing.filter(ts => ts > windowStart);

    if (recent.length >= limit) {
        const retryAfter = Math.max(1, Math.ceil((recent[0] + windowMs - now) / 1000));
        return NextResponse.json(
            { message: 'Too many requests. Please try again later.' },
            {
                status: 429,
                headers: { 'Retry-After': String(retryAfter) }
            }
        );
    }

    recent.push(now);
    buckets.set(bucketKey, recent);
    return null;
}
