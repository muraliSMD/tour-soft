import mongoose from 'mongoose';

const RESERVED_TOURNAMENT_SLUGS = new Set(['create', 'community', 'new', 'edit']);

/**
 * Convert a tournament title into a clean lowercase URL slug.
 * e.g. "Summer Badminton Open 2026!" -> "summer-badminton-open-2026"
 */
export function toTournamentSlug(title = '') {
    let base = String(title)
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9\s-]/g, '')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '');

    if (!base) {
        base = 'tournament';
    }
    if (RESERVED_TOURNAMENT_SLUGS.has(base)) {
        base = `${base}-tournament`;
    }
    return base;
}

/**
 * Generate a unique slug for a tournament by checking existing slugs in MongoDB.
 */
export async function generateUniqueTournamentSlug(TournamentModel, title, excludeId = null) {
    const base = toTournamentSlug(title);
    let candidate = base;
    let suffix = 2;

    while (true) {
        const query = { slug: candidate };
        if (excludeId) {
            query._id = { $ne: excludeId };
        }
        const existing = await TournamentModel.exists(query);
        if (!existing) {
            return candidate;
        }
        candidate = `${base}-${suffix}`;
        suffix += 1;
    }
}

/**
 * Find a tournament by either its URL slug OR its MongoDB ObjectId (backward compatible).
 * If the matched tournament doesn't have a slug yet (legacy record), auto-generates and saves one.
 */
export async function findTournamentByIdOrSlug(TournamentModel, idOrSlug, options = {}) {
    if (!idOrSlug || typeof idOrSlug !== 'string') return null;

    const raw = decodeURIComponent(idOrSlug).trim();
    if (!raw) return null;

    const { select, populate } = options;

    const applyQueryOptions = (query) => {
        if (select) query = query.select(select);
        if (populate) {
            if (Array.isArray(populate)) {
                for (const p of populate) query = query.populate(p);
            } else {
                query = query.populate(populate);
            }
        }
        return query;
    };

    let tournament = null;

    // Try slug first (case-insensitive normalized)
    const slugCandidate = raw.toLowerCase();
    tournament = await applyQueryOptions(TournamentModel.findOne({ slug: slugCandidate }));

    // Fallback to MongoDB ObjectId for legacy links
    if (!tournament && mongoose.Types.ObjectId.isValid(raw)) {
        tournament = await applyQueryOptions(TournamentModel.findById(raw));
    }

    // Lazily backfill slug on legacy tournaments so they get clean URLs going forward
    if (tournament && !tournament.slug && tournament.title) {
        try {
            const newSlug = await generateUniqueTournamentSlug(
                TournamentModel,
                tournament.title,
                tournament._id
            );
            await TournamentModel.updateOne({ _id: tournament._id }, { $set: { slug: newSlug } });
            tournament.slug = newSlug;
        } catch (err) {
            console.error('Failed to backfill tournament slug:', err);
        }
    }

    return tournament;
}

/**
 * Lazily ensures all tournaments in an array (Mongoose docs or lean objects) have a persisted slug.
 */
export async function ensureTournamentSlugs(TournamentModel, tournaments = []) {
    if (!Array.isArray(tournaments) || tournaments.length === 0) return tournaments;

    for (const t of tournaments) {
        if (t && !t.slug && t.title && t._id) {
            try {
                const newSlug = await generateUniqueTournamentSlug(TournamentModel, t.title, t._id);
                await TournamentModel.updateOne({ _id: t._id }, { $set: { slug: newSlug } });
                t.slug = newSlug;
            } catch (err) {
                console.error('Failed to backfill tournament slug in list:', err);
            }
        }
    }

    return tournaments;
}
