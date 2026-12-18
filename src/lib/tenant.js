import crypto from 'crypto';
import Academy from '@/models/Academy';
import User from '@/models/User';
import { buildAcademyLookup } from '@/lib/slugs';

export class TenantError extends Error {
    constructor(message, status = 403) {
        super(message);
        this.name = 'TenantError';
        this.status = status;
    }
}

/**
 * Generate a unique tenantId for a new Academy (e.g., ten_a1b2c3d4e5f6).
 */
export function generateTenantId() {
    return `ten_${crypto.randomBytes(6).toString('hex')}`;
}

/**
 * Resolve the effective tenantId for an authenticated request.
 *
 * Security rules:
 * - Academy `admin` and `referee` are ALWAYS locked to their own `user.tenantId`
 *   (falling back to their first associated academy's tenantId if not yet backfilled).
 *   Any `X-Tenant-Id` header they send is ignored unless it matches their own tenant.
 * - Platform `owner` can switch tenants via the `X-Tenant-Id` header or `?tenantId=` query param.
 *   If `required: true` and no tenantId is supplied, throws a 400 TenantError.
 * - `player` has no locked tenant (`tenantId: null`) unless querying a specific academy/tournament.
 *
 * @param {Request} req
 * @param {Object} user - Authenticated User document from `protect(req)`
 * @param {{ required?: boolean, explicitAcademyId?: string }} options
 * @returns {Promise<{ tenantId: string | null, academy: Object | null, isPlatformOwner: boolean }>}
 */
export async function resolveTenantContext(req, user, options = {}) {
    const { required = false, explicitAcademyId = null } = options;

    if (!user) {
        throw new TenantError('Not authorized', 401);
    }

    const rawHeader = req?.headers?.get?.('x-tenant-id')?.trim() || null;
    const rawQuery = req?.url ? new URL(req.url).searchParams.get('tenantId')?.trim() || null : null;
    const sanitizeTenant = (val) => (!val || val === 'undefined' || val === 'null' ? null : val);
    // Prefer explicit query param (?tenantId=) over default X-Tenant-Id header
    const requestedTenantId = sanitizeTenant(rawQuery) || sanitizeTenant(rawHeader);

    // Platform Owner: can switch tenant context via header/query/explicitAcademyId
    if (user.role === 'owner') {
        if (explicitAcademyId) {
            const academy = await Academy.findOne(buildAcademyLookup(explicitAcademyId));
            if (!academy) {
                throw new TenantError('Academy not found', 404);
            }
            if (!academy.tenantId) {
                const newTenantId = generateTenantId();
                await Academy.updateOne({ _id: academy._id }, { $set: { tenantId: newTenantId } });
                academy.tenantId = newTenantId;
            }
            return { tenantId: academy.tenantId, academy, isPlatformOwner: true };
        }

        if (requestedTenantId) {
            const academy = await Academy.findOne({ tenantId: requestedTenantId });
            if (academy) {
                return { tenantId: academy.tenantId, academy, isPlatformOwner: true };
            }
            // If header is stale/invalid and tenant is not strictly required, fall back to platform view
            if (required) {
                throw new TenantError('Invalid tenant ID. Please select a valid academy.', 400);
            }
            return { tenantId: null, academy: null, isPlatformOwner: true };
        }

        if (required) {
            throw new TenantError('Tenant context required. Select an academy (X-Tenant-Id header).', 400);
        }

        return { tenantId: null, academy: null, isPlatformOwner: true };
    }

    // Academy Admin or Referee: strictly locked to their single tenantId
    if (user.role === 'admin' || user.role === 'referee') {
        let lockedTenantId = user.tenantId || null;
        let academy = null;

        if (lockedTenantId) {
            academy = await Academy.findOne({ tenantId: lockedTenantId });
        } else if (user.associatedAcademies && user.associatedAcademies.length > 0) {
            // Lazy backfill for pre-migration users/academies
            academy = await Academy.findById(user.associatedAcademies[0].academy);
            if (academy) {
                if (!academy.tenantId) {
                    const newTenantId = generateTenantId();
                    await Academy.updateOne({ _id: academy._id }, { $set: { tenantId: newTenantId } });
                    academy.tenantId = newTenantId;
                }
                lockedTenantId = academy.tenantId;
                await User.updateOne({ _id: user._id }, { $set: { tenantId: lockedTenantId } });
                user.tenantId = lockedTenantId;
            }
        }

        if (!lockedTenantId) {
            if (required) {
                throw new TenantError('User is not assigned to any academy tenant.', 403);
            }
            return { tenantId: null, academy: null, isPlatformOwner: false };
        }

        if (academy && academy.isActive === false) {
            throw new TenantError(
                'Your academy tenant is currently deactivated. Please renew your subscription or contact the super admin.',
                403
            );
        }

        // Prevent cross-tenant access if an explicit academy was passed
        if (explicitAcademyId && academy && academy._id.toString() !== explicitAcademyId.toString()) {
            throw new TenantError('Forbidden: cross-tenant academy access denied.', 403);
        }

        return { tenantId: lockedTenantId, academy, isPlatformOwner: false };
    }

    // Player: not bound to a single tenant and cannot spoof arbitrary tenantId
    return { tenantId: null, academy: null, isPlatformOwner: false };
}

/**
 * Build a MongoDB filter object scoped to the resolved tenantId.
 * Returns `{ ...baseFilter, tenantId }` when a tenantId is active.
 */
export function withTenantFilter(tenantId, baseFilter = {}) {
    if (!tenantId) {
        return { ...baseFilter };
    }
    return { ...baseFilter, tenantId };
}

/**
 * Assert that a loaded document belongs to the active tenant (unless platform owner with no active tenant filter).
 */
export function assertTenantAccess(doc, tenantContext) {
    if (!doc) {
        throw new TenantError('Resource not found', 404);
    }
    if (tenantContext.isPlatformOwner && !tenantContext.tenantId) {
        return;
    }
    if (!tenantContext.tenantId || doc.tenantId !== tenantContext.tenantId) {
        throw new TenantError('Forbidden: resource belongs to a different tenant.', 403);
    }
}
