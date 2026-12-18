import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Tournament from '@/models/Tournament';
import Registration from '@/models/Registration';
import '@/models/Academy';
import { protect } from '@/lib/auth';
import { resolveTenantContext } from '@/lib/tenant';
import { ensureTournamentSlugs } from '@/lib/tournamentSlug';

// GET /api/tournaments/community - Read-only open/active tournaments hosted by OTHER academies for link sharing
export async function GET(req) {
    try {
        const user = await protect(req);
        await connectDB();

        const tenantCtx = await resolveTenantContext(req, user, { required: false });

        const filter = {
            status: { $in: ['Draft', 'Active'] }
        };

        // Exclude the current academy's own tournaments when a tenant context is active
        if (tenantCtx.tenantId) {
            filter.tenantId = { $ne: tenantCtx.tenantId };
        }

        const tournaments = await Tournament.find(filter)
            .populate('academy', 'name slug tenantId location')
            .sort({ createdAt: -1 })
            .limit(50)
            .lean();
        await ensureTournamentSlugs(Tournament, tournaments);

        // Attach live registered counts
        const tournamentIds = tournaments.map(t => t._id);
        const regCounts = await Registration.aggregate([
            { $match: { tournament: { $in: tournamentIds }, status: { $ne: 'rejected' } } },
            { $group: { _id: '$tournament', count: { $sum: 1 } } }
        ]);
        const countMap = new Map(regCounts.map(r => [r._id.toString(), r.count]));

        const enriched = tournaments.map(t => ({
            ...t,
            registeredCount: countMap.get(t._id.toString()) || 0
        }));

        return NextResponse.json({ count: enriched.length, data: enriched });
    } catch (error) {
        console.error('Error fetching community tournaments:', error);
        const status = error.message?.includes('Not authorized') ? 401 : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}
