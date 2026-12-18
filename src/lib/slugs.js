import mongoose from 'mongoose';
import { toSlug } from '@/lib/routes';

/**
 * Generate a unique lowercase URL slug for any Mongoose model.
 */
export async function generateUniqueSlug(Model, rawValue, options = {}) {
    const {
        excludeId = null,
        reserved = new Set(),
        fallback = 'item',
        scopeFilter = {}
    } = options;

    let base = toSlug(rawValue || '');
    if (!base) base = fallback;
    if (reserved.has(base)) {
        base = `${base}-${fallback}`;
    }

    let candidate = base;
    let suffix = 2;

    while (true) {
        const query = { ...scopeFilter, slug: candidate };
        if (excludeId) {
            query._id = { $ne: excludeId };
        }
        const exists = await Model.exists(query);
        if (!exists) return candidate;
        candidate = `${base}-${suffix}`;
        suffix += 1;
    }
}

/**
 * Lazily ensures an array of documents (Mongoose docs or lean objects) all have persisted slugs.
 */
export async function ensureModelSlugs(Model, docs = [], options = {}) {
    const {
        nameField = 'name',
        reserved = new Set(),
        fallback = 'item',
        scopeKey = null
    } = options;

    if (!Array.isArray(docs) || docs.length === 0) return docs;

    for (const doc of docs) {
        const nameVal = doc?.[nameField];
        if (doc && !doc.slug && nameVal && doc._id) {
            try {
                const scopeFilter = scopeKey && doc[scopeKey] ? { [scopeKey]: doc[scopeKey] } : {};
                const newSlug = await generateUniqueSlug(Model, nameVal, {
                    excludeId: doc._id,
                    reserved,
                    fallback,
                    scopeFilter
                });
                await Model.updateOne({ _id: doc._id }, { $set: { slug: newSlug } });
                doc.slug = newSlug;
            } catch (err) {
                console.error(`Failed to backfill slug for ${Model.modelName}:`, err);
            }
        }
    }

    return docs;
}

/**
 * Find a document by slug OR MongoDB ObjectId (backward compatible),
 * lazily backfilling `slug` if the found document doesn't have one yet.
 */
export async function findModelByIdOrSlug(Model, idOrSlug, options = {}) {
    if (!idOrSlug || typeof idOrSlug !== 'string') return null;
    const raw = decodeURIComponent(idOrSlug).trim();
    if (!raw) return null;

    const {
        nameField = 'name',
        reserved = new Set(),
        fallback = 'item',
        scopeFilter = {},
        scopeKey = null,
        select,
        populate
    } = options;

    const applyOpts = (q) => {
        if (select) q = q.select(select);
        if (populate) {
            if (Array.isArray(populate)) {
                for (const p of populate) q = q.populate(p);
            } else {
                q = q.populate(populate);
            }
        }
        return q;
    };

    const slugCandidate = raw.toLowerCase();
    let doc = await applyOpts(Model.findOne({ ...scopeFilter, slug: slugCandidate }));

    if (!doc && mongoose.Types.ObjectId.isValid(raw)) {
        doc = await applyOpts(Model.findOne({ ...scopeFilter, _id: raw }));
    }

    if (doc && !doc.slug && doc[nameField]) {
        try {
            const docScope = scopeKey && doc[scopeKey] ? { [scopeKey]: doc[scopeKey] } : scopeFilter;
            const newSlug = await generateUniqueSlug(Model, doc[nameField], {
                excludeId: doc._id,
                reserved,
                fallback,
                scopeFilter: docScope
            });
            await Model.updateOne({ _id: doc._id }, { $set: { slug: newSlug } });
            doc.slug = newSlug;
        } catch (err) {
            console.error(`Failed to backfill slug for ${Model.modelName}:`, err);
        }
    }

    return doc;
}

/**
 * Build a MongoDB query for an Academy reference that may be an ObjectId,
 * a `ten_...` tenantId, or a URL slug.
 */
export function buildAcademyLookup(ref) {
    const raw = decodeURIComponent(String(ref || '')).trim();
    if (/^[0-9a-fA-F]{24}$/.test(raw)) return { _id: raw };
    if (raw.startsWith('ten_')) return { tenantId: raw };
    return { slug: raw.toLowerCase() };
}
