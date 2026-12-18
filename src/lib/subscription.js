import crypto from 'crypto';

/**
 * Check whether an academy's subscription or trial is currently active.
 * Basic (free) plans remain active; Pro plans check active/trial expiry.
 */
export function isSubscriptionActive(academy) {
    if (!academy || academy.isActive === false) return false;
    const sub = academy.subscription;
    if (!sub || sub.plan === 'Basic') return true;

    const now = Date.now();
    if (sub.status === 'active') {
        return !sub.currentPeriodEnd || new Date(sub.currentPeriodEnd).getTime() > now;
    }
    if (sub.status === 'trial') {
        return !sub.trialEndsAt || new Date(sub.trialEndsAt).getTime() > now;
    }
    return false;
}

/**
 * Constant-time HMAC-SHA256 webhook signature verification for future
 * Razorpay / Stripe subscription renewal webhooks.
 */
export function verifyWebhookSignature(rawBody, signature, secret) {
    if (!rawBody || !signature || !secret) return false;

    const expected = crypto
        .createHmac('sha256', secret)
        .update(rawBody, 'utf8')
        .digest('hex');

    const sigBuf = Buffer.from(String(signature), 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');

    if (sigBuf.length !== expBuf.length) return false;
    return crypto.timingSafeEqual(sigBuf, expBuf);
}
