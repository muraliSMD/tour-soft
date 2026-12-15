import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Tournament from '@/models/Tournament';
import User from '@/models/User';
import { protect, requireAdmin } from '@/lib/auth';
import { resolveTenantContext, withTenantFilter, TenantError } from '@/lib/tenant';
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
        const { title, game, format, maxParticipants, event, academy, startDate, endDate } = body;

        if (!title || !game || !format) {
            return NextResponse.json({ message: 'Please add all required fields' }, { status: 400 });
        }

        if (game === 'Badminton' && !event) {
            return NextResponse.json({ message: 'Please select a badminton event' }, { status: 400 });
        }

        // Resolve & validate tenant context (required for creating any tournament)
        const tenantCtx = await resolveTenantContext(req, user, {
            required: true,
            explicitAcademyId: academy || null
        });

        const tournament = await Tournament.create({
            tenantId: tenantCtx.tenantId,
            user: user._id,
            academy: academy || tenantCtx.academy?._id,
            title,
            game,
            format,
            maxParticipants,
            event: game === 'Badminton' ? event : undefined,
            startDate,
            endDate
        });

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
