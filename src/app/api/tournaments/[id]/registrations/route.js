import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Registration from '@/models/Registration';
import Tournament from '@/models/Tournament';
import { protect, requireAdmin } from '@/lib/auth';
import { resolveTenantContext, assertTenantAccess, TenantError } from '@/lib/tenant';
import { findTournamentByIdOrSlug } from '@/lib/tournamentSlug';

// Ensure models
import '@/models/User';

export async function GET(req, { params }) {
    try {
        const user = await protect(req);
        requireAdmin(user);
        await connectDB();
        
        const tenantCtx = await resolveTenantContext(req, user, { required: user.role !== 'owner' });
        const { id: rawTournamentId } = await params;
        const tournament = await findTournamentByIdOrSlug(Tournament, rawTournamentId);
        assertTenantAccess(tournament, tenantCtx);
        const tournamentId = String(tournament._id);

        const regFilter = { tournament: tournamentId };
        if (tournament.tenantId) {
            regFilter.tenantId = tournament.tenantId;
        }

        const registrations = await Registration.find(regFilter)
            .populate('user', 'name email')
            .sort('-createdAt');
            
        return NextResponse.json(registrations);
    } catch (error) {
        console.error('Error fetching tournament registrations:', error);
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
