import { NextResponse } from 'next/server';

const NON_SLUG_PREFIXES = new Set([
    'api',
    '_next',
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
    'favicon.ico'
]);

const DIRECT_DASHBOARD_SECTIONS = new Set([
    'academies',
    'tournaments',
    'community-tournaments',
    'teams',
    'indoor-players',
    'fees',
    'attendance',
    'users',
    'demo-requests',
    'support',
    'settings',
    'referee',
    'matches',
    'live-tv',
    'player',
    'admin',
    'seo'
]);

export function middleware(request) {
    const { pathname, search } = request.nextUrl;

    // Match /:slug/:section(/:rest*)
    const match = pathname.match(/^\/([^/]+)\/([^/]+)(\/.*)?$/);
    if (!match) {
        return NextResponse.next();
    }

    const slug = match[1].toLowerCase();
    const section = match[2].toLowerCase();
    const rest = match[3] || '';

    // Never intercept built-in top-level routes (e.g. /api/..., /academies/[id], /tournaments/[id], /register/[id])
    if (NON_SLUG_PREFIXES.has(slug)) {
        return NextResponse.next();
    }

    const url = request.nextUrl.clone();

    if (section === 'dashboard') {
        // /:slug/dashboard -> /dashboard (and keep /:slug/dashboard/:rest* backward-compatible)
        const trimmed = rest.replace(/^\//, '');
        if (trimmed === 'directory') {
            url.pathname = '/dashboard/player/directory';
        } else if (trimmed === 'profile' || trimmed.startsWith('profile/')) {
            url.pathname = `/dashboard/player/${trimmed}`;
        } else {
            url.pathname = `/dashboard${rest}`;
        }
    } else if (section === 'directory') {
        // /:slug/directory -> /dashboard/player/directory
        url.pathname = '/dashboard/player/directory';
    } else if (section === 'profile') {
        // /:slug/profile(/:id) -> /dashboard/player/profile(/:id)
        url.pathname = `/dashboard/player/profile${rest}`;
    } else if (DIRECT_DASHBOARD_SECTIONS.has(section)) {
        // /:slug/academies -> /dashboard/academies, /:slug/tournaments -> /dashboard/tournaments, etc.
        url.pathname = `/dashboard/${section}${rest}`;
    } else {
        return NextResponse.next();
    }

    url.search = search;
    const response = NextResponse.rewrite(url);
    response.headers.set('x-tenant-slug', slug);
    return response;
}

export const config = {
    matcher: [
        '/((?!api|_next/static|_next/image|favicon.ico|sw.js|manifest.webmanifest|icons|images|uploads).*)'
    ]
};
