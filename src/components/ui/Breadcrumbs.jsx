"use client";

import React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import useTournamentStore from '@/store/useTournamentStore';
import useAuthStore from '@/store/useAuthStore';
import { getDashboardBase } from '@/lib/routes';

const PATH_LABELS = {
    dashboard: 'Dashboard',
    tournaments: 'Tournaments',
    tournamentdetails: 'Tournaments',
    'community-tournaments': 'Community Tournaments',
    academies: 'Academies',
    teams: 'Teams',
    create: 'Create',
    register: 'Register',
    registrations: 'Registrations',
    participants: 'Participants',
    brackets: 'Brackets',
    'knockout-draw': 'Knockout Draw',
    matches: 'Matches',
    score: 'Score Match',
    login: 'Login',
    signup: 'Sign Up',
    about: 'About',
    features: 'Features',
    pricing: 'Pricing',
    contact: 'Contact',
    news: 'News',
    badminton: 'Badminton',
    referee: 'Referee',
    users: 'Users',
    player: 'Player Dashboard',
    directory: 'Players Directory',
    profile: 'Profile',
    settings: 'Settings',
    team: 'Team',
    'indoor-players': 'Indoor Players',
    add: 'Add Member',
    attendance: 'Attendance',
    reports: 'Reports',
    fees: 'Fees',
    'demo-requests': 'Demo Requests',
    admin: 'Admin'
};

function isObjectIdLike(segment) {
    return /^[a-f0-9]{24}$/i.test(segment) || segment.length > 20;
}

function formatSegmentLabel(segment) {
    if (PATH_LABELS[segment]) return PATH_LABELS[segment];
    if (isObjectIdLike(segment)) return 'Details';
    return segment.charAt(0).toUpperCase() + segment.slice(1).replace(/-/g, ' ');
}

