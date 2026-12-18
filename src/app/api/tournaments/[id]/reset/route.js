import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Tournament from '@/models/Tournament';
import Match from '@/models/Match';
import { protect, requireAdmin } from '@/lib/auth';
import { resolveTenantContext, assertTenantAccess, TenantError } from '@/lib/tenant';
import { emitLiveUpdate } from '@/lib/liveEvents';
import { findTournamentByIdOrSlug } from '@/lib/tournamentSlug';

// Ensure models
import '@/models/Match';

export async function POST(req, { params }) {
    try {
        const user = await protect(req);
        requireAdmin(user);
        await connectDB();
        
        const tenantCtx = await resolveTenantContext(req, user, { required: user.role !== 'owner' });
        const { id: rawId } = await params;

        const tournament = await findTournamentByIdOrSlug(Tournament, rawId);
        assertTenantAccess(tournament, tenantCtx);
        const id = String(tournament._id);

        // Logic: Reset to Draft, Delete Matches
        await Match.deleteMany({ tournament: id, tenantId: tournament.tenantId });
        
        tournament.status = 'Draft';
        await tournament.save();

        emitLiveUpdate({ type: 'tournament-reset', tournamentId: id });

        return NextResponse.json({ message: 'Tournament reset to Draft. Matches cleared.', tournament });

    } catch (error) {
        console.error('Error resetting tournament:', error);
        const status = error instanceof TenantError ? error.status : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}
