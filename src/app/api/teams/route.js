import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Registration from '@/models/Registration';
import '@/models/Tournament';
import { protect, requireAdmin } from '@/lib/auth';
import { resolveTenantContext, withTenantFilter, TenantError } from '@/lib/tenant';

// GET /api/teams - List all registered teams scoped to active tenant
export async function GET(req) {
    try {
        const user = await protect(req);
        requireAdmin(user);
        await connectDB();

        const tenantCtx = await resolveTenantContext(req, user, { required: user.role !== 'owner' });
        const { searchParams } = new URL(req.url);
        const tournamentId = searchParams.get('tournamentId');

        let query = {};
        if (tournamentId) {
            query.tournament = tournamentId;
        }
        query = withTenantFilter(tenantCtx.tenantId, query);

        const teams = await Registration.find(query)
            .populate('tournament', 'title game format status')
            .sort({ createdAt: -1 });

        return NextResponse.json(teams);
    } catch (error) {
        console.error('Error fetching teams:', error);
        const status = error instanceof TenantError
            ? error.status
            : error.message?.includes('Not authorized')
                ? 401
                : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}