const Breadcrumbs = ({ items = null, className = '', showBack = true }) => {
    const pathname = usePathname();
    const router = useRouter();
    const { activeTournament } = useTournamentStore();
    const { user, activeTenantSlug } = useAuthStore();

    const pathSegments = (pathname || '').split('/').filter(Boolean);
    if (!items && pathSegments.length === 0) return null;

    const dashboardIdx = pathSegments.indexOf('dashboard');
    const isDashboard = dashboardIdx !== -1;
    const slugPrefix = isDashboard && dashboardIdx > 0
        ? `/${pathSegments.slice(0, dashboardIdx).join('/')}`
        : '';

    let breadcrumbs = [];

    if (Array.isArray(items) && items.length > 0) {
        // Explicit breadcrumb items provided by the page
        breadcrumbs = items.map((item, idx) => ({
            label: item.label,
            href: item.href || null,
            isLast: idx === items.length - 1
        }));
    } else if (isDashboard) {
        // Strip leading tenant slug (/<slug>/dashboard/...) so bare /<slug> never generates a 404 link
        const dashSegments = pathSegments.slice(dashboardIdx); // ['dashboard', ...]
        const role = user?.role;
        const dashHome = getDashboardBase(user, activeTenantSlug);

        const rawCrumbs = [];

        for (let i = 0; i < dashSegments.length; i++) {
            const seg = dashSegments[i];
            const prevSeg = i > 0 ? dashSegments[i - 1] : null;
            const nextSeg = i < dashSegments.length - 1 ? dashSegments[i + 1] : null;
            const isLast = i === dashSegments.length - 1;

            let label = formatSegmentLabel(seg);
            let href = `${slugPrefix}/${dashSegments.slice(0, i + 1).join('/')}`;

            // 1. Root "dashboard" crumb -> role-appropriate dashboard home
            if (i === 0 && seg === 'dashboard') {
                href = dashHome;
            }

            // 2. /dashboard/attendance/reports -> /dashboard/attendance does not exist; use indoor-players/attendance
            if (seg === 'attendance' && prevSeg === 'dashboard') {
                href = `${slugPrefix}/dashboard/indoor-players/attendance`;
            }

            // 3. /dashboard/matches/[id]/score -> /dashboard/matches and /dashboard/matches/[id] do not exist
            if (seg === 'matches' && prevSeg === 'dashboard') {
                href = role === 'referee'
                    ? `${slugPrefix}/dashboard/referee/matches`
                    : `${slugPrefix}/dashboard/tournaments`;
            }
            if (prevSeg === 'matches' && dashSegments[i - 2] === 'dashboard' && nextSeg === 'score') {
                // Skip non-existent intermediate /dashboard/matches/[id] route
                continue;
            }

            // 4. /dashboard/referee/... -> /dashboard/referee and /dashboard/referee/tournaments do not exist
            if (seg === 'referee' && prevSeg === 'dashboard') {
                href = `${slugPrefix}/dashboard/referee/matches`;
            }
            if (seg === 'tournaments' && prevSeg === 'referee') {
                href = `${slugPrefix}/dashboard/referee/matches`;
            }

            // 5. /dashboard/admin/[id] -> /dashboard/admin does not exist
            if (seg === 'admin' && prevSeg === 'dashboard') {
                href = `${slugPrefix}/dashboard/tournaments`;
            }

            // 6. /dashboard/player/profile/[id] -> parent should be Players Directory
            if (seg === 'profile' && prevSeg === 'player' && !isLast) {
                label = 'Players Directory';
                href = `${slugPrefix}/dashboard/player/directory`;
            }

            // 7. /dashboard/tournaments/[id]/... when accessed by a Player
            if (role === 'player' && seg === 'tournaments' && prevSeg === 'dashboard') {
                href = `${slugPrefix}/dashboard/player/tournaments`;
            }
            if (role === 'player' && prevSeg === 'tournaments' && dashSegments[i - 2] === 'dashboard' && !isLast) {
                href = `${slugPrefix}/dashboard/player/${seg}`;
            }

            // 8. Replace tournament ID segment with actual title when activeTournament matches this exact ID
            if (
                prevSeg === 'tournaments' &&
                isObjectIdLike(seg) &&
                activeTournament &&
                String(activeTournament._id) === seg &&
                activeTournament.title
            ) {
                label = activeTournament.title;
            }

            // 9. Avoid duplicate consecutive hrefs (e.g. referee -> matches both mapping to /dashboard/referee/matches)
            if (rawCrumbs.length > 0 && rawCrumbs[rawCrumbs.length - 1].href === href && !isLast) {
                rawCrumbs[rawCrumbs.length - 1].label = label;
                continue;
            }

            rawCrumbs.push({ label, href, isLast, originalSegment: seg });
        }

        // Inject Academy crumb before Tournaments for admin/owner when activeTournament matches current tournament ID
        const tourIdx = rawCrumbs.findIndex((c) => c.originalSegment === 'tournaments');
        const currentTourId = dashSegments[dashSegments.indexOf('tournaments') + 1];
        if (
            tourIdx !== -1 &&
            currentTourId &&
            (role === 'owner' || role === 'admin') &&
            activeTournament &&
            String(activeTournament._id) === currentTourId &&
            activeTournament.academy
        ) {
            const academyId = activeTournament.academy._id || activeTournament.academy;
            if (academyId) {
                rawCrumbs.splice(tourIdx, 0, {
                    label: activeTournament.academy.name || 'Academy',
                    href: `${slugPrefix}/dashboard/academies/${academyId}`,
                    isLast: false
                });
            }
        }

        // Ensure last item is always marked isLast
        breadcrumbs = rawCrumbs.map((c, idx) => ({
            ...c,
            isLast: idx === rawCrumbs.length - 1
        }));
    } else {
        // Public pages: always start with Home
        const publicCrumbs = [{ label: 'Home', href: '/', isLast: false }];

        for (let i = 0; i < pathSegments.length; i++) {
            const seg = pathSegments[i];
            const isLast = i === pathSegments.length - 1;
            let label = formatSegmentLabel(seg);
            let href = `/${pathSegments.slice(0, i + 1).join('/')}`;

            // /tournaments -> /tournamentdetails (no /tournaments index page)
            if (seg === 'tournaments' && i === 0) {
                href = '/tournamentdetails';
            }
            // /register -> /tournamentdetails (no /register index page)
            if (seg === 'register' && i === 0) {
                href = '/tournamentdetails';
            }

            publicCrumbs.push({ label, href, isLast });
        }

        breadcrumbs = publicCrumbs;
    }

    if (breadcrumbs.length === 0) return null;

    // Find the nearest valid parent breadcrumb for the Back button
    const parentCrumb = breadcrumbs.length > 1
        ? [...breadcrumbs].slice(0, -1).reverse().find((c) => Boolean(c.href))
        : null;

    const handleBack = () => {
        if (parentCrumb?.href) {
            router.push(parentCrumb.href);
        } else {
            router.push(isDashboard ? getDashboardBase(user, activeTenantSlug) : '/');
        }
    };

    return (
        <nav
            aria-label="Breadcrumb"
            className={`flex flex-wrap items-center gap-2 sm:gap-3 text-sm text-text-muted mb-4 ${className}`}
        >
            {showBack && parentCrumb && (
                <button
                    type="button"
                    onClick={handleBack}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface border border-white/10 text-xs font-medium text-text-muted hover:text-white hover:border-primary/40 transition-colors cursor-pointer"
                    title={`Back to ${parentCrumb.label}`}
                >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back</span>
                </button>
            )}

            <ol className="list-none p-0 inline-flex flex-wrap items-center gap-y-1">
                {breadcrumbs.map((crumb, index) => (
                    <li key={`${crumb.href || crumb.label}-${index}`} className="flex items-center">
                        {index > 0 && (
                            <svg
                                className="fill-current w-2.5 h-2.5 mx-2 sm:mx-2.5 text-text-muted/60 shrink-0"
                                xmlns="http://www.w3.org/2000/svg"
                                viewBox="0 0 320 512"
                            >
                                <path d="M285.476 272.971L91.132 467.314c-9.373 9.373-24.569 9.373-33.941 0l-22.667-22.667c-9.357-9.357-9.375-24.522-.04-33.901L188.505 256 34.484 101.255c-9.335-9.379-9.317-24.544.04-33.901l22.667-22.667c9.373-9.373 24.569-9.373 33.941 0L285.475 239.03c9.373 9.372 9.373 24.568.001 33.941z" />
                            </svg>
                        )}
                        {crumb.isLast || !crumb.href ? (
                            <span className="text-white font-medium truncate max-w-[200px] sm:max-w-xs" aria-current="page">
                                {crumb.label}
                            </span>
                        ) : (
                            <Link
                                href={crumb.href}
                                className="hover:text-primary transition-colors truncate max-w-[160px] sm:max-w-xs"
                            >
                                {crumb.label}
                            </Link>
                        )}
                    </li>
                ))}
            </ol>
        </nav>
    );
};

export default Breadcrumbs;
