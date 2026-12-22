import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Tournament from '@/models/Tournament';
import User from '@/models/User';
import Notification from '@/models/Notification';
import { protect, requireAdmin } from '@/lib/auth';
import { resolveTenantContext, withTenantFilter, TenantError } from '@/lib/tenant';
import { ensureTournamentSlugs } from '@/lib/tournamentSlug';
import { emitLiveUpdate } from '@/lib/liveEvents';
import '@/models/Academy'; // Ensure Academy model is registered for populate

// GET /api/tournaments
export async function GET(req) {
    try {
        const user = await protect(req);
        await connectDB();

        const tenantCtx = await resolveTenantContext(req, user, {
            required: user.role === 'admin' || user.role === 'referee'
        });

        let tournaments;
        const { searchParams } = new URL(req.url);
        const queryUser = searchParams.get('user');

        // Filter tournaments based on tenant + user role
        if (user.role === 'owner') {
            let query = {};
            if (queryUser) query.user = queryUser;
            query = withTenantFilter(tenantCtx.tenantId, query);
            tournaments = await Tournament.find(query).populate('academy').sort({ createdAt: -1 });
        } else if (user.role === 'admin' || user.role === 'referee') {
            let query = { tenantId: tenantCtx.tenantId };
            if (user.role === 'admin' && user.sports && user.sports.length > 0) {
                query.game = { $in: user.sports };
            }
            tournaments = await Tournament.find(query).populate('academy').sort({ createdAt: -1 });
        } else {
            // Player sees all public tournaments (or filtered by optional tenantId query param)
            const query = withTenantFilter(tenantCtx.tenantId, {});
            tournaments = await Tournament.find(query).populate('academy').sort({ createdAt: -1 });
        }

        await ensureTournamentSlugs(Tournament, tournaments);

        return NextResponse.json(tournaments);
    } catch (error) {
        console.error('Error fetching tournaments:', error);
        const status = error instanceof TenantError ? error.status : (error.message === 'Not authorized, token failed' ? 401 : 500);
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}

// POST /api/tournaments
export async function POST(req) {
    try {
        const user = await protect(req);
        requireAdmin(user);
        await connectDB();

        const body = await req.json();
        const {
            title,
            game,
            format,
            maxParticipants,
            event,
            academy,
            startDate,
            endDate,
            startTime = '',
            endTime = '',
            ageCategory = 'Open Age',
            ageCutoffDate = null,
            eligibilityCategory = 'Open',
            registrationScope = 'open',
            allowedCity = '',
            entryFee = 0,
            termsAndConditions = ''
        } = body;

        if (!title || !game || !format) {
            return NextResponse.json({ message: 'Please add all required fields' }, { status: 400 });
        }

        if (game === 'Badminton' && !event) {
            return NextResponse.json({ message: 'Please select a badminton event' }, { status: 400 });
        }

        const safeScope = ['open', 'city', 'internal'].includes(registrationScope)
            ? registrationScope
            : 'open';
        const cleanAllowedCity = typeof allowedCity === 'string' ? allowedCity.trim() : '';

        if (safeScope === 'city' && !cleanAllowedCity) {
            return NextResponse.json(
                { message: 'Please specify the allowed city for a city-based tournament' },
                { status: 400 }
            );
        }

        // Resolve & validate tenant context (required for creating any tournament)
        const tenantCtx = await resolveTenantContext(req, user, {
            required: true,
            explicitAcademyId: academy || null
        });

        const parsedCutoff = ageCutoffDate ? new Date(ageCutoffDate) : null;
        const parsedEntryFee = entryFee === '' || entryFee === null || entryFee === undefined ? 0 : Number(entryFee);
        if (Number.isNaN(parsedEntryFee) || parsedEntryFee < 0) {
            return NextResponse.json(
                { message: 'Entry fee must be a valid non-negative number' },
                { status: 400 }
            );
        }
        const cleanTerms = typeof termsAndConditions === 'string' ? termsAndConditions.trim() : '';

        const cleanStartTime = typeof startTime === 'string' ? startTime.trim() : '';
        const cleanEndTime = typeof endTime === 'string' ? endTime.trim() : '';
        if (cleanStartTime && !/^([01]?\d|2[0-3]):[0-5]\d$/.test(cleanStartTime)) {
            return NextResponse.json({ message: 'Invalid start time format (expected HH:MM)' }, { status: 400 });
        }
        if (cleanEndTime && !/^([01]?\d|2[0-3]):[0-5]\d$/.test(cleanEndTime)) {
            return NextResponse.json({ message: 'Invalid end time format (expected HH:MM)' }, { status: 400 });
        }

        const tournament = await Tournament.create({
            tenantId: tenantCtx.tenantId,
            user: user._id,
            academy: academy || tenantCtx.academy?._id,
            title,
            game,
            format,
            maxParticipants,
            event: game === 'Badminton' ? event : undefined,
            ageCategory: (typeof ageCategory === 'string' && ageCategory.trim()) ? ageCategory.trim() : 'Open Age',
            ageCutoffDate: parsedCutoff && !Number.isNaN(parsedCutoff.getTime()) ? parsedCutoff : null,
            eligibilityCategory: (typeof eligibilityCategory === 'string' && eligibilityCategory.trim()) ? eligibilityCategory.trim() : 'Open',
            registrationScope: safeScope,
            allowedCity: safeScope === 'city' ? cleanAllowedCity : '',
            entryFee: parsedEntryFee,
            termsAndConditions: cleanTerms,
            startDate,
            endDate,
            startTime: cleanStartTime,
            endTime: cleanEndTime
        });

        // Broadcast new tournament notification to ALL other academies + trigger real-time bell refresh
        try {
            const hostName = tenantCtx.academy?.name || 'Partner Academy';
            const tKey = tournament.slug || tournament._id;
            await Notification.create({
                type: 'community_tournament',
                title: `New Tournament by ${hostName}`,
                message: `${tournament.title} (${tournament.game}${tournament.event ? ` · ${tournament.event}` : ''}) — Share registration link with your players`,
                href: '/dashboard/community-tournaments',
                targetRoles: ['admin'],
                excludeTenantId: tenantCtx.tenantId,
                tournamentId: tournament._id,
                sharePath: `/register/${tKey}`,
                tournamentTitle: tournament.title,
                academyName: hostName,
                dedupeKey: `partner-tour-${tournament._id}`
            });
            emitLiveUpdate({ type: 'tournament-created', tournamentId: tournament._id });
        } catch (notifErr) {
            console.warn('Tournament broadcast notification skipped:', notifErr.message);
        }

        return NextResponse.json(tournament, { status: 201 });
    } catch (error) {
        console.error('Error creating tournament:', error);
        const status = error instanceof TenantError
            ? error.status
            : error.message?.includes('Not authorized as an admin')
                ? 403
                : error.message?.includes('Not authorized')
                    ? 401
                    : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}
