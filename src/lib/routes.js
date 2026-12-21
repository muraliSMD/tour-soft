export const RESERVED_SLUGS = new Set([
    'api',
    'dashboard',
    'login',
    'signup',
    'verify-email',
    'forgot-password',
    'academies',
    'tournaments',
    'tournamentdetails',
    'register',
    'pricing',
    'features',
    'about',
    'contact',
    'badminton',
    'news',
    'live',
    'gameplayer',
    'platform',
    '_next',
    'favicon.ico',
    'robots.txt',
    'sitemap.xml'
]);

/**
 * Convert an academy name or custom input into a clean lowercase URL slug.
 */
export function toSlug(value = '') {
    return String(value)
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9\s-]/g, '')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '');
}

export function getPlayerSlug(name = '') {
    const base = toSlug(name);
    if (!base) return 'player';
    return RESERVED_SLUGS.has(base) ? `${base}-player` : base;
}

/**
 * Return the URL segment for a tournament: prefers its SEO slug, falls back to _id.
 */
export function tournamentUrlKey(tournament) {
    if (!tournament) return '';
    return tournament.slug || tournament._id || '';
}

/**
 * Resolve the branded slug prefix for the current user & active tenant slug:
 * - Players:               /{player-name-slug}
 * - Academy Admin/Referee: /{academySlug}
 * - Platform Owner:        /{activeTenantSlug || user.academySlug || 'platform'}
 */
export function getSlugPrefix(user, activeTenantSlug = null) {
    if (!user) return '';

    if (user.role === 'player' || user.role === 'user') {
        const playerSlug = user.academySlug || getPlayerSlug(user.name);
        return `/${playerSlug}`;
    }

    const slug = activeTenantSlug || user.academySlug || (user.role === 'owner' ? 'platform' : null);
    return slug ? `/${slug}` : '';
}

/**
 * Resolve the branded main dashboard overview path (e.g. /ace-badminton/dashboard or /rahul-sharma/dashboard).
 */
export function getDashboardBase(user, activeTenantSlug = null) {
    const prefix = getSlugPrefix(user, activeTenantSlug);
    return prefix ? `${prefix}/dashboard` : '/dashboard';
}

/**
 * Build a clean branded path:
 * - Overview ('' or '/'):  /{slug}/dashboard
 * - All other sections:    /{slug}/academies, /{slug}/tournaments, /{slug}/directory, /{slug}/settings
 */
export function dashboardPath(subpath = '', user = null, activeTenantSlug = null) {
    const prefix = getSlugPrefix(user, activeTenantSlug);
    if (!subpath || subpath === '/') {
        return prefix ? `${prefix}/dashboard` : '/dashboard';
    }
    const normalized = subpath.startsWith('/') ? subpath : `/${subpath}`;
    return prefix ? `${prefix}${normalized}` : `/dashboard${normalized}`;
}
